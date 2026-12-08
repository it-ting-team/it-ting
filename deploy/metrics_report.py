#!/usr/bin/env python3
"""metrics.sh가 부른다. 표준 입력으로 받은 글을 표로 바꿔 찍는다. 파이썬 표준 라이브러리만 쓴다.

  metrics_report.py api [글자]   Prometheus 글 → API별 요청 수 · 실패 수 · 응답 시간 p95
  metrics_report.py deps         Prometheus 글 → DB 연결, 메일 · Mattermost 발송, Redis 명령
  metrics_report.py access       프록시 접근 로그(JSON 줄) → 상태 코드별 건수, p95, 5xx 목록
"""
import json
import re
import sys
from collections import defaultdict

SAMPLE = re.compile(r'^([a-zA-Z_:][a-zA-Z0-9_:]*)(?:\{(.*)\})?\s+(\S+)')
LABEL = re.compile(r'([a-zA-Z_][a-zA-Z0-9_]*)="((?:[^"\\]|\\.)*)"')


def parse_prometheus(lines):
    """(이름, 라벨 dict, 값) 목록. 주석과 읽지 못한 줄은 건너뛴다."""
    samples = []
    for line in lines:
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


def quantile(buckets, q):
    """누적 구간 [(상한, 누적 건수)]에서 q 지점이 들어가는 구간의 상한(초). 건수가 없으면 None."""
    buckets = sorted(buckets)
    if not buckets or buckets[-1][1] <= 0:
        return None
    target = buckets[-1][1] * q
    for upper, count in buckets:
        if count >= target:
            return upper
    return buckets[-1][0]


def seconds(value):
    if value is None:
        return '-'
    if value == float('inf'):
        return '구간 밖'
    if value < 1:
        return f'{value * 1000:.0f}ms'
    return f'{value:.2f}s'


def table(header, rows):
    widths = [max(len(str(row[i])) for row in [header] + rows) for i in range(len(header))]
    for row in [header] + rows:
        print('  '.join(str(cell).ljust(widths[i]) for i, cell in enumerate(row)).rstrip())


def report_api(samples, needle):
    counts = defaultdict(lambda: defaultdict(float))
    buckets = defaultdict(lambda: defaultdict(float))
    for name, labels, value in samples:
        key = (labels.get('method', ''), labels.get('uri', ''))
        if needle and needle not in key[1]:
            continue
        if name == 'http_server_requests_seconds_count':
            counts[key][labels.get('status', '')[:1]] += value
        elif name == 'http_server_requests_seconds_bucket':
            upper = float('inf') if labels.get('le') == '+Inf' else float(labels.get('le', 'inf'))
            buckets[key][upper] += value
    rows = []
    for key, by_class in counts.items():
        total = sum(by_class.values())
        rows.append((total, key, by_class))
    rows.sort(key=lambda row: -row[0])
    print('백엔드를 띄운 뒤부터 지금까지의 합계입니다. p95는 그 값이 들어가는 구간의 상한입니다.')
    table(['요청', '2xx', '4xx', '5xx', 'p95', '메서드', '주소'], [
        [f'{total:.0f}', f'{by.get("2", 0):.0f}', f'{by.get("4", 0):.0f}', f'{by.get("5", 0):.0f}',
         seconds(quantile(list(buckets[key].items()), 0.95)), key[0], key[1]]
        for total, key, by in rows
    ])


def report_deps(samples):
    values = defaultdict(float)
    sends = defaultdict(lambda: defaultdict(float))
    send_buckets = defaultdict(lambda: defaultdict(float))
    redis = defaultdict(lambda: defaultdict(float))
    for name, labels, value in samples:
        if name.startswith('hikaricp_connections'):
            values[name] += value
        elif name in ('itting_external_send_seconds_count', 'itting_external_send_seconds_sum'):
            sends[labels.get('target', '')][name[-5:] + ':' + labels.get('result', '')] += value
        elif name == 'itting_external_send_seconds_bucket':
            upper = float('inf') if labels.get('le') == '+Inf' else float(labels.get('le', 'inf'))
            send_buckets[labels.get('target', '')][upper] += value
        elif name in ('lettuce_command_completion_seconds_count', 'lettuce_command_completion_seconds_sum',
                      'lettuce_command_completion_seconds_max'):
            redis[name][labels.get('command', '')] += value
    print('== DB 연결(HikariCP)')
    table(['항목', '값'], [
        ['쓰는 중', f'{values["hikaricp_connections_active"]:.0f}'],
        ['쉬는 중', f'{values["hikaricp_connections_idle"]:.0f}'],
        ['연결을 기다리는 요청', f'{values["hikaricp_connections_pending"]:.0f}'],
        ['연결을 못 얻고 끝난 횟수(띄운 뒤부터)', f'{values["hikaricp_connections_timeout_total"]:.0f}'],
        ['상한', f'{values["hikaricp_connections_max"]:.0f}'],
    ])
    print()
    print('== 메일 · Mattermost 발송(띄운 뒤부터)')
    rows = []
    for target in sorted(sends):
        by = sends[target]
        success, failure = by.get('count:success', 0), by.get('count:failure', 0)
        rows.append([target, f'{success:.0f}', f'{failure:.0f}',
                     seconds(quantile(list(send_buckets[target].items()), 0.95))])
    if rows:
        table(['대상', '성공', '실패', 'p95'], rows)
    else:
        print('아직 보낸 적이 없습니다.')
    print()
    print('== Redis 명령(띄운 뒤부터)')
    counts = redis['lettuce_command_completion_seconds_count']
    if counts:
        total = sum(counts.values())
        spent = sum(redis['lettuce_command_completion_seconds_sum'].values())
        slowest = max(redis['lettuce_command_completion_seconds_max'].values(), default=0)
        table(['항목', '값'], [
            ['명령 수', f'{total:.0f}'],
            ['평균 시간', seconds(spent / total if total else None)],
            ['최근 가장 오래 걸린 명령', seconds(slowest)],
        ])
    else:
        print('Redis 명령 지표가 없습니다.')


def report_access(lines):
    by_class = defaultdict(int)
    durations = []
    errors = defaultdict(int)
    total = 0
    for line in lines:
        start = line.find('{')
        if start < 0:
            continue
        try:
            entry = json.loads(line[start:])
        except ValueError:
            continue
        if 'status' not in entry or 'request' not in entry:
            continue
        total += 1
        status = int(entry['status'])
        by_class[f'{status // 100}xx'] += 1
        durations.append(float(entry.get('duration', 0)))
        if status >= 500:
            request = entry['request']
            errors[(status, request.get('method', ''), request.get('uri', ''))] += 1
    if total == 0:
        print('이 기간의 접근 로그가 없습니다.')
        return
    durations.sort()
    p95 = durations[min(len(durations) - 1, int(len(durations) * 0.95))]
    print(f'요청 {total}건, 응답 시간 p95 {seconds(p95)}')
    table(['상태', '건수', '비율'], [
        [name, count, f'{count * 100 / total:.1f}%'] for name, count in sorted(by_class.items())
    ])
    if errors:
        print()
        print('5xx (502는 백엔드에 닿지 못한 요청입니다)')
        table(['건수', '상태', '메서드', '주소'], [
            [count, status, method, uri]
            for (status, method, uri), count in sorted(errors.items(), key=lambda item: -item[1])[:30]
        ])


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else ''
    lines = sys.stdin.read().splitlines()
    if mode == 'api':
        report_api(parse_prometheus(lines), sys.argv[2] if len(sys.argv) > 2 else '')
    elif mode == 'deps':
        report_deps(parse_prometheus(lines))
    elif mode == 'access':
        report_access(lines)
    else:
        print(__doc__, file=sys.stderr)
        sys.exit(2)


if __name__ == '__main__':
    main()
