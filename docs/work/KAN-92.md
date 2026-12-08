# KAN-92 서버 자원 · 예약 작업 감시: Redis 메모리, 컨테이너, 디스크, 작업 마지막 성공 알림

- Jira: [KAN-92](https://it-ting.atlassian.net/browse/KAN-92)
- 브랜치: `chore/infra/KAN-92-resource-monitor`

## 계획

### 목표

서버가 한계에 닿기 전에, 그리고 예약 작업이 멈췄을 때 알 수 있게 한다. 지표는 `docs/infra/monitoring-metrics.md`의 "서버 자원과 예약 작업"에 있다. 지금은 서버에 들어가 `docker stats`, `df -h`로 직접 봐야 하고, 예약 작업은 백엔드 로그로만 알 수 있다.

범위 밖:
- VM 크기를 올리는 일
- 테스트 서버의 감시. 운영 서버에만 건다
- Discord 알림. 사용자가 웹후크를 준비하면 더한다

### 정한 것

| # | 질문 | 정한 답 | 정한 사람 |
|---|---|---|---|
| 1 | 서버 지표를 어디서 보나 | GCP 모니터링 대시보드와 알림. 관리자 화면에는 넣지 않는다 | 사용자 (2026-12-09) |
| 2 | 알림 채널 | 서비스용 메일 주소(GCP 알림 채널 "디굴디굴 운영 메일", KAN-89에서 만듦) | 사용자 (2026-12-09) |
| 3 | 지표 주소 | 서버 안에서만 열리는 `/actuator/prometheus` | KAN-89 |

### 이번에 정할 것

| # | 무엇 | 정한 답 | 까닭 | 정한 사람 |
|---|---|---|---|---|
| A | VM 지표를 어떻게 모으나 | 서버의 스크립트 `prod/monitor.py`가 5분마다 모아 GCP Monitoring의 사용자 지표로 보낸다. GCP의 에이전트(Ops Agent)는 깔지 않는다 | 에이전트는 메모리를 100MB 넘게 쓰는데 VM에 여유가 700MB쯤이다. 컨테이너별 메모리, Redis, 예약 작업, 백업은 에이전트로도 나오지 않아 어차피 스크립트가 필요하다 | Claude가 정함(2026-12-09 위임) |
| B | 예약 작업의 마지막 성공을 어떻게 아나 | 백엔드가 `@Scheduled` 메서드가 예외 없이 끝난 시각을 지표 `itting.job.last.success`로 내보낸다. 작업 코드는 고치지 않고 한곳에서 감싼다 | 작업이 늘어도 따로 손대지 않아도 된다 | Claude가 정함(2026-12-09 위임) |
| C | 백업의 마지막 성공 | `backup.sh`가 성공할 때 시각을 `prod/.state/backup-last-success`에 적는다 | systemd가 아는 것은 마지막으로 "끝난" 시각이라 실패와 구분되지 않는다 | Claude가 정함(2026-12-09 위임) |
| D | 알림 기준 | 디스크 80%, Redis 80%, 컨테이너 메모리 90%(15분), 다시 뜸 3번, 꺼짐 10분, 백업 26시간, 1분 작업 10분, `5xx` 5분에 10건, 값이 15분 오지 않음 | 디스크 · Redis · 백업은 지표 문서의 값이다. 나머지는 배포 중의 짧은 끊김에 울리지 않는 선에서 잡았다. 운영하면서 고친다 | Claude가 정함(2026-12-09 위임) |
| E | API 요약 | 프록시 접근 로그의 최근 5분에서 요청 수, `5xx` 수, p95를 세어 함께 보낸다 | KAN-89에서 남긴 "시간대별로 보기"를 값 세 개로 채운다. API별로 나누면 값이 수백 개로 늘어 무료 범위를 넘는다 | Claude가 정함(2026-12-09 위임) |
| F | 서비스 계정의 권한 | `it-ting-prod-vm`에 프로젝트의 `roles/monitoring.metricWriter`를 더한다 | 지표 쓰기만 할 수 있다. 읽기나 다른 자원은 건드리지 못한다 | Claude가 정함(2026-12-09 위임) |

### 만들 것

| 파일 | 내용 |
|---|---|
| `global/metrics/ScheduledJobMetricsConfig` | 예약 작업의 마지막 성공 시각, 실패 횟수 |
| `realtime/service/EventStreamConnections` | 열려 있는 연결 수, 연 횟수 |
| `notification/service/PushNotificationListener` | 푸시 결과별 건수 |
| `deploy/prod/monitor.py`, `it-ting-monitor.service`, `it-ting-monitor.timer` | 모아서 보내는 스크립트와 타이머 |
| `deploy/prod/backup.sh` | 성공 시각 남기기 |
| `deploy/setup-server.sh` | 타이머 설치 |
| `deploy/prod/monitoring/alert-*.json`, `dashboard.json` | 알림 정책 9개, 대시보드 |
| `docs/infra/prod-server.md`, `monitoring-metrics.md` | 보는 방법, 알림이 왔을 때 |

### 테스트

- 예약 작업이 끝나면 마지막 성공 시각이 남고, 예외로 끝나면 실패만 센다
- 스크립트가 `df`, `redis-cli info`, `docker stats`, 백엔드 지표, 접근 로그를 숫자로 바꾸는 부분(`scripts/ci/check_monitor.py`)
- 운영 서버에 배포한 뒤 `monitor.py --dry-run`으로 값을 보고, 한 번 보내 GCP에 들어오는지 본다

## 결과

### 한눈에 보기

```mermaid
flowchart TD
    T["it-ting-monitor.timer<br/>5분마다"] --> S["prod/monitor.py"]
    S --> D["df: 디스크"]
    S --> R["redis-cli: Redis 메모리"]
    S --> C["docker stats · inspect:<br/>컨테이너 메모리 · 다시 뜬 횟수"]
    S --> B["백업 성공 시각 파일"]
    S --> P["백엔드 지표:<br/>예약 작업 · 연결 수 · 발송 · 푸시"]
    S --> L["프록시 접근 로그 최근 5분:<br/>요청 · 5xx · p95"]
    S -->|"VM 서비스 계정"| G["GCP Monitoring 사용자 지표"]
    G --> V["대시보드: 디굴디굴 운영 서버"]
    G --> A{"기준을 넘었나<br/>또는 15분 넘게 값이 없나"}
    A -- "예" --> M["메일 알림"]
```

### 바꾼 것

| 파일 | 내용 |
|---|---|
| `backend/.../global/metrics/ScheduledJobMetricsConfig.java` | 새 파일. `@Scheduled` 메서드를 감싸 `itting.job.last.success`(끝난 시각), `itting.job.failures`를 남긴다 |
| `backend/.../realtime/service/EventStreamConnections.java` | `itting.event.stream.connections`, `itting.event.stream.opened` |
| `backend/.../notification/service/PushNotificationListener.java` | `itting.push.send`(`result`: success, expired, rejected, error) |
| `backend/src/test/.../global/metrics/ScheduledJobMetricsTests.java` | 테스트 2개 |
| `deploy/prod/monitor.py` | 새 파일. 값을 모아 `custom.googleapis.com/itting/*`로 보낸다. `--dry-run`은 찍기만 한다 |
| `deploy/prod/it-ting-monitor.service`, `it-ting-monitor.timer` | 새 파일. 5분마다 |
| `deploy/prod/backup.sh` | 성공하면 `prod/.state/backup-last-success`에 시각을 적는다 |
| `deploy/setup-server.sh` | 6단계: 감시 타이머 설치 |
| `deploy/prod/monitoring/alert-*.json`, `dashboard.json` | 알림 정책 9개, 대시보드 |
| `scripts/ci/check_monitor.py`, `check-deploy-scripts.sh`, `.github/workflows/ci.yml` | 숫자로 바꾸는 부분 검사 7개, 문법 검사 |
| `docs/infra/prod-server.md` | "서버 자원과 예약 작업 감시", 알림별로 먼저 볼 것 |
| `docs/infra/monitoring-metrics.md` | "지금 수집 상태" |

### 확인한 것

- `backend/`에서 `./gradlew build` 통과(결과는 PR 본문)
- `ScheduledJobMetricsTests` 2개: 실제 작업 빈(`NotificationCleanupJob`)을 부르면 시각이 남고, 예외로 끝나면 실패만 센다
- `bash scripts/ci/check-deploy-scripts.sh` 모두 통과
- 운영 서버에 배포한 뒤 확인(2026-12-09, PR #102):

  | 본 것 | 결과 |
  |---|---|
  | 테스트 서버 `metrics.sh api` · `deps` · `access 15m` | 표가 나온다 |
  | 운영 서버 `metrics.sh api` | 표가 나온다. `/actuator/prometheus`는 밖에서 404 |
  | `monitor.py --dry-run` | 지표 30개(디스크 11.9%, Redis 0.7%, 컨테이너 5개의 실행 · 다시 뜬 횟수 · 메모리, DB 연결, 실시간 연결, 1분 작업 2개, 발송 실패, 5분 요청 · 5xx · p95) |
  | 감시 타이머 | `it-ting-monitor.timer` 설치 · 켬. 첫 실행 "지표 30개를 보냈습니다." |
  | 알림 정책 | 9개를 만들었다(기존 가용성 2개와 합쳐 11개, 모두 켜짐, 채널 1개) |
  | 대시보드 | 만들었다 |

- 감시 타이머는 준비 스크립트를 통째로 다시 돌리지 않고 6단계의 명령(`install` 2개, `systemctl enable --now`)만 실행했다
- 백업 알림 정책은 `backup_age_seconds` 지표가 있어야 만들어진다. 그날 백업(04:00)이 새 `backup.sh`가 올라가기 직전에 돌아 기록 파일이 없었으므로, 백업을 한 번 더 돌린 뒤 만들었다
- 매일 도는 작업(`*CleanupJob`)의 시각은 그 작업이 처음 돈 뒤부터 온다
- 알림 메일이 실제로 오는지는 확인하지 못했다(일부러 장애를 내지 않았다)

### 리뷰에서 고친 것

- Codex P1: 멈춘 컨테이너가 수집에서 빠져 "컨테이너가 꺼져 있음" 알림이 울리지 않았다. `docker compose ps -q`가 실행 중인 것만 주기 때문이다. `-aq`로 멈춘 것까지 읽고, 실행 상태와 재시작 수를 먼저 모은 뒤 메모리는 실행 중인 것만 잰다. 메모리를 재지 못해도 실행 상태는 보낸다. `check_monitor.py`에 검사를 더했다.
- 남는 한계: `docker compose down`으로 컨테이너를 아예 지우면 읽을 대상이 없어 이 알림은 울리지 않는다. 그 경우는 외부 가용성 검사(KAN-89)가 알린다.

### 계획과 달라진 점

- Redis 오류 · 타임아웃 건수는 보내지 않는다. Redis가 죽으면 헬스체크가 실패해 KAN-89의 외부 점검 알림으로 온다.
- 실시간 소식에 "다시 붙는 횟수"는 연결을 연 횟수(`itting.event.stream.opened`)로 대신한다. 서버에서 `metrics.sh raw`로 본다. GCP로는 보내지 않는다.

### 남은 일

- 알림 기준은 실제 값을 보면서 고친다
- Discord 알림
- 2027년 9월부터 알림 정책에 요금이 붙는다고 예고돼 있다. 그 전에 필요한 정책만 남긴다

### 검토 순서

1. `backend/.../global/metrics/ScheduledJobMetricsConfig.java`와 테스트
2. `deploy/prod/monitor.py`
3. `deploy/prod/monitoring/alert-*.json`
4. `docs/infra/prod-server.md`의 "서버 자원과 예약 작업 감시"
