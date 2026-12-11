#!/usr/bin/env python3
"""deploy/prod/monitor.py가 서버에서 읽은 글을 숫자로 제대로 바꾸는지 본다. 명령과 GCP는 부르지 않는다.

check-deploy-scripts.sh가 부른다: python3 scripts/ci/check_monitor.py <deploy/prod 폴더>
한 줄에 하나씩 "이름=값"을 찍고, 그 줄을 셸 쪽에서 기대한 값과 견준다.
"""
import sys

sys.path.insert(0, sys.argv[1])
import monitor as m  # noqa: E402

print('disk=%.2f' % m.parse_disk(
    'Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/sda1 50000 10000 40000 20% /'))
print('redis=%.2f' % m.parse_redis('used_memory:134217728\r\nmaxmemory:268435456\r\n', 0))
print('memory=%.2f' % m.parse_stats('it-ting-prod-backend-1|700MiB / 1.4GiB')['it-ting-prod-backend-1'])

values = m.backend_values(m.parse_prometheus(
    'process_uptime_seconds 100\n'
    'itting_job_last_success{job="MeetupReminderJob.sendDueReminders"} 940\n'
    'itting_push_send_total{result="error"} 2\n'
    'itting_external_send_seconds_count{result="failure",target="mail"} 3\n'), 1000)
ages = {labels['job']: value for name, labels, value in values if name == 'job_age_seconds'}
print('job_done=%d' % ages['MeetupReminderJob.sendDueReminders'])
print('job_never=%d' % ages['MeetupApplicationDeadlineJob.rejectExpiredApplications'])
print('push=%d' % {name: value for name, labels, value in values if not labels}['push_failures'])

access = {name: value for name, labels, value in m.access_values([
    '{"logger":"http.log.access.log0","request":{},"duration":0.2,"status":502}',
    '{"logger":"http.log.access.log0","request":{},"duration":0.1,"status":200}',
])}
print('requests=%d errors=%d' % (access['requests_5m'], access['errors_5xx_5m']))

# 멈춘 컨테이너는 container_running=0으로 나가고, 메모리를 잴 목록에서는 빠진다.
states, running = m.container_states(
    'aaa|/it-ting-prod-backend-1|2|true\nbbb|/it-ting-prod-frontend-1|0|false\n')
stopped = {labels['container']: value for name, labels, value in states if name == 'container_running'}
print('stopped=%d running=%d stats=%s' % (
    stopped['it-ting-prod-frontend-1'], stopped['it-ting-prod-backend-1'], ','.join(running)))

# 4xx는 상태 코드별로 센다. 늘 보내는 코드는 없어도 0을 보내고, 5xx는 4xx에 넣지 않는다. 비율은 4xx ÷ 전체 요청이다.
client = m.access_values([
    '{"logger":"http.log.access.log0","request":{},"duration":0.1,"status":200}',
    '{"logger":"http.log.access.log0","request":{},"duration":0.1,"status":401}',
    '{"logger":"http.log.access.log0","request":{},"duration":0.1,"status":401}',
    '{"logger":"http.log.access.log0","request":{},"duration":0.1,"status":418}',
    '{"logger":"http.log.access.log0","request":{},"duration":0.1,"status":502}',
])
by_status = {labels['status']: value for name, labels, value in client if name == 'errors_4xx_5m'}
ratio = {name: value for name, labels, value in client if not labels}['error_4xx_ratio_5m']
print('4xx_401=%d 4xx_404=%d 4xx_418=%d 4xx_502=%s ratio=%.2f' % (
    by_status['401'], by_status['404'], by_status['418'], by_status.get('502'), ratio))
# 요청이 없던 5분에는 비율을 보내지 않는다.
print('ratio_without_requests=%s' % ('error_4xx_ratio_5m' in [name for name, labels, value in m.access_values([])]))
