# KAN-89 백엔드 성능 지표 수집: API 요청량 · 응답 시간, 프록시 접근 로그, 외부 가용성 점검

- Jira: [KAN-89](https://it-ting.atlassian.net/browse/KAN-89)
- 브랜치: `chore/infra/KAN-89-backend-metrics`

## 계획

### 목표

`docs/infra/monitoring-metrics.md`의 "백엔드 성능 지표" 네 가지(API 요청량과 처리 결과, 응답 시간 p95, 외부 가용성, 의존 서비스의 지연과 실패)를 운영 서버에서 실제로 볼 수 있게 한다. 지금은 수집 수단이 없다.

범위 밖:
- 서버 자원(메모리 · 디스크 · Redis)과 예약 작업 감시. KAN-92에서 한다
- 지표를 시간대별로 쌓아 그래프로 보기. KAN-92에서 서버가 5분마다 요약 값을 GCP로 보낼 때 API 요약(요청 수, `5xx`, p95)을 함께 보낸다
- 사용자 행동 지표. KAN-90, 93, 94

### 정한 것

| # | 질문 | 정한 답 | 정한 사람 |
|---|---|---|---|
| 1 | 서버 지표를 어디서 보나 | GCP 모니터링과 알림. 관리자 화면에는 넣지 않는다(서버가 죽으면 함께 죽는다) | 사용자 (2026-12-09) |
| 2 | 알림을 어디로 받나 | 서비스용 메일 주소. Discord는 나중에 웹후크를 넣으면 더한다 | 사용자 (2026-12-09) |
| 3 | 배포 | 테스트 서버에서 확인한 뒤 운영 서버까지 | 사용자 (2026-12-09) |
| 4 | 명세 | 서버 상태는 GCP 기본 모니터링에서 본다 | `docs/spec/11-admin.md` 현황 5 |

### 이번에 정할 것

| # | 무엇 | 정한 답 | 까닭 | 정한 사람 |
|---|---|---|---|---|
| A | 수집 방법 | 백엔드가 이미 모으는 지표(Micrometer)를 서버 안에서만 열리는 주소 `/actuator/prometheus`로 내보내고, 서버의 스크립트 `metrics.sh`가 읽어 표로 보여 준다. 지표를 쌓아 두는 서버(Prometheus, Grafana)는 띄우지 않는다 | VM이 4GB이고 컨테이너 상한의 합이 이미 약 3.3GB다. 지표를 전부 GCP로 보내면 API × 상태 × 구간만큼 값이 늘어 무료 범위(한 달 150MiB)를 넘는다 | Claude가 정함(2026-12-09 위임) |
| B | 지표 주소를 어떻게 막나 | 두 겹으로 막는다. 프록시는 `/actuator/health`만 넘긴다(지금과 같음). 백엔드도 요청이 들어온 서버 쪽 주소가 루프백(127.0.0.1)일 때만 받고 아니면 `404`로 답한다 | `prod`에서 내부 정보가 열리는 것은 P0다. 프록시 설정이 바뀌어도 새지 않아야 한다. 보낸 쪽 주소는 `X-Forwarded-For`로 바뀔 수 있어 믿지 않는다 | Claude가 정함(2026-12-09 위임) |
| C | 접근 로그에 무엇을 남기나 | 메서드, 주소(`?` 앞까지), 상태 코드, 걸린 시간, 크기. IP 주소, 헤더(쿠키 포함), 주소의 `?` 뒤는 지운다 | 개인정보처리방침이 IP 주소를 "요청 횟수를 세는 데만 쓰고 최대 24시간 뒤 지운다"고 적는다. `?` 뒤에는 비밀번호 재설정 토큰과 Google 로그인 코드가 온다 | Claude가 정함(2026-12-09 위임) |
| D | 접근 로그를 어디에 두나 | 프록시 컨테이너의 표준 출력. Docker가 20MB씩 5개까지 남긴다 | 따로 지울 일이 없다. 디스크를 100MB 넘게 쓰지 않는다 | Claude가 정함(2026-12-09 위임) |
| E | 외부 점검 | GCP Monitoring의 가동 점검 둘(`/`, `/actuator/health`), 5분마다. 두 지역 이상에서 5분 넘게 실패하면 메일 | 서버 밖에서 봐야 서버가 죽은 것을 안다. 한 달 100만 번까지 무료이고 약 10만 번 쓴다. 한 지역만 실패하는 것은 그 지역의 망 문제일 때가 많다 | Claude가 정함(2026-12-09 위임) |
| F | 의존 서비스 지표 | DB 연결(HikariCP)과 Redis 명령(Lettuce)은 이미 모이는 지표를 쓴다. 메일과 Mattermost 발송은 걸린 시간과 성공 · 실패를 새 지표 `itting.external.send`로 센다 | 발송 실패는 지금 로그에만 남는다. 받는 사람과 주소는 지표에 넣지 않는다 | Claude가 정함(2026-12-09 위임) |
| G | 테스트 서버 | 접근 로그와 `metrics.sh`는 테스트 서버에도 둔다. 외부 점검과 알림은 운영 서버에만 건다 | 테스트 서버에서 먼저 확인할 수 있어야 한다. 테스트 서버가 잠깐 죽는 것은 알림을 받을 일이 아니다 | Claude가 정함(2026-12-09 위임) |

### 만들 것

| 파일 | 내용 |
|---|---|
| `backend/build.gradle` | `micrometer-registry-prometheus` |
| `backend/src/main/resources/application.yml` | `prometheus` 주소 열기, 응답 시간의 구간별 건수 |
| `global/security/ActuatorAccessFilter` | 헬스체크가 아닌 Actuator 주소는 서버 안에서 온 요청만 |
| `global/metrics/ExternalSendMetrics` | 메일 · Mattermost 발송의 시간과 결과 |
| `auth/service/VerificationMailService`, `MattermostService` | 위 지표를 남긴다 |
| `deploy/edge/caddy/Caddyfile.prod`, `Caddyfile` | 접근 로그 |
| `deploy/edge/compose.yaml` | 프록시 로그 크기 제한 |
| `deploy/metrics.sh`, `deploy/metrics_report.py` | 지표와 접근 로그를 표로 |
| `deploy/prod/monitoring/uptime-*.json` | 알림 정책 |
| `docs/infra/prod-server.md`, `monitoring-metrics.md` | 보는 방법, 알림이 왔을 때 |

### 테스트

- 지표 주소: 서버 안에서 부르면 `200`이고 API · DB 연결 · 발송 지표가 들어 있다. 다른 주소로 들어온 요청은 `404`, `X-Forwarded-For`로 속여도 `404`. 헬스체크는 어디서나 `200`
- 표 만들기: API 한 줄의 건수와 p95, 의존 서비스, 접근 로그의 `502`(`scripts/ci/check-deploy-scripts.sh`)
- 프록시 설정: `caddy validate`, 실제로 띄워 로그 한 줄에 쿠키 · IP · `?` 뒤가 없는지
- 테스트 서버에 배포한 뒤 `metrics.sh` 세 가지를 돌려 본다

## 결과

### 한눈에 보기

```mermaid
flowchart TD
    U["사용자 요청"] --> C["프록시(Caddy)"]
    C -->|"접근 로그: 상태 · 시간<br/>IP · 헤더 · ? 뒤는 지움"| L["컨테이너 로그<br/>20MB × 5"]
    C --> B["백엔드"]
    B -->|"Micrometer"| M["지표: API · DB 연결 · Redis · 발송"]
    M --> P["/actuator/prometheus"]
    X["프록시 · 다른 컨테이너에서 온 요청"] -->|"404"| P
    S["서버의 metrics.sh<br/>(백엔드 컨테이너 안에서 부름)"] -->|"200"| P
    S --> L
    S --> T["표: API별 요청 · 실패 · p95"]
    G["GCP 가동 점검<br/>5분마다 / 와 /actuator/health"] --> C
    G -->|"두 지역 이상 5분 실패"| E["메일 알림"]
```

### 바꾼 것

| 파일 | 내용 |
|---|---|
| `backend/build.gradle` | `io.micrometer:micrometer-registry-prometheus` |
| `backend/src/main/resources/application.yml` | `management.endpoints.web.exposure.include`에 `prometheus`. `http.server.requests`와 `itting.external.send`의 구간별 건수 |
| `backend/.../global/security/ActuatorAccessFilter.java` | 새 파일. `/actuator/health` 말고는 루프백으로 들어온 요청만 통과, 아니면 `404` |
| `backend/.../global/metrics/ExternalSendMetrics.java` | 새 파일. `itting.external.send`(`target`, `result`) |
| `backend/.../auth/service/VerificationMailService.java`, `MattermostService.java` | 보낼 때마다 시간과 결과를 남긴다. Mattermost는 웹후크 하나에 보낼 때마다 센다 |
| `backend/src/test/.../global/metrics/ActuatorMetricsApiTests.java` | 테스트 4개 |
| `deploy/edge/caddy/Caddyfile.prod`, `Caddyfile` | `log` 블록 |
| `deploy/edge/compose.yaml` | `logging`(20MB × 5) |
| `deploy/metrics.sh`, `deploy/metrics_report.py` | 새 파일 |
| `deploy/prod/monitoring/uptime-home.json`, `uptime-health.json` | 알림 정책 |
| `scripts/ci/check-deploy-scripts.sh`, `.github/workflows/ci.yml` | 표 만들기 검사 5개, `metrics.sh` 문법 검사 |
| `docs/infra/prod-server.md` | "지표 보기", "외부 점검과 알림", "알림이 왔을 때" |
| `docs/infra/monitoring-metrics.md` | "지금 수집 상태" |

GCP에 만든 것(프로젝트 `it-ting-server`): 알림 채널 "디굴디굴 운영 메일", 가동 점검 `it-ting-prod-home` · `it-ting-prod-health`, 알림 정책 둘.

### 확인한 것

- `backend/`에서 `./gradlew build` 통과(결과는 PR 본문)
- `ActuatorMetricsApiTests` 4개: 서버 안에서는 지표가 나오고, 다른 주소로 들어온 요청과 헤더로 속인 요청은 `404`, 헬스체크는 `200`
- `caddy validate`가 두 설정 모두 "Valid configuration". 같은 `log` 블록으로 Caddy를 띄워 `Cookie` 헤더와 `?token=…`을 붙여 불렀을 때 로그 한 줄에 `uri":"/password-reset"`만 남고 헤더와 IP가 없는 것을 봤다
- `bash scripts/ci/check-deploy-scripts.sh` 모두 통과
- GCP: 점검 둘과 알림 정책 둘이 만들어지고 켜져 있다. 알림 메일이 실제로 오는지는 서버를 일부러 내려야 해서 확인하지 않았다

### 계획과 달라진 점

- 티켓은 "API별 분당 요청 수"를 적지만 이번에는 띄운 뒤부터의 합계와 접근 로그의 기간별 요약까지만 만들었다. 시간대별로 쌓는 일은 KAN-92에서 요약 값을 GCP로 보내는 것으로 한다(이번에 정할 것 A).
- Redis의 오류 · 타임아웃 건수는 따로 세지 않았다. Lettuce가 모으는 명령 시간만 보여 준다. Redis가 죽으면 헬스체크가 `DOWN`이 되어 외부 점검 알림으로 온다.

### 병합 뒤 고친 것

- Codex P0: 비밀번호 재설정 토큰은 `?` 뒤가 아니라 경로에 있어(`/password-reset/<토큰>`, `/api/v1/password-resets/<토큰>`) 접근 로그에 남았다. 지적을 끝까지 읽지 않고 병합했고, 어느 서버에도 배포하기 전에 따로 고쳤다. 정규식을 `(/password-resets?/)[^/?]+|\?.*$`로 바꿔 경로의 토큰도 지운다. Caddy 2.11을 띄워 토큰 · 코드 · 쿠키를 넣은 요청 7개를 보냈을 때 로그에 하나도 남지 않는 것을 봤다.

### 남은 일

- 알림 메일이 실제로 오는지. 처음 알림이 올 때 확인한다
- Discord 알림. 사용자가 웹후크를 준비하면 GCP 알림 채널이나 서버 스크립트에 더한다
- KAN-92: 서버 자원 · 예약 작업 감시, API 요약 값을 GCP로 보내 시간대별로 보기

### 검토 순서

1. `backend/.../global/security/ActuatorAccessFilter.java`와 `ActuatorMetricsApiTests.java`
2. `backend/src/main/resources/application.yml`의 `management`
3. `deploy/edge/caddy/Caddyfile.prod`의 `log`
4. `deploy/metrics.sh`, `deploy/metrics_report.py`
5. `docs/infra/prod-server.md`의 "지표 보기"
