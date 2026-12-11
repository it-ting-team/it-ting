#!/usr/bin/env python3
"""운영 서버의 상태를 모아 GCP Monitoring의 사용자 지표로 보낸다. it-ting-monitor.timer가 5분마다 돌린다.

설명과 알림 기준: docs/infra/prod-server.md의 "서버 자원과 예약 작업 감시"

  python3 /opt/it-ting/prod/monitor.py            모아서 보낸다
  python3 /opt/it-ting/prod/monitor.py --dry-run  모은 값을 찍기만 한다(보내지 않는다)

- 보내는 지표 이름은 custom.googleapis.com/itting/<이름>이다. 값 하나가 숫자 하나라 한 달 2MB쯤이다
  (무료 범위는 150MiB).
- 보낼 때는 이 VM의 서비스 계정을 쓴다(roles/monitoring.metricWriter). 키 파일을 서버에 두지 않는다.
- 값 하나를 모으지 못해도 나머지는 보낸다. 모으지 못한 값은 보내지 않으므로, 계속 오지 않는 값은
  GCP의 "값이 오지 않음" 알림으로 드러난다.
- 파이썬 표준 라이브러리만 쓴다.
"""
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request

DIR = os.path.dirname(os.path.abspath(__file__))
DEPLOY_DIR = os.path.dirname(DIR)
ENV_FILE = os.path.join(DIR, '.env')
COMPOSE = ['docker', 'compose', '--project-directory', DIR, '-f', os.path.join(DIR, 'compose.yaml'),
           '--env-file', ENV_FILE]
EDGE_COMPOSE = ['docker', 'compose', '--project-directory', os.path.join(DEPLOY_DIR, 'edge'),
                '-f', os.path.join(DEPLOY_DIR, 'edge', 'compose.yaml'), '--env-file', ENV_FILE]
BACKUP_STAMP = os.path.join(DIR, '.state', 'backup-last-success')
PREFIX = 'custom.googleapis.com/itting/'
METADATA = 'http://metadata.google.internal/computeMetadata/v1/'
WINDOW = '5m'

SAMPLE = re.compile(r'^([a-zA-Z_:][a-zA-Z0-9_:]*)(?:\{(.*)\})?\s+(\S+)')
LABEL = re.compile(r'([a-zA-Z_][a-zA-Z0-9_]*)="((?:[^"\\]|\\.)*)"')
SIZE = re.compile(r'^([0-9.]+)\s*([KMGT]?i?B)$')
UNITS = {'B': 1, 'KB': 1000, 'MB': 1000 ** 2, 'GB': 1000 ** 3, 'TB': 1000 ** 4,
         'KIB': 1024, 'MIB': 1024 ** 2, 'GIB': 1024 ** 3, 'TIB': 1024 ** 4}


def run(command, timeout=30):
    """명령의 표준 출력. 실패하면 예외."""
    done = subprocess.run(command, capture_output=True, text=True, timeout=timeout, check=True)
    return done.stdout


# ── 읽은 글을 숫자로 바꾸는 부분(명령을 부르지 않는다. scripts/ci/check-deploy-scripts.sh가 확인한다) ──

def parse_size(text):
    """'512MiB', '1.4GiB' → 바이트."""
    match = SIZE.match(text.strip())
    if not match:
        raise ValueError(f'크기를 읽지 못했습니다: {text}')
    return float(match.group(1)) * UNITS[match.group(2).upper()]


def parse_disk(df_output):
    """df -P / 의 출력 → 쓴 비율(0 ~ 1)."""
    fields = df_output.strip().splitlines()[-1].split()
    return float(fields[2]) / (float(fields[2]) + float(fields[3]))


def parse_redis(info_output, limit_bytes):
    """redis-cli info memory → 쓴 메모리 ÷ 상한. 상한이 0이면(제한 없음) None."""
    values = dict(line.strip().split(':', 1) for line in info_output.splitlines() if ':' in line)
    limit = float(values.get('maxmemory', 0)) or limit_bytes
    if not limit:
        return None
    return float(values['used_memory']) / limit


def parse_stats(stats_output):
    """docker stats의 '이름|쓴 양 / 상한' 줄들 → {이름: 비율}."""
    ratios = {}
    for line in stats_output.splitlines():
        if '|' not in line:
            continue
        name, usage = line.split('|', 1)
        used, limit = [part.strip() for part in usage.split('/')]
        ratios[name.strip()] = parse_size(used) / parse_size(limit)
    return ratios


def parse_prometheus(text):
    samples = []
    for line in text.splitlines():
        if not line or line.startswith('#'):
            continue
        match = SAMPLE.match(line.strip())
        if not match:
            continue
        try:
            value = float(match.group(3))
        except ValueError:
            continue
        samples.append((match.group(1), dict(LABEL.findall(match.group(2) or '')), value))
    return samples


def backend_values(samples, now):
    """백엔드 지표 → [(이름, 라벨, 값)]."""
    out = []
    uptime = None
    seen_jobs = {}
    sends = {}
    pushes = {}
    for name, labels, value in samples:
        if name == 'process_uptime_seconds':
            uptime = value
        elif name == 'itting_job_last_success':
            seen_jobs[labels.get('job', '')] = value
        elif name == 'itting_event_stream_connections':
            out.append(('sse_connections', {}, value))
        elif name == 'hikaricp_connections_pending':
            out.append(('db_connections_pending', {}, value))
        elif name == 'hikaricp_connections_timeout_total':
            out.append(('db_connection_timeouts', {}, value))
        elif name == 'itting_external_send_seconds_count' and labels.get('result') == 'failure':
            sends[labels.get('target', '')] = sends.get(labels.get('target', ''), 0) + value
        elif name == 'itting_push_send_total' and labels.get('result') in ('rejected', 'error'):
            pushes['failed'] = pushes.get('failed', 0) + value
        elif name == 'itting_push_send_total' and labels.get('result') == 'expired':
            pushes['expired'] = pushes.get('expired', 0) + value
    # 1분마다 도는 작업은 띄운 뒤 한 번도 끝나지 않았으면 띄운 뒤 흐른 시간을 "마지막 성공 뒤 흐른 시간"으로 본다.
    for job in MINUTE_JOBS:
        if job in seen_jobs:
            age = max(0.0, now - seen_jobs[job])
        elif uptime is not None:
            age = uptime
        else:
            continue
        out.append(('job_age_seconds', {'job': job}, age))
    for job, last in seen_jobs.items():
        if job not in MINUTE_JOBS and job in DAILY_JOBS:
            out.append(('job_age_seconds', {'job': job}, max(0.0, now - last)))
    for target in ('mail', 'mattermost'):
        out.append(('send_failures', {'target': target}, sends.get(target, 0)))
    out.append(('push_failures', {}, pushes.get('failed', 0)))
    out.append(('push_expired', {}, pushes.get('expired', 0)))
    if uptime is not None:
        out.append(('backend_uptime_seconds', {}, uptime))
    return out


MINUTE_JOBS = ('MeetupApplicationDeadlineJob.rejectExpiredApplications', 'MeetupReminderJob.sendDueReminders')
DAILY_JOBS = ('NotificationCleanupJob.run', 'CommunityCleanupJob.run', 'ActivityEventCleanupJob.run',
              'BurrowVisitCleanupJob.run', 'WeeklyMetricJob.run')


# 늘 보내는 4xx 코드(API가 쓰는 것, docs/api-convention.md). 없던 5분에도 0을 보내 그래프의 선이 끊기지 않게 한다.
# 이 밖의 4xx는 나온 5분에만 보낸다.
COMMON_4XX = ('400', '401', '403', '404', '409', '429')


def access_values(log_lines):
    """프록시 접근 로그(최근 5분) → 요청 수, 5xx 수, 상태 코드별 4xx 수, 4xx 비율, p95."""
    durations = []
    errors = 0
    client_errors = dict.fromkeys(COMMON_4XX, 0)
    for line in log_lines:
        start = line.find('{')
        if start < 0:
            continue
        try:
            entry = json.loads(line[start:])
        except ValueError:
            continue
        if 'status' not in entry or 'request' not in entry:
            continue
        durations.append(float(entry.get('duration', 0)))
        status = int(entry['status'])
        if status >= 500:
            errors += 1
        elif status >= 400:
            client_errors[str(status)] = client_errors.get(str(status), 0) + 1
    out = [('requests_5m', {}, float(len(durations))), ('errors_5xx_5m', {}, float(errors))]
    out += [('errors_4xx_5m', {'status': code}, float(count)) for code, count in sorted(client_errors.items())]
    if durations:
        # 요청이 없던 5분에는 비율을 보내지 않는다(0으로 나눌 수 없고, 0%로 보이면 안 된다).
        out.append(('error_4xx_ratio_5m', {}, sum(client_errors.values()) / len(durations)))
        durations.sort()
        out.append(('response_p95_seconds_5m', {}, durations[min(len(durations) - 1, int(len(durations) * 0.95))]))
    return out


def container_states(inspected):
    """docker inspect의 'id|이름|재시작 수|실행 중' 줄을 지표와, 실행 중인 컨테이너의 id 목록으로 바꾼다."""
    out, running = [], []
    for line in inspected.splitlines():
        if not line.strip():
            continue
        container_id, name, restarts, is_running = line.strip().split('|')
        name = name.lstrip('/')
        out.append(('container_restarts', {'container': name}, float(restarts)))
        out.append(('container_running', {'container': name}, 1.0 if is_running == 'true' else 0.0))
        if is_running == 'true':
            running.append(container_id)
    return out, running



# ── 서버에서 모으는 부분 ──

def collect():
    """[(이름, 라벨, 값)]과 모으지 못한 것의 목록."""
    values, failures = [], []
    now = time.time()

    def attempt(what, work):
        try:
            values.extend(work())
        except Exception as error:  # 하나가 실패해도 나머지는 보낸다
            failures.append(f'{what}: {type(error).__name__}: {error}')

    attempt('디스크', lambda: [('disk_used_ratio', {}, parse_disk(run(['df', '-P', '/'])))])

    def redis():
        info = run(COMPOSE + ['exec', '-T', 'redis', 'redis-cli', 'info', 'memory'])
        ratio = parse_redis(info, 0)
        return [] if ratio is None else [('redis_memory_ratio', {}, ratio)]
    attempt('Redis', redis)

    def containers():
        # 멈춘 컨테이너도 읽는다(-a). 실행 중인 것만 읽으면 꺼진 컨테이너의 container_running=0이 나가지 않아
        # "컨테이너가 꺼져 있음" 알림이 울리지 않는다.
        ids = run(COMPOSE + ['ps', '-aq']).split() + run(EDGE_COMPOSE + ['ps', '-aq']).split()
        if not ids:
            raise RuntimeError('컨테이너가 없습니다')
        inspected = run(['docker', 'inspect', '--format',
                         '{{.Id}}|{{.Name}}|{{.RestartCount}}|{{.State.Running}}'] + ids)
        out, running = container_states(inspected)
        if running:
            # 메모리는 실행 중인 것만 잰다. 재지 못해도 위의 실행 상태는 보낸다.
            try:
                stats = run(['docker', 'stats', '--no-stream', '--format',
                             '{{.Name}}|{{.MemUsage}}'] + running, timeout=60)
                out += [('container_memory_ratio', {'container': name}, ratio)
                        for name, ratio in parse_stats(stats).items()]
            except Exception as error:  # noqa: BLE001
                failures.append(f'컨테이너 메모리: {type(error).__name__}')
        return out
    attempt('컨테이너', containers)

    def backup():
        with open(BACKUP_STAMP, encoding='utf-8') as stamp:
            return [('backup_age_seconds', {}, max(0.0, now - float(stamp.read().strip())))]
    if os.path.exists(BACKUP_STAMP):
        attempt('백업', backup)

    def backend():
        text = run(['bash', os.path.join(DEPLOY_DIR, 'metrics.sh'), 'raw'], timeout=60)
        return backend_values(parse_prometheus(text), now)
    attempt('백엔드 지표', backend)

    def access():
        done = subprocess.run(EDGE_COMPOSE + ['logs', '--no-log-prefix', '--since', WINDOW, 'caddy'],
                              capture_output=True, text=True, timeout=60, check=True)
        lines = [line for line in done.stdout.splitlines() if '"logger":"http.log.access' in line]
        return access_values(lines)
    attempt('접근 로그', access)

    return values, failures


# ── GCP로 보내는 부분 ──

def metadata(path):
    request = urllib.request.Request(METADATA + path, headers={'Metadata-Flavor': 'Google'})
    with urllib.request.urlopen(request, timeout=5) as response:
        return response.read().decode()


def send(values):
    project = metadata('project/project-id')
    instance = metadata('instance/id')
    zone = metadata('instance/zone').rsplit('/', 1)[-1]
    token = json.loads(metadata('instance/service-accounts/default/token'))['access_token']
    end = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
    series = [{
        'metric': {'type': PREFIX + name, 'labels': labels},
        'resource': {'type': 'gce_instance',
                     'labels': {'project_id': project, 'instance_id': instance, 'zone': zone}},
        'metricKind': 'GAUGE',
        'valueType': 'DOUBLE',
        'points': [{'interval': {'endTime': end}, 'value': {'doubleValue': float(value)}}],
    } for name, labels, value in values]
    # 한 번에 200개까지 받는다. 지금은 50개쯤이다.
    for start in range(0, len(series), 200):
        request = urllib.request.Request(
            f'https://monitoring.googleapis.com/v3/projects/{project}/timeSeries',
            data=json.dumps({'timeSeries': series[start:start + 200]}).encode(),
            headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'},
            method='POST')
        try:
            with urllib.request.urlopen(request, timeout=20) as response:
                response.read()
        except urllib.error.HTTPError as error:
            # 응답 본문에는 어느 값이 왜 거절됐는지 들어 있다. 토큰은 들어 있지 않다.
            raise RuntimeError(f'GCP가 {error.code}로 답했습니다: {error.read().decode()[:500]}') from None


def main():
    dry_run = '--dry-run' in sys.argv[1:]
    values, failures = collect()
    for failure in failures:
        print(f'모으지 못함: {failure}', file=sys.stderr)
    if dry_run:
        for name, labels, value in values:
            label_text = ','.join(f'{key}={val}' for key, val in sorted(labels.items()))
            print(f'{name}{{{label_text}}} {value:.4f}')
        return 0
    if not values:
        print('보낼 값이 없습니다.', file=sys.stderr)
        return 1
    send(values)
    print(f'지표 {len(values)}개를 보냈습니다.' + (f' 모으지 못한 것 {len(failures)}가지.' if failures else ''))
    return 0


if __name__ == '__main__':
    sys.exit(main())
