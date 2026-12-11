# 운영 서버

서비스를 실제로 여는 서버다. 테스트 서버([테스트 서버와 목 사이트](test-server.md))와 같은 방식으로 만들고, 운영에만 필요한 것(DB 백업, 로그 크기 제한, 실제 메일)을 더했다.

| | 운영 서버 | 테스트 서버 |
|---|---|---|
| 주소 | https://diguldigul.site (`www.`는 이 주소로 넘어간다) | https://test.diguldigul.site |
| VM | `it-ting-prod` | `it-ting-test` |
| 다시 배포되는 때 | `test` → `main` PR을 병합할 때 | `dev` → `test` PR을 병합할 때 |
| 워크플로 | `.github/workflows/deploy-prod.yml` | `.github/workflows/deploy-test.yml` |
| 스프링 프로필 | `prod` (Swagger와 헬스체크 상세가 닫혀 있다) | `test` |
| 메일 | Gmail SMTP로 실제로 보낸다 | Mailpit이 받아 둔다 |
| DB 백업 | 매일 04:00에 GCS 버킷으로, 30일 보관 | 없음 |
| 내 PC의 프론트엔드에서 부르기 | 안 된다(허용 출처가 운영 주소 하나) | 된다 |

## 구성

VM 한 대(GCP Compute Engine `e2-medium`, 서울, 프로젝트 `it-ting-server`)에 Docker Compose 묶음 둘을 띄운다. 테스트 서버와는 VM이 다르다. 테스트 서버의 배포나 장애가 운영에 닿지 않는다.

| 묶음 | 폴더 | 들어 있는 것 |
|---|---|---|
| 프록시 | `deploy/edge/` | Caddy. HTTPS 인증서를 자동으로 받고, 서버에서 80 · 443만 밖으로 연다. 설정 파일은 `caddy/Caddyfile.prod` |
| 운영 서버 | `deploy/prod/` | 프론트엔드(Next.js), 백엔드(Spring Boot, 프로필 `prod`), MySQL 8.4, Redis 7.4. 포트를 밖으로 열지 않는다 |

요청이 가는 길:

| 주소 | 가는 곳 |
|---|---|
| `https://<PROD_HOST>/api/*`, `/images/*`, `/actuator/health` | 백엔드 |
| `https://<PROD_HOST>/` 의 나머지 | 프론트엔드 |
| `https://www.<PROD_HOST>/…` | 같은 경로의 `https://<PROD_HOST>/…`로 넘긴다(301) |

- 화면과 API가 같은 주소라 CORS 설정 없이 세션 쿠키가 실린다.
- Swagger(`/swagger-ui.html`, `/v3/api-docs`)는 열리지 않는다. 운영 프로필에서 꺼져 있고 프록시도 백엔드로 넘기지 않는다. API 문서는 테스트 서버에서 본다.
- 올린 사진은 Cloud Storage 버킷(서버 `.env`의 `IMAGE_BUCKET`)에 두고 백엔드가 `https://<PROD_HOST>/images/...`로 준다. `IMAGE_BUCKET`을 비우면 서버의 볼륨(`images-data`)에 둔다. 아래 [올린 사진](#올린-사진).
- 인증 코드 메일과 비밀번호 재설정 메일은 Gmail SMTP로 실제로 보낸다. 계정, 한도, 실패했을 때 보는 법은 아래 [메일 서비스](#메일-서비스).
- 컨테이너 로그는 컨테이너마다 20MB 파일 5개까지만 남는다.
- 컨테이너마다 메모리 상한이 있다(`deploy/prod/compose.yaml`의 `mem_limit`). 합은 약 3.3GB다.

### 저장소의 파일

| 파일 | 내용 |
|---|---|
| `deploy/prod/compose.yaml` | 운영 서버 |
| `deploy/prod/.env.example` | 서버의 `.env`에 넣을 이름 목록(값 없음) |
| `deploy/prod/frontend.build.env` | 운영 서버용 프론트엔드 빌드 값(비밀값 아님) |
| `deploy/prod/backup.sh`, `it-ting-backup.service`, `it-ting-backup.timer` | DB 백업과 그것을 매일 돌리는 systemd 타이머 |
| `deploy/prod/restore.sh` | 백업 파일로 DB를 되돌리는 스크립트 |
| `deploy/prod/backup-lifecycle.json` | 백업 버킷의 수명 규칙(30일 지난 파일 삭제) |
| `deploy/edge/compose.yaml`, `deploy/edge/caddy/Caddyfile.prod` | 프록시 |
| `deploy/deploy.sh`, `setup-server.sh`, `set-env.sh`, `server-env.sh` | 테스트 서버와 함께 쓰는 스크립트. 어느 서버인지는 `.env`가 있는 폴더(`test/` 또는 `prod/`)로 안다 |

서버에는 `deploy/` 폴더가 `/opt/it-ting/`으로 복사된다(`mock/`, `test/`는 빼고). 서버에만 있는 파일은 `/opt/it-ting/prod/.env` 하나다.

### 지킬 것

- MUST NOT: 비밀값(DB 비밀번호, 메일 비밀번호, 웹후크 URL, SSH 키)을 저장소의 파일에 적지 않는다. 서버의 `.env`와 GitHub 시크릿에만 둔다.
- MUST NOT: `deploy/prod/frontend.build.env`에 비밀값을 넣지 않는다. 빌드할 때 JS에 박혀 누구나 볼 수 있다.
- MUST NOT: 테스트 서버의 비밀값(배포용 SSH 키, 푸시 키, DB 비밀번호)을 운영 서버에 다시 쓰지 않는다. 운영용으로 새로 만든다.
- MUST: 서버 설정을 바꿀 때는 서버에서 파일을 직접 고치지 않고 `deploy/`를 고쳐 PR로 올린다. 다음 배포가 서버의 파일을 덮어쓴다(`.env`만 빼고).
- MUST NOT: 운영 서버에서 `docker compose … down -v`를 실행하지 않는다. DB, 로그인 세션, 올린 사진이 모두 지워진다.

## 배포

### 운영 서버에 배포하기

1. 테스트 서버(`https://test.diguldigul.site`)에서 올릴 내용을 확인한다.
2. `test` → `main` PR을 만들어 병합한다(`docs/branch-strategy.md`). `main`에는 `test`와 `hotfix/*`만 들어간다.
3. `deploy-prod` 워크플로가 돈다: 백엔드 `./gradlew build`(테스트 전체), 프론트엔드 타입 검사 · 단위 테스트 → 이미지 둘을 GHCR에 올림(태그는 커밋 SHA와 `prod`) → 서버가 받아 다시 띄움 → `https://<PROD_HOST>/actuator/health`와 첫 화면 확인, `/v3/api-docs`가 닫혀 있는지 확인.
4. 검사가 실패하면 이미지를 만들지 않고 서버는 그대로다.
5. 끝나면 Discord의 배포 채널로 결과가 온다(시크릿 `DISCORD_WEBHOOK_DEPLOY_URL`, 테스트 서버와 같은 채널).

배포하는 동안 백엔드 컨테이너가 새로 뜬다. 뜨는 수십 초 동안 API가 `502`로 답하고, 열려 있던 실시간 소식 연결이 끊겼다가 브라우저가 스스로 다시 붙는다. 로그인 세션은 Redis에 있어 그대로다. 사람이 적은 시간에 병합한다.

DB 마이그레이션은 백엔드가 뜰 때 Flyway가 적용한다. 되돌릴 수 없는 변경(칼럼 삭제 등)이 든 배포는 병합 전에 백업을 한 번 손으로 돌려 둔다(아래 "DB 백업과 복구").

같은 커밋을 다시 배포하려면 GitHub → Actions → `deploy-prod` → Run workflow에서 브랜치 `main`을 고르고 `image_tag`를 비워 실행한다.

### 되돌리기

1. 되돌아갈 커밋의 SHA(40자)를 찾는다. `main` 브랜치의 이전 커밋이다: `git log origin/main --first-parent --format=%H -5`
2. Actions → `deploy-prod` → Run workflow → 브랜치 `main`, `image_tag`에 그 SHA를 적어 실행한다.
3. 새로 빌드하지 않고 그 SHA의 이미지를 받아 띄운다. DB는 되돌아가지 않는다. 이미 적용된 마이그레이션은 그대로 남는다. 옛 코드가 새 테이블 모양과 맞지 않으면 서버가 뜨지 않는다(`ddl-auto: validate`). 그때는 고친 코드를 `hotfix/*`로 올려 앞으로 나아간다.

## 운영 (서버에서)

서버에 들어가기: `gcloud compute ssh it-ting-prod --project=it-ting-server --zone=asia-northeast3-a`

아래 명령은 서버에서 실행한다. `docker` 명령에 권한 오류가 나면 앞에 `sudo`를 붙인다.

| 하려는 일 | 명령 |
|---|---|
| 상태 보기 | `docker compose -f /opt/it-ting/prod/compose.yaml ps` |
| 백엔드 로그 | `docker compose -f /opt/it-ting/prod/compose.yaml logs -f --tail 200 backend` |
| 프론트엔드 로그 | `docker compose -f /opt/it-ting/prod/compose.yaml logs -f --tail 200 frontend` |
| 프록시 로그(인증서 발급 실패 등) | `docker logs --tail 200 it-ting-edge-caddy-1` |
| 백엔드만 다시 시작 | `docker compose -f /opt/it-ting/prod/compose.yaml restart backend` |
| `.env`를 고친 뒤 반영 | `sudo -u deploy bash /opt/it-ting/deploy.sh` |
| DB에 들어가기 | `docker compose -f /opt/it-ting/prod/compose.yaml exec mysql sh -c 'mysql -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"'` |
| 백업 타이머 상태 | `systemctl list-timers it-ting-backup.timer` |
| 마지막 백업 결과 | `journalctl -u it-ting-backup -n 50 --no-pager` |
| API별 요청 수 · 실패 · 응답 시간 | `sudo -u deploy bash /opt/it-ting/metrics.sh api` ([지표 보기](#지표-보기)) |
| 메모리 보기 | `docker stats --no-stream` |
| 디스크 보기 | `df -h /` , `docker system df` |

- `.env`를 고친 뒤의 `deploy.sh`는 가장 최근에 올린 이미지(`prod` 태그)로 다시 띄운다. 되돌리기로 옛 이미지를 띄워 둔 상태라면 `IMAGE_TAG=<그 SHA>`를 앞에 붙인다.
- 백엔드에 새 필수 환경 변수가 생기면(없으면 서버가 뜨지 않는 것) 그 PR에서 `deploy/prod/compose.yaml`의 `backend.environment`에도 더한다. 비밀값이면 `deploy/prod/.env.example`에 이름을 더하고, **병합 전에** 서버의 `.env`에 값을 넣는다. 필요한 이름은 `application-prod.yml` 맨 위에 적혀 있다.
- 실시간 소식과 Redis에 대한 주의는 테스트 서버와 같다([테스트 서버의 운영](test-server.md#운영-서버에서)).
- SSAFY 인증 웹후크와 기수는 `.env`가 아니라 관리자 화면에서 등록한다. 첫 배포 뒤 아무도 가입할 수 없는 상태로 시작하므로 [테스트 서버 문서의 순서](test-server.md#관리자-계정과-ssafy-인증-웹후크)대로 첫 관리자와 웹후크를 넣는다. 웹후크 주소는 매일의 DB 백업에도 들어가므로 백업 버킷의 권한을 넓히지 않는다.

### 지표 보기

무엇을 왜 보는지는 [모니터링 지표 문서](monitoring-metrics.md)의 "백엔드 성능 지표"에 있다. 여기는 보는 방법이다.

| 보려는 것 | 어디서 | 명령 · 주소 |
|---|---|---|
| API별 요청 수, 결과(2xx · 4xx · 5xx), 응답 시간 p95 | 서버 | `sudo -u deploy bash /opt/it-ting/metrics.sh api` (글자를 더하면 그 글자가 든 주소만. 예: `api meetups`) |
| DB 연결 대기 · 타임아웃, 메일 · Mattermost 발송 수 · 실패 · 시간, Redis 명령 시간 | 서버 | `sudo -u deploy bash /opt/it-ting/metrics.sh deps` |
| 프록시가 본 요청: 상태 코드별 건수, p95, `5xx` 목록(백엔드에 닿지 못한 `502` 포함) | 서버 | `sudo -u deploy bash /opt/it-ting/metrics.sh access 1h` (기간은 `15m`, `24h`처럼) |
| 밖에서 첫 화면과 헬스체크가 열리는지 | GCP 콘솔 | Monitoring → Uptime checks의 `it-ting-prod-home`, `it-ting-prod-health` |

- `api`와 `deps`는 백엔드를 띄운 뒤부터의 합계다. 배포하거나 백엔드를 다시 시작하면 0부터 다시 센다. 특정 시간대를 보려면 `access`를 쓴다.
- 지표 주소(`/actuator/prometheus`)는 서버 안에서 부른 요청만 받는다. 프록시는 `/actuator/health`만 넘기고, 백엔드도 컨테이너 밖에서 온 요청에는 `404`로 답한다(`global/security/ActuatorAccessFilter`). `metrics.sh`는 백엔드 컨테이너 안에서 부른다.
- 접근 로그에는 IP 주소, 쿠키를 포함한 헤더, 주소의 `?` 뒤(Google 로그인 코드), 경로에 든 비밀번호 재설정 토큰을 남기지 않는다(`deploy/edge/caddy/Caddyfile.prod`). 로그 파일은 20MB씩 5개까지 남고 오래된 것부터 지워진다.
- 테스트 서버에서도 같은 명령을 쓴다. 외부 점검과 알림은 운영 서버에만 건다.

#### 외부 점검과 알림

GCP Monitoring이 5분마다 여러 지역에서 `https://<PROD_HOST>/`와 `/actuator/health`를 부른다. 두 지역 이상에서 5분 넘게 실패하면 알림 채널 "디굴디굴 운영 메일"(서비스용 메일 주소)로 메일이 온다. 다시 열리면 닫혔다는 메일이 온다.

| 무엇 | 이름 |
|---|---|
| 점검 | `it-ting-prod-home`(`/`), `it-ting-prod-health`(`/actuator/health`) |
| 알림 정책 | "운영: 첫 화면이 열리지 않음", "운영: 백엔드 헬스체크 실패". 내용은 `deploy/prod/monitoring/uptime-*.json` |
| 알림 채널 | "디굴디굴 운영 메일" |

점검은 한 달 100만 번까지 무료이고(지금 약 10만 번), 알림 정책은 2027년 9월 전까지 요금이 없다. 그 뒤에도 가동 점검 지표를 쓰는 정책은 요금이 없다.

다시 만들 때(프로젝트를 옮기거나 지웠을 때):

```bash
# 알림 채널. 끝에 찍히는 이름(projects/…/notificationChannels/…)을 아래에서 쓴다
gcloud beta monitoring channels create --project=it-ting-server --display-name="디굴디굴 운영 메일" --type=email --channel-labels=email_address=<서비스용 메일 주소>
# 점검 둘. Git Bash에서는 경로가 바뀌지 않게 앞에 MSYS2_ARG_CONV_EXCL="--path=" 를 붙인다
gcloud monitoring uptime create it-ting-prod-home --project=it-ting-server --resource-type=uptime-url --resource-labels=host=<도메인>,project_id=it-ting-server --protocol=https --path=/ --period=5 --timeout=10
gcloud monitoring uptime create it-ting-prod-health --project=it-ting-server --resource-type=uptime-url --resource-labels=host=<도메인>,project_id=it-ting-server --protocol=https --path=/actuator/health --period=5 --timeout=10
# 알림 정책. JSON의 check_id를 위에서 만든 점검의 id(이름의 마지막 부분)로 바꾼 뒤 만든다
gcloud alpha monitoring policies create --project=it-ting-server --policy-from-file=deploy/prod/monitoring/uptime-home.json --notification-channels=<알림 채널 이름>
gcloud alpha monitoring policies create --project=it-ting-server --policy-from-file=deploy/prod/monitoring/uptime-health.json --notification-channels=<알림 채널 이름>
```

#### 서버 자원과 예약 작업 감시

서버의 스크립트 `prod/monitor.py`가 5분마다(`it-ting-monitor.timer`) 아래 값을 모아 GCP Monitoring의 사용자 지표 `custom.googleapis.com/itting/<이름>`으로 보낸다. 그래프는 GCP 콘솔 → Monitoring → Dashboards의 "디굴디굴 운영 서버"에서 본다. 기준을 넘으면 알림 채널 "디굴디굴 운영 메일"로 메일이 온다.

| 지표 이름 | 무엇 | 알림 기준 |
|---|---|---|
| `disk_used_ratio` | VM 디스크(50GB)를 쓴 비율 | 80%를 10분 넘게 넘음 |
| `redis_memory_ratio` | Redis가 쓴 메모리 ÷ 상한 256MB | 80%를 10분 넘게 넘음 |
| `container_memory_ratio` | 컨테이너별 메모리 ÷ 상한 | 90%를 15분 넘게 넘음 |
| `container_restarts` | 컨테이너가 스스로 다시 뜬 횟수(배포하면 0부터) | 3번 이상 |
| `container_running` | 컨테이너가 떠 있으면 1 | 10분 넘게 0 |
| `backup_age_seconds` | DB 백업이 마지막으로 성공한 뒤 흐른 시간 | 26시간 넘음 |
| `job_age_seconds` | 예약 작업이 마지막으로 끝난 뒤 흐른 시간(`job`별) | 1분마다 도는 두 작업이 10분 넘게 끝나지 않음 |
| `requests_5m`, `errors_5xx_5m`, `response_p95_seconds_5m` | 프록시가 본 최근 5분의 요청 수, `5xx` 수, 응답 시간 p95 | `5xx`가 5분에 10건 넘음 |
| `errors_4xx_5m` | 프록시가 본 최근 5분의 `4xx` 수(`status`별. `400` · `401` · `403` · `404` · `409` · `429`는 없어도 0을 보내고, 그 밖의 코드는 나온 5분에만 보낸다) | 없음(그래프로 본다) |
| `error_4xx_ratio_5m` | 최근 5분의 `4xx` 수 ÷ 전체 요청 수(0 ~ 1). 요청이 없던 5분에는 보내지 않는다 | 없음(그래프로 본다) |
| `sse_connections` | 열려 있는 실시간 소식 연결 수 | 없음(그래프로 본다) |
| `db_connections_pending`, `db_connection_timeouts` | DB 연결을 기다리는 요청 수, 못 얻고 끝난 횟수 | 없음 |
| `send_failures`, `push_failures`, `push_expired` | 메일 · Mattermost 발송 실패, 푸시 실패, 만료된 구독(백엔드를 띄운 뒤부터) | 없음 |
| (값이 오지 않음) | 스크립트나 서버가 멈춤 | 15분 넘게 `disk_used_ratio`가 오지 않음 |

- 지금 값을 서버에서 바로 보기: `sudo -u deploy python3 /opt/it-ting/prod/monitor.py --dry-run` (보내지 않고 찍기만 한다)
- 마지막으로 보낸 결과: `journalctl -u it-ting-monitor -n 20 --no-pager`, 타이머 상태: `systemctl list-timers it-ting-monitor.timer`
- 값 하나를 모으지 못해도 나머지는 보낸다. 배포 중에는 백엔드 값이 한두 번 빠질 수 있다.
- 예약 작업의 시각은 백엔드가 지표로 내보낸다(`itting.job.last.success`). 백엔드를 띄운 뒤 한 번도 끝나지 않은 1분 작업은 띄운 뒤 흐른 시간으로 본다.
- 백업의 시각은 `backup.sh`가 성공할 때 `prod/.state/backup-last-success`에 적는다. 이 파일이 생기기 전에는 값을 보내지 않는다.
- 보낼 때는 VM의 서비스 계정 `it-ting-prod-vm`을 쓴다. 이 계정에 프로젝트의 `roles/monitoring.metricWriter`(지표 쓰기만)를 줬다.
- `4xx`는 서버 문제가 아니어도 는다. `401`은 로그인하지 않은 방문자와 만료된 세션, `404`는 없는 주소를 찌르는 봇 때문에 평소에도 많다. 비율이 올랐으면 코드별 그래프에서 어느 코드인지 보고, 어느 주소인지는 서버에서 `metrics.sh api`로 본다.
- 요금: 값 하나가 숫자 하나라 한 달 2MB쯤이다(무료 범위 150MiB). 알림 정책은 2027년 9월부터 정책의 지표 하나에 한 달 0.35달러가 붙는다고 예고돼 있다(이 정책 9개면 약 3달러). 그 전에 필요한 것만 남긴다.

다시 만들 때:

```bash
# VM의 서비스 계정이 지표를 쓸 수 있게 한다
gcloud projects add-iam-policy-binding it-ting-server --member="serviceAccount:it-ting-prod-vm@it-ting-server.iam.gserviceaccount.com" --role="roles/monitoring.metricWriter" --condition=None
# 타이머는 setup-server.sh가 설치한다(다시 실행해도 된다)
gcloud compute ssh it-ting-prod --project=it-ting-server --zone=asia-northeast3-a --command="sudo bash /opt/it-ting/setup-server.sh prod /home/deploy/.ssh/authorized_keys <도메인> <백업 버킷 이름>"
# 알림 정책과 대시보드. 지표가 한 번은 들어온 뒤에 만든다(없는 지표로는 정책을 만들 수 없다)
for f in deploy/prod/monitoring/alert-*.json; do gcloud alpha monitoring policies create --project=it-ting-server --policy-from-file="$f" --notification-channels=<알림 채널 이름>; done
gcloud monitoring dashboards create --project=it-ting-server --config-from-file=deploy/prod/monitoring/dashboard.json
```

대시보드의 그래프를 바꿨을 때(`dashboard.json`을 고친 뒤). 저장소 파일은 운영 배포로 GCP에 올라가지 않으므로 손으로 갱신한다. 새 지표의 그래프는 그 지표를 보내는 `monitor.py`가 운영 서버에 배포된 뒤부터 값이 보인다.

```bash
# 지금 대시보드의 이름(projects/…/dashboards/…)과 etag를 읽는다. etag는 그 사이 다른 사람이 고치지 않았는지 보는 값이다
id="$(gcloud monitoring dashboards list --project=it-ting-server --filter='displayName="디굴디굴 운영 서버"' --format='value(name)')"
etag="$(gcloud monitoring dashboards describe "$id" --format='value(etag)')"
# 저장소의 설정에 etag를 넣어 덮어쓴다. GCP 콘솔에서 손으로 고친 것은 사라진다
python3 -c "import json,sys; d=json.load(open(sys.argv[1],encoding='utf-8')); d['etag']=sys.argv[2]; print(json.dumps(d))" deploy/prod/monitoring/dashboard.json "$etag" > dashboard.tmp.json
gcloud monitoring dashboards update "$id" --config-from-file=dashboard.tmp.json
rm dashboard.tmp.json
```

#### 알림이 왔을 때

1. 브라우저로 `https://<PROD_HOST>/`를 열어 본다. 열리면 잠깐의 끊김이다. 배포 시각과 겹치는지 본다(배포 중 프론트엔드가 다시 뜰 때 몇 초 끊긴다).
2. 열리지 않으면 서버에 들어가 `docker compose -f /opt/it-ting/prod/compose.yaml ps`로 꺼졌거나 `unhealthy`인 컨테이너를 찾는다.
3. 헬스체크만 실패하면 백엔드 로그를, 첫 화면만 실패하면 프론트엔드와 프록시 로그를 본다. `metrics.sh access 30m`의 `5xx` 목록이 어느 주소에서 났는지 알려 준다.
4. 서버에 들어가지지 않으면 GCP 콘솔에서 VM `it-ting-prod`의 상태를 본다. 메모리가 가득 차 멈췄으면 다시 시작한다.
5. 방금 배포한 뒤 깨졌으면 [되돌리기](#되돌리기)를 한다.

서버 자원 알림:

| 알림 | 먼저 볼 것 |
|---|---|
| 디스크 80% | `df -h /`, `docker system df`. 안 쓰는 이미지는 `docker image prune -a`로 지운다. 사진을 서버 볼륨에 두고 있으면(`IMAGE_BUCKET`이 빔) 버킷으로 옮기는 것을 본다 |
| Redis 80% | `docker compose -f /opt/it-ting/prod/compose.yaml exec redis redis-cli info memory`, `dbsize`. 로그인 세션이 대부분이다. 상한(`deploy/prod/compose.yaml`의 `--maxmemory`)을 올릴지 본다 |
| 컨테이너 메모리 90% · 다시 뜸 | `docker stats --no-stream`, 백엔드 로그의 `OutOfMemoryError`. 반복되면 VM 크기를 올린다([비용](#비용)) |
| 컨테이너가 꺼져 있음 | `docker compose -f /opt/it-ting/prod/compose.yaml ps`, 그 컨테이너의 로그 |
| DB 백업 26시간 | `systemctl list-timers it-ting-backup.timer`, `journalctl -u it-ting-backup -n 50 --no-pager`. 손으로 한 번 돌린다: `sudo systemctl start it-ting-backup` |
| 1분 예약 작업 10분 | 백엔드 로그에서 `MeetupApplicationDeadlineJob`, `MeetupReminderJob`의 오류를 찾는다. DB 잠금으로 오래 걸리는지 본다 |
| 5xx 10건 | `sudo -u deploy bash /opt/it-ting/metrics.sh access 30m`의 `5xx` 목록, 백엔드 로그 |
| 서버 상태가 오지 않음 | `journalctl -u it-ting-monitor -n 20 --no-pager`. 서버에 들어가지지 않으면 VM 상태를 본다 |

### DB 백업과 복구

백업은 서버의 systemd 타이머 `it-ting-backup.timer`가 매일 04:00(한국 시간)에 `deploy/prod/backup.sh`를 돌려서 한다.

- `mysqldump --single-transaction`으로 서비스를 멈추지 않고 뜬다. gzip으로 묶어 `gs://<BACKUP_BUCKET>/mysql/itting-<UTC 시각>.sql.gz`로 올린다.
- 올릴 때는 VM에 붙인 서비스 계정 `it-ting-prod-vm`의 권한을 쓴다. 이 계정은 버킷에 파일을 새로 만들 수만 있고 읽거나 지우지 못한다. 서버가 뚫려도 이미 올라간 백업은 남는다.
- 30일이 지난 파일은 버킷의 수명 규칙이 지운다.
- 실패하면 서버 `.env`의 `BACKUP_ALERT_WEBHOOK_URL`(Discord 웹후크)로 알린다. 비워 두면 로그에만 남는다.
- 백업에 들어가는 것은 DB뿐이다. 올린 사진은 사진 버킷에 있어 VM을 잃어도 남는다(버킷을 쓰지 않을 때는 VM 디스크의 스냅샷 일정이 지킨다. 매일, 7일 보관). 로그인 세션(Redis)은 백업하지 않는다. 잃으면 모두 다시 로그인한다.
- 백업 파일에는 사용자의 개인 정보가 들어 있다. 버킷은 공개하지 않고, 내려받은 파일은 쓰고 나서 지운다.

손으로 한 번 돌리기(서버에서): `sudo systemctl start it-ting-backup` 후 `journalctl -u it-ting-backup -n 20 --no-pager`. 마지막 줄에 `백업 완료: gs://…`가 보여야 한다.

복구하기:

1. 내 PC에서 되돌아갈 파일을 고르고 내려받아 서버로 올린다. 서버의 계정은 버킷을 읽지 못하므로 내 계정으로 받는다.

   ```bash
   gcloud storage ls -l gs://<BACKUP_BUCKET>/mysql/
   gcloud storage cp gs://<BACKUP_BUCKET>/mysql/itting-<시각>.sql.gz .
   gcloud compute scp itting-<시각>.sql.gz it-ting-prod:. --project=it-ting-server --zone=asia-northeast3-a
   ```

2. 서버에서 복구 스크립트를 돌린다. `RESTORE_CONFIRM`에는 DB 이름(`.env`의 `MYSQL_DATABASE`, 기본 `itting`)을 적는다. 실수로 돌리지 않게 하는 확인이다.

   ```bash
   sudo RESTORE_CONFIRM=itting bash /opt/it-ting/prod/restore.sh itting-<시각>.sql.gz
   ```

3. 스크립트가 하는 일: 백업 파일 확인 → 백엔드 멈춤 → 지금 DB를 `before-restore-<시각>.sql.gz`로 떠 둠 → DB를 비우고 백업을 넣음 → Redis를 비움 → 백엔드 켬. 백업보다 뒤에 생긴 마이그레이션은 백엔드가 뜰 때 다시 적용된다.
4. 잘못 되돌렸으면 `before-restore-<시각>.sql.gz`로 같은 명령을 한 번 더 돌린다.
5. 끝나면 내 PC와 서버에 남은 `.sql.gz` 파일을 지운다.

복구하는 동안(수십 초 ~ 몇 분) API는 `502`로 답한다. 백업 시각 뒤에 쓴 글, 가입한 계정은 사라진다. 그 뒤에 올린 사진 파일은 디스크에 남지만 가리키는 글이 없다.

복구하면 모든 사용자가 로그아웃된다. 비밀번호 재설정 링크와 가입 중이던 인증도 처음부터 다시 해야 한다. 스크립트가 Redis를 통째로 비우기 때문이다. DB를 되돌리면 계정 id 번호도 되돌아가 새로 가입한 사람이 옛 id를 다시 받는데, Redis의 세션과 링크는 계정 id만 기억한다. 남겨 두면 백업 뒤에 가입했던 사람의 쿠키가 다른 사람의 계정에 붙는다.

- MUST NOT: 복구가 도중에 멈췄을 때 백엔드를 손으로 켜지 않는다. 스크립트가 알려 주는 대로 원인을 고치고 같은 명령을 다시 돌린다. DB를 건드리기 전에 멈춘 경우는 스크립트가 백엔드를 스스로 다시 켠다.
- MUST NOT: 스크립트 없이 손으로 DB만 되돌리지 않는다. 같은 까닭이다.

VM 자체를 잃었을 때: 디스크 스냅샷으로 새 디스크를 만들어 VM을 다시 세우는 것이 가장 빠르다(GCP 콘솔 → Compute Engine → 스냅샷 → 그 스냅샷으로 인스턴스 만들기, 고정 IP `it-ting-prod-ip`와 서비스 계정 `it-ting-prod-vm`, 태그 `it-ting-web`을 붙인다). 스냅샷이 없으면 아래 "처음 한 번"을 다시 하고 위 순서로 DB를 복구한다. 이때 사진은 되살리지 못한다.

### 올린 사진

사진은 Cloud Storage 버킷에 둔다. 서버를 다시 만들거나 디스크가 차도 사진을 잃지 않게 하려는 것이다.

- 버킷은 공개하지 않는다. 사진 주소는 `https://<PROD_HOST>/images/<연>/<월>/<UUID>.<확장자>` 그대로이고, 백엔드가 버킷에서 읽어 준다. 브라우저는 한 번 받은 사진을 1년 동안 다시 받지 않는다.
- 서버 `.env`의 `IMAGE_BUCKET`에 버킷 이름이 있으면 버킷을, 비어 있으면 서버의 볼륨(`images-data`)을 쓴다. 비워 둔 채로도 서버는 뜬다.
- 인증은 VM에 붙인 서비스 계정 `it-ting-prod-vm`을 쓴다. 키 파일이나 `.env`의 비밀값이 없다.
- 이 계정은 사진 버킷에서 파일을 만들고 읽고 지울 수 있다(`roles/storage.objectAdmin`, 이 버킷에만). 백업 버킷의 권한(만들기만)은 그대로다.
- 지운 글의 사진은 정리 작업(`CommunityCleanupJob`)이 버킷에서 지운다. 버킷의 "소프트 삭제"(기본 7일) 동안은 GCP 콘솔에서 되살릴 수 있다.

버킷 만들기(처음 한 번, 사람이 한다):

```bash
# 사진 버킷(서울). 공개를 막는다. 이름은 전 세계에서 하나뿐이어야 한다
gcloud storage buckets create gs://<사진 버킷 이름> --project=it-ting-server --location=asia-northeast3 --uniform-bucket-level-access --public-access-prevention
# VM의 서비스 계정이 이 버킷의 파일을 만들고 읽고 지울 수 있게 한다
gcloud storage buckets add-iam-policy-binding gs://<사진 버킷 이름> --member="serviceAccount:it-ting-prod-vm@it-ting-server.iam.gserviceaccount.com" --role="roles/storage.objectAdmin"
```

서버에 버킷 이름 넣기(버킷 이름은 비밀값이 아니다):

```bash
echo 'IMAGE_BUCKET=<사진 버킷 이름>' | ssh -i ~/.ssh/it-ting-prod-deploy deploy@<도메인> "bash /opt/it-ting/set-env.sh"
ssh -i ~/.ssh/it-ting-prod-deploy deploy@<도메인> "sudo -u deploy bash /opt/it-ting/deploy.sh"
```

확인: 사진을 한 장 올리고 그 주소가 열리는지 본다. 버킷에 파일이 생겼는지는 `gcloud storage ls -r gs://<사진 버킷 이름>/`으로 본다. 권한이 없으면 사진 올리기가 `500`이고 백엔드 로그에 `403`(`storage.objects.create`)이 남는다.

볼륨에 이미 사진이 있을 때(버킷 없이 운영하다가 옮길 때): `IMAGE_BUCKET`을 넣기 전에 서버에서 볼륨의 파일을 버킷으로 복사한다. 폴더 구조(`<연>/<월>/<파일>`)를 그대로 올리면 사진 주소가 바뀌지 않는다.

```bash
# 볼륨 이름을 찾는다(…_images-data)
docker volume ls | grep images-data
sudo gcloud storage rsync --recursive "$(docker volume inspect -f '{{.Mountpoint}}' <볼륨 이름>)" gs://<사진 버킷 이름>
```

버킷을 쓰다가 `IMAGE_BUCKET`을 비우면 버킷에 있는 사진은 열리지 않는다. 되돌릴 때는 반대로 버킷의 파일을 볼륨으로 복사한다.

### 메일 서비스

인증 코드 메일(가입)과 비밀번호 재설정 메일을 Gmail SMTP로 보낸다. 백엔드는 SMTP만 쓰므로 메일 서비스를 바꿔도 코드는 그대로다.

| | 값 |
|---|---|
| 메일 서버 | `smtp.gmail.com`, 포트 `587`. STARTTLS로 암호화하고 계정으로 로그인한다. 암호화가 안 되면 보내지 않고 실패한다(`application-prod.yml`) |
| 계정 | 서비스 전용 Gmail 계정. 로그인은 그 계정의 앱 비밀번호로 한다 |
| 보내는 사람 | 받은 편지함에 `디굴디굴 <그 Gmail 주소>`로 보인다. 이름은 `application.yml`의 `itting.mail.from-name`이다 |
| 한도 | 하루 500통(24시간 기준, 개인 Gmail 계정). 가입 1명에 1통, 비밀번호 재설정 요청 1번에 1통이다. Google로 가입하면 메일을 보내지 않는다 |
| 기다리는 시간 | 연결 5초, 응답 10초. 넘기면 보내지 못한 것으로 본다(`application.yml`) |

- 한도를 넘으면 Gmail이 그 계정의 발송을 최대 24시간 막는다. 그동안 인증 코드는 `503 VERIFICATION_SEND_FAILED`가 나고(화면에 "잠시 뒤 다시 시도"), 재설정 메일은 가지 않는다. Google 가입과 로그인은 그대로 된다.
- 보내는 주소는 Gmail 계정의 주소다. `ITTING_MAIL_FROM`에 다른 주소를 적어도 Gmail이 계정 주소로 바꿔 보낸다. `no-reply@diguldigul.site`로 보내려면 아래 "메일 서비스를 바꿀 때"를 따른다.
- 헬스체크(`/actuator/health`)는 메일 서버를 보지 않는다. 컨테이너 헬스체크가 10초마다 부르는데, 볼 때마다 Gmail에 로그인하게 되고 Gmail이 잠깐 멈추면 배포가 실패하기 때문이다. 그래서 메일 값이 틀려도 배포는 성공한다. 값을 넣거나 바꾼 뒤에는 아래 "보내 보기"로 확인한다.

지킬 것:

- MUST: 개인 계정이 아니라 서비스 전용 Gmail 계정을 새로 만들어 쓴다. 서버에 그 계정으로 메일을 보낼 수 있는 값이 놓이고, 한도를 넘으면 계정의 발송이 막힌다.
- MUST NOT: 앱 비밀번호를 저장소, 채팅, 문서에 적지 않는다. 서버의 `.env`에만 둔다. 새어 나갔으면 Google 계정의 앱 비밀번호 화면에서 지우고 새로 만든다.
- MUST: 그 계정에 들어갈 수 있는 사람을 줄인다. Gmail은 보낸 메일을 보낸편지함에 남기므로 가입하려는 사람의 이메일 주소와 재설정 링크가 쌓인다. 계정에는 2단계 인증을 켠다(앱 비밀번호를 만들려면 어차피 켜야 한다).

#### 계정 만들기와 값 넣기

1. 서비스용 Google 계정을 새로 만든다.
2. 그 계정에서 2단계 인증을 켠다: Google 계정 → 보안 → 2단계 인증.
3. 앱 비밀번호를 만든다: https://myaccount.google.com/apppasswords 에서 이름(예: `it-ting-prod`)을 적고 만든다. 16자가 한 번만 보인다. 공백은 빼고 쓴다.
4. 값을 서버의 `.env`에 넣는다. 내 PC의 파일(저장소 밖)에 세 줄을 적어 두고 보낸다. `SPRING_MAIL_HOST`와 `SPRING_MAIL_PORT`는 `setup-server.sh`가 이미 `smtp.gmail.com`, `587`로 채웠다.

   ```bash
   grep -E '^(SPRING_MAIL_(USERNAME|PASSWORD)|ITTING_MAIL_FROM)=' <운영 값을 적어 둔 파일> | ssh -i ~/.ssh/it-ting-prod-deploy deploy@<도메인> "bash /opt/it-ting/set-env.sh"
   ```

   | 이름 | 값 |
   |---|---|
   | `SPRING_MAIL_USERNAME` | 그 Gmail 주소 전체 |
   | `SPRING_MAIL_PASSWORD` | 앱 비밀번호 16자(공백 없이). 계정의 로그인 비밀번호가 아니다 |
   | `ITTING_MAIL_FROM` | `SPRING_MAIL_USERNAME`과 같은 주소 |

5. 이미 배포된 서버라면 반영한다: `ssh -i ~/.ssh/it-ting-prod-deploy deploy@<도메인> "bash /opt/it-ting/deploy.sh"`. 첫 배포 전이면 첫 배포 때 반영된다.

#### 보내 보기

값을 넣거나 바꾼 뒤, 그리고 배포한 뒤에 한 번 한다.

1. 화면에서 가입을 시작해 내 이메일로 인증 코드를 요청한다(`https://<PROD_HOST>/signup`). 명령으로 할 때는 아래처럼 부른다. 가입하지 않은 이메일이어야 한다.

   ```bash
   curl -s -X POST "https://<PROD_HOST>/api/v1/email-verifications" -H "Content-Type: application/json" -d '{"email":"<내 이메일>"}'
   ```

2. `201`이 오고 메일이 받은 편지함에 온다. 스팸함에 있으면 "스팸 아님"으로 옮긴다.
3. `503 VERIFICATION_SEND_FAILED`면 서버에서 백엔드 로그를 본다.

   ```bash
   docker compose -f /opt/it-ting/prod/compose.yaml logs --tail 500 backend | grep "메일을 보내지"
   ```

로그 한 줄은 `메일을 보내지 못했습니다: <예외> (원인 <원인>, SMTP 응답 코드 <숫자>)` 모양이다. 받는 사람 주소와 메일 서버가 준 문장은 남기지 않는다.

| 로그 | 뜻 | 할 일 |
|---|---|---|
| `MailAuthenticationException`, 응답 코드 `535` | 로그인 실패 | `SPRING_MAIL_USERNAME`이 Gmail 주소 전체인지, `SPRING_MAIL_PASSWORD`가 앱 비밀번호인지 본다. 계정의 비밀번호를 바꾸거나 2단계 인증을 끄면 앱 비밀번호가 사라진다. 새로 만들어 넣는다 |
| 응답 코드 `550` (또는 `4xx`) | Gmail이 거절함. 하루 한도를 넘었을 때가 대부분이다 | 24시간 안에 풀린다. 자주 넘으면 메일 서비스를 바꾼다 |
| 원인 `ConnectException`, `UnknownHostException` | 메일 서버에 닿지 못함 | `SPRING_MAIL_HOST` · `SPRING_MAIL_PORT`를 본다. GCP는 밖으로 나가는 25번 포트를 막는다. 587을 쓴다 |
| 원인 `SocketTimeoutException` | 메일 서버가 제때 답하지 않음 | 잠시 뒤 다시 해 본다. 계속되면 Google Workspace 상태 페이지를 본다 |
| 원인 `MessagingException`, 응답 코드 `없음` | 메일 서버가 STARTTLS를 받지 않음 | 포트가 587인지 본다. 465(처음부터 SSL)는 지금 설정으로 붙지 않는다 |
| 원인 `SSLHandshakeException` | 인증서를 믿을 수 없음 | `SPRING_MAIL_HOST`가 맞는 주소인지 본다 |

#### 메일 서비스를 바꿀 때

하루 500통이 모자라거나 `no-reply@diguldigul.site`처럼 우리 도메인의 주소로 보내고 싶을 때 바꾼다. 후보와 요금은 [KAN-87 작업 기록](../work/KAN-87.md)의 "메일 서비스 후보"에 있다(Resend, Amazon SES, Brevo).

1. 새 서비스에 가입하고 발신 도메인(`diguldigul.site`)을 등록한다.
2. 서비스가 알려 주는 DNS 기록(SPF, DKIM)을 도메인을 산 곳(가비아)의 DNS에 넣는다. DMARC 기록이 없으면 `_dmarc` 이름의 TXT 기록 `v=DMARC1; p=none`으로 시작한다. 이 기록이 없으면 Gmail과 네이버가 스팸으로 보내거나 받지 않는다.
3. 서버 `.env`의 `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`(587), `SPRING_MAIL_USERNAME`, `SPRING_MAIL_PASSWORD`, `ITTING_MAIL_FROM`을 새 값으로 바꾸고 `deploy.sh`로 반영한다. `SPRING_MAIL_HOST`와 `SPRING_MAIL_PORT`는 `set-env.sh`로도 바꿀 수 있다.
4. "보내 보기"로 확인한다.

코드와 이미지는 바꾸지 않는다. 포트 587과 STARTTLS, 계정 로그인을 받는 서비스면 된다.

### 프론트엔드 빌드 값을 바꿀 때

`deploy/prod/frontend.build.env`를 고쳐 PR로 올린다. 값은 이미지를 만들 때 박힌다. 서버에서 바꿀 수 없고 다시 배포해야 한다. 이름의 뜻은 `frontend/.env.example`에 있다.

## 처음 한 번: 운영 서버 만들기

계정, 결제, 비밀값이 걸린 일이라 사람이 한다. 명령은 Git Bash 기준이고 한 줄씩 실행한다. `<…>`는 자기 값으로 바꾼다. GCP 프로젝트 `it-ting-server`와 방화벽 규칙 `it-ting-allow-web`은 테스트 서버를 만들 때 이미 만들었다.

### 1. 서비스 계정, 백업 버킷, VM

버킷 이름은 전 세계에서 하나뿐이어야 한다. `it-ting-prod-backup`이 이미 쓰이고 있으면 뒤에 숫자를 붙인다.

```bash
# VM이 쓸 서비스 계정. 권한은 아래에서 백업 버킷 하나에만 준다
gcloud iam service-accounts create it-ting-prod-vm --project=it-ting-server --display-name="it-ting prod VM"

# 백업 버킷(서울). 공개를 막고, 30일 지난 파일을 지우는 수명 규칙을 건다. 저장소 폴더에서 실행한다
gcloud storage buckets create gs://<버킷 이름> --project=it-ting-server --location=asia-northeast3 --uniform-bucket-level-access --public-access-prevention --lifecycle-file=deploy/prod/backup-lifecycle.json
# 서비스 계정은 이 버킷에 파일을 새로 만들 수만 있다(읽기 · 지우기 불가)
gcloud storage buckets add-iam-policy-binding gs://<버킷 이름> --member="serviceAccount:it-ting-prod-vm@it-ting-server.iam.gserviceaccount.com" --role="roles/storage.objectCreator"

# 고정 IP. 두 번째 명령이 주소를 보여 준다. DNS에 적을 값이다
gcloud compute addresses create it-ting-prod-ip --project=it-ting-server --region=asia-northeast3
gcloud compute addresses describe it-ting-prod-ip --project=it-ting-server --region=asia-northeast3 --format="value(address)"

# VM. 만들기 전에 GCP 가격 계산기로 한 달 금액을 확인한다
gcloud compute instances create it-ting-prod --project=it-ting-server --zone=asia-northeast3-a --machine-type=e2-medium --image-family=debian-12 --image-project=debian-cloud --boot-disk-size=50GB --boot-disk-type=pd-balanced --address=it-ting-prod-ip --tags=it-ting-web --service-account=it-ting-prod-vm@it-ting-server.iam.gserviceaccount.com --scopes=cloud-platform

# 디스크 스냅샷 일정: 매일 03:00(한국 시간, 18:00 UTC), 7일 보관. 올린 사진을 지킨다
gcloud compute resource-policies create snapshot-schedule it-ting-prod-daily --project=it-ting-server --region=asia-northeast3 --daily-schedule --start-time=18:00 --max-retention-days=7 --on-source-disk-delete=keep-auto-snapshots --storage-location=asia-northeast3
gcloud compute disks add-resource-policies it-ting-prod --project=it-ting-server --zone=asia-northeast3-a --resource-policies=it-ting-prod-daily
```

- `--scopes=cloud-platform`은 "이 VM은 서비스 계정이 가진 권한만큼 쓴다"는 뜻이다. 서비스 계정의 권한이 버킷 하나의 파일 만들기뿐이라 VM이 할 수 있는 일도 그것뿐이다.
- 예산 알림(`gcloud billing budgets`)은 테스트 서버를 만들 때 한 달 7만 원으로 걸었다. VM이 둘이 되므로 금액을 올린다: GCP 콘솔 → 결제 → 예산 및 알림.

### 2. DNS

도메인을 산 곳(가비아)의 DNS 설정에서 A 레코드 둘을 운영 고정 IP로 건다.

| 이름 | 종류 | 값 |
|---|---|---|
| `@` | A | 운영 고정 IP |
| `www` | A | 운영 고정 IP |

확인: `nslookup <도메인>`과 `nslookup www.<도메인>`이 운영 고정 IP를 답한다. 인증서는 DNS가 이 서버를 가리킨 뒤에야 발급된다.

### 3. 서버 준비

내 PC에서 운영용 배포 SSH 키를 새로 만든다. 테스트 서버의 키(`it-ting-deploy`)를 다시 쓰지 않는다. 암호는 비워 둔다.

```bash
ssh-keygen -t ed25519 -C deploy-prod -f "$HOME/.ssh/it-ting-prod-deploy" -N ""
```

저장소 폴더에서 `deploy/` 폴더와 공개 키(`.pub`)를 서버에 올리고 준비 스크립트를 실행한다. 개인 키는 올리지 않는다.

```bash
gcloud compute scp --recurse deploy "$HOME/.ssh/it-ting-prod-deploy.pub" it-ting-prod:. --project=it-ting-server --zone=asia-northeast3-a --strict-host-key-checking=no --quiet
gcloud compute ssh it-ting-prod --project=it-ting-server --zone=asia-northeast3-a --strict-host-key-checking=no --quiet --command="sudo bash deploy/setup-server.sh prod it-ting-prod-deploy.pub <도메인> <버킷 이름>"
```

`deploy/setup-server.sh prod`가 하는 일:

1. Docker를 깐다(없을 때만).
2. 배포 전용 사용자 `deploy`를 만들어 `docker` 그룹에 넣고 위 공개 키를 등록한다.
3. `/opt/it-ting`에 배포 설정을 복사한다.
4. `/opt/it-ting/prod/.env`를 만든다(없을 때만). 주소와 백업 버킷 이름을 채우고, DB 비밀번호 둘을 서버에서 무작위로 만든다. 만든 값은 화면에 찍지 않는다.
5. DB 백업 타이머(`it-ting-backup.timer`)를 설치하고 켠다. 첫 배포 전에는 DB가 없어 백업이 "건너뜁니다"로 끝난다.
6. 서버 상태 감시 타이머(`it-ting-monitor.timer`)를 설치하고 켠다. 5분마다 [서버 상태를 GCP로 보낸다](#서버-자원과-예약-작업-감시).

다시 실행해도 된다. 이미 있는 `.env`는 건드리지 않는다.

### 4. 서버의 `.env`에 남은 값 넣기

스크립트가 끝에 "아직 빈 값"을 보여 준다. 값은 비밀값이라 채팅이나 문서에 붙여 넣지 않는다. 넣는 방법은 테스트 서버와 같다([테스트 서버 문서의 4](test-server.md#4-서버의-env에-남은-값-넣기)). 내 PC의 파일에 같은 이름으로 적어 둔 값을 보내거나, 서버에 들어가 `sudo -u deploy nano /opt/it-ting/prod/.env`로 직접 고친다.

```bash
grep -E '^(SPRING_MAIL_(USERNAME|PASSWORD)|ITTING_MAIL_FROM)=' <운영 값을 적어 둔 파일> | ssh -i ~/.ssh/it-ting-prod-deploy deploy@<도메인> "bash /opt/it-ting/set-env.sh"
```

| 이름 | 넣을 값 |
|---|---|
| `PROD_HOST`, `BACKUP_BUCKET` | 스크립트가 채웠다 |
| `MYSQL_ROOT_PASSWORD`, `MYSQL_PASSWORD` | 스크립트가 무작위로 만들었다 |
| `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT` | 스크립트가 `smtp.gmail.com`, `587`로 채웠다 |
| `SPRING_MAIL_USERNAME`, `SPRING_MAIL_PASSWORD`, `ITTING_MAIL_FROM` | **필수.** 서비스용 Gmail 주소, 그 계정의 앱 비밀번호, 보내는 주소(같은 Gmail 주소). 비면 배포가 "`.env`에 …가 필요합니다"로 멈춘다. 계정을 만드는 순서는 [메일 서비스](#계정-만들기와-값-넣기) |
| `ITTING_PUSH_*` | 선택. 운영용으로 새로 만든다: `backend/`에서 `./gradlew -q vapidKeys`. 비우면 푸시만 보내지 않는다 |
| `ITTING_GOOGLE_*` | 선택. Google Cloud 콘솔의 "승인된 리디렉션 URI"에 `https://<PROD_HOST>/api/v1/oauth/google/callback`을 더한다. 동의 화면의 게시 상태가 "테스트"면 등록한 계정만 로그인된다. 열 때 "프로덕션"으로 바꾼다 |
| `IMAGE_BUCKET` | 선택. 올린 사진을 둘 버킷 이름(`gs://` 없이). 비우면 서버의 볼륨에 둔다. 버킷과 권한은 [올린 사진](#올린-사진)의 순서로 만든다 |
| `BACKUP_ALERT_WEBHOOK_URL` | 선택. 백업 실패를 받을 Discord 웹후크. 배포 채널의 웹후크를 넣어도 된다 |

메일의 암호화 · 로그인 설정은 `application-prod.yml`에 있다(포트 587, STARTTLS 필수). 값만 넣으면 된다.

### 5. GitHub 시크릿과 변수

내 PC의 저장소 폴더에서 실행한다. 값은 화면에 남지 않는다.

```bash
gh variable set PROD_HOST --body "<도메인>"
gh secret set PROD_SSH_USER --body "deploy"
gh secret set PROD_SSH_KEY < ~/.ssh/it-ting-prod-deploy
ssh-keyscan -t ed25519 <도메인> | gh secret set PROD_SSH_KNOWN_HOSTS
```

| 이름 | 종류 | 값 |
|---|---|---|
| `PROD_HOST` | 변수 | 운영 서버 주소(`https://` 없이). 배포 뒤 확인과 SSH 접속에 쓴다 |
| `PROD_SSH_USER` | 시크릿 | `deploy` |
| `PROD_SSH_KEY` | 시크릿 | 운영용 배포 개인 키(`~/.ssh/it-ting-prod-deploy`의 내용) |
| `PROD_SSH_KNOWN_HOSTS` | 시크릿 | 서버의 호스트 키. 다른 서버로 잘못 붙지 않게 한다 |
| `DISCORD_WEBHOOK_DEPLOY_URL` | 시크릿 | 이미 있다(테스트 서버와 같은 배포 채널) |

PowerShell에서는 `<`를 쓸 수 없다. `Get-Content -Raw ~/.ssh/it-ting-prod-deploy | gh secret set PROD_SSH_KEY`로 넣는다.

### 6. 첫 배포

1. 서버의 `.env`에 필수 값(메일 계정 셋)이 들어 있는지 본다. 없으면 배포가 멈춘다.
2. `test` → `main` PR을 만들어 병합한다. `deploy-prod`가 돈다. `main`에는 지금 `README.md`만 있어 첫 PR에 지금까지의 모든 변경이 들어간다.
3. 끝나면 확인한다.
   - `https://<PROD_HOST>/`가 열리고 가입 · 로그인이 된다. 인증 메일이 실제로 온다. 메일 값이 틀려도 배포는 성공하므로 꼭 한 번 보내 본다([보내 보기](#보내-보기)).
   - `https://www.<PROD_HOST>/`가 `https://<PROD_HOST>/`로 넘어간다.
   - `https://<PROD_HOST>/swagger-ui.html`이 열리지 않는다.
   - 서버에서 `sudo systemctl start it-ting-backup`을 한 번 돌려 버킷에 파일이 생기는지 본다: `gcloud storage ls gs://<버킷 이름>/mysql/`

## 비용

- VM `e2-medium`과 디스크 50GB, 고정 IP로 한 달 약 6만 원 안팎이다(테스트 서버와 같은 크기의 어림값). 만들기 전에 GCP 가격 계산기로 다시 확인한다. 테스트 서버와 합치면 약 12만 원이다.
- 사진 버킷은 저장한 만큼 낸다(서울 Standard, 1GB에 한 달 30원 안팎). 서버가 같은 지역에서 읽어 전송 요금은 없다. 사진은 한 장에 5MB까지다.
- 백업 버킷과 디스크 스냅샷은 저장한 만큼 낸다. 초기에는 DB가 수 MB이고 스냅샷은 바뀐 부분만 저장해 금액이 작다.
- 지금 쓴 금액은 GCP 콘솔 → 결제 → 보고서에서 프로젝트 `it-ting-server`로 걸러 본다.
- 메모리가 모자라면(`docker stats`, 백엔드가 메모리 부족으로 다시 뜸) VM을 멈추고 크기를 올린다. 멈춘 동안 서비스가 내려간다.

  ```bash
  gcloud compute instances stop it-ting-prod --project=it-ting-server --zone=asia-northeast3-a
  gcloud compute instances set-machine-type it-ting-prod --project=it-ting-server --zone=asia-northeast3-a --machine-type=e2-standard-2
  gcloud compute instances start it-ting-prod --project=it-ting-server --zone=asia-northeast3-a
  ```

  크기를 올리면 `deploy/prod/compose.yaml`의 `mem_limit`도 함께 올린다.
