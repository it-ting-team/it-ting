# KAN-81 [INFRA] 운영 서버 배포 (GCP): 서버 구성과 main 배포 워크플로

- Jira: [KAN-81](https://it-ting.atlassian.net/browse/KAN-81)
- 브랜치: `chore/infra/KAN-81-prod-server`

## 계획

### 목표

서비스를 실제로 여는 운영 서버를 만든다. `test` → `main` PR을 병합하면 운영 서버(`https://diguldigul.site`)에 자동으로 배포된다. 테스트 서버(KAN-63)의 구성을 그대로 따르고, 운영에만 필요한 것(DB 백업, 로그 크기 제한, 실제 메일 값 자리)을 더한다.

이 PR이 끝나면 저장소 쪽 준비가 끝난다. 실제 서버는 사용자가 VM · DNS · 시크릿을 만든 뒤 첫 `test` → `main` PR을 병합할 때 뜬다.

범위 밖(배포 준비 목록의 다른 항목):
- 실제 메일 발송(SMTP) 고르기와 연결(③). 운영 프로필은 메일 값이 없으면 서버가 뜨지 않는다. 이 작업은 값의 자리(`deploy/prod/.env.example`의 `SPRING_MAIL_*`)만 만든다. **첫 운영 배포는 ③ 뒤에 한다**
- 올린 사진의 외부 저장소(④). 그때까지 사진은 테스트 서버처럼 VM의 볼륨에 둔다
- 관리자 기능(⑤), 알려진 결함(⑥), 필수 검사 `ci`(⑦), 약관 화면 · 문의 창구(⑧)
- 테스트 서버의 구성. 스크립트를 함께 쓰게 고치지만 테스트 서버의 동작은 바꾸지 않는다

### 정한 것

| # | 질문 | 정한 답 | 정한 사람 |
|---|---|---|---|
| 1 | 클라우드 · 프로젝트 | GCP 프로젝트 `it-ting-server`(서울). 운영 서버도 여기에 둔다 | KAN-63 정한 것 1, L |
| 2 | 운영 서버의 자리 | **운영용 VM을 따로 만든다.** 테스트 서버 VM(`e2-medium`, 컨테이너 상한 합 약 3.4GB)에는 자리가 없고, 테스트 배포가 운영을 건드리지 않게 한다. KAN-63 정한 것 10("같은 VM에 함께")을 바꾼다 | 사용자 (2026-12-03) |
| 3 | DB · Redis | VM 안의 컨테이너(MySQL 8.4, Redis 7.4). MySQL은 매일 `mysqldump`로 백업해 GCS 버킷에 둔다 | 사용자 (2026-12-03) |
| 4 | 주소 | `diguldigul.site`. `www.diguldigul.site`는 루트로 넘긴다. 화면과 API가 같은 주소다 | 사용자 (2026-12-03), KAN-63 정한 것 6 · 17 |
| 5 | 배포 흐름 | `test` → `main` PR 병합. `main`에는 `test`와 `hotfix/*`만 들어간다 | `docs/branch-strategy.md` |
| 6 | 스프링 프로필 | `prod`. Swagger와 헬스체크 상세가 닫혀 있다 | `application-prod.yml`, AGENTS.md P0 |
| 7 | HTTPS | Caddy가 받는다(Let's Encrypt 자동 발급). 세션 쿠키가 `Secure`다 | KAN-63 정한 것 5 · 11 |
| 8 | 이미지 저장소 | GHCR 공개 이미지 둘(`it-ting-backend`, `it-ting-frontend`). 서버는 로그인 없이 받는다 | KAN-63 정한 것 13 |
| 9 | 비밀값 | 서버의 `.env`와 GitHub 시크릿에 사용자가 넣는다. 저장소에는 이름만 적는다 | AGENTS.md |
| 10 | GCP 자원을 만드는 사람 | Claude가 `gcloud` 명령을 문서에 단계별로 준비하고 사용자가 실행한다 | KAN-63 정한 것 21 |
| 11 | 배포 전 확인 | 백엔드 `./gradlew build`(테스트 전체), 프론트엔드 타입 검사 · 단위 테스트를 통과해야 이미지를 만든다 | KAN-63 D |

### 이번에 정할 것 (확인 부탁)

아래 표 전체를 제안대로 하기로 사용자가 승인했다(2026-12-03). VM 크기(A)는 `e2-medium`, 사진 백업(I)은 디스크 스냅샷 일정, 백업 보관(G)은 30일을 사용자가 따로 골랐다. 끝나면 커밋하고 PR을 올린다.

| # | 무엇 | 제안 | 까닭 |
|---|---|---|---|
| A | VM | `it-ting-prod`, `e2-medium`(4GB), 디스크 50GB `pd-balanced`, 고정 IP `it-ting-prod-ip`, 태그 `it-ting-web`(이미 있는 방화벽 규칙을 그대로 쓴다) | 테스트 서버와 같은 크기로 시작한다. 한 달 약 6만 원이 더 든다(`test-server.md`의 어림값. 만들기 전에 가격 계산기로 확인). 멈췄다 켜면 크기를 바꿀 수 있다 |
| B | 프록시 | 운영 VM에도 `deploy/edge`의 Caddy를 띄운다. 설정 파일만 서버별로 나눈다(`Caddyfile`은 테스트, `Caddyfile.prod`는 운영). 운영은 `/api/*`, `/images/*`, `/actuator/health`만 백엔드로 보낸다(Swagger 주소는 프런트로 가서 404) | VM이 나뉘어 프록시도 서버마다 하나다. 같은 Compose 파일을 쓰면 버전과 볼륨 구성이 한곳에 남는다 |
| C | 이미지 | `main`의 커밋으로 다시 빌드한다. 태그는 커밋 SHA와 `prod`. 프론트엔드 빌드 값은 `deploy/prod/frontend.build.env`(실제 모드, 목 영역 없음, 실험실 끔) | 테스트 서버와 같은 순서(검사 → 이미지 → 배포)라 워크플로가 같다. `test`에서 만든 이미지를 그대로 올리는 방식은 빌드 값이 갈리면 못 쓴다. 15분쯤 걸린다 |
| D | 배포 워크플로 | `deploy-prod.yml`: `main`에 푸시되면 돈다. 수동 실행(`image_tag`로 되돌리기)도 둔다. 끝나면 Discord 배포 채널로 알린다. GitHub Environment의 승인 단계는 두지 않는다 | `main`으로 가는 PR 병합이 이미 승인 단계다. 되돌리기는 테스트 서버와 같은 방식이다 |
| E | GitHub 변수 · 시크릿 | 변수 `PROD_HOST`, 시크릿 `PROD_SSH_USER`, `PROD_SSH_KEY`, `PROD_SSH_KNOWN_HOSTS`. 배포용 SSH 키는 운영용으로 새로 만든다 | 테스트 서버의 키가 새어도 운영에 들어갈 수 없다 |
| F | 서버 스크립트 | `deploy.sh`, `setup-server.sh`, `set-env.sh`를 서버 종류(`test` / `prod`)를 받게 고친다. `deploy.sh`와 `set-env.sh`는 서버에 있는 `.env`(`test/.env` 또는 `prod/.env`)를 보고 스스로 고른다 | 스크립트를 복사해 둘로 만들면 한쪽만 고치게 된다. 테스트 서버의 호출(`IMAGE_TAG=… bash /opt/it-ting/deploy.sh`)은 그대로 된다 |
| G | DB 백업 | 매일 04:00(한국 시간)에 `mysqldump --single-transaction`을 gzip으로 묶어 GCS 버킷 `it-ting-prod-backup`(서울)에 올린다. 버킷의 수명 규칙으로 30일 지난 파일을 지운다. 서버의 systemd 타이머가 돌리고(`setup-server.sh`가 설치), VM의 서비스 계정 권한으로 올린다(키 파일 없음). 복구 절차를 문서에 적는다 | 사용자가 정한 방식(정한 것 3). 서비스 계정 키를 서버에 두지 않아 비밀값이 늘지 않는다. 30일이면 하루 한 개씩 30개이고 초기 DB는 수 MB라 비용이 거의 없다 |
| H | 백업 실패 알림 | 서버 `.env`에 `BACKUP_ALERT_WEBHOOK_URL`(선택)을 넣으면 실패할 때 Discord로 알린다. 비우면 로그(`journalctl`)에만 남는다 | 백업은 조용히 실패하면 필요한 날에야 알게 된다. 배포 채널 웹후크를 그대로 넣으면 된다 |
| I | 올린 사진의 백업 | 사진은 ④(외부 저장소) 전까지 VM 볼륨에 있다. 그동안은 VM 디스크의 스냅샷 일정(매일, 7일 보관)으로 함께 지킨다. 명령을 문서에 넣고 사용자가 건다 | `mysqldump`는 사진을 담지 않는다. 스냅샷은 바뀐 만큼만 저장해 초기에는 비용이 작다(가격 계산기로 확인). ④가 끝나면 뺄 수 있다 |
| J | 로그 크기 | 운영 Compose의 모든 컨테이너에 로그 크기 제한(`max-size: 20m`, `max-file: 5`)을 건다 | Docker의 기본 로그는 무한히 커져 디스크를 채운다. 테스트 서버에는 이번에 걸지 않는다(범위 밖) |
| K | 운영 서버의 CORS · 검색 | 허용 출처는 `https://diguldigul.site` 하나(테스트 서버의 `http://localhost:3000`은 넣지 않는다). 검색을 막는 `X-Robots-Tag`는 붙이지 않는다 | 운영 DB를 내 PC의 프론트엔드에서 부르지 않게 한다. 운영 주소는 검색에 잡혀도 된다 |
| L | 백엔드 `prod` 프로필 | `application-prod.yml`에 `server.forward-headers-strategy: framework`를 더한다(`test` 프로필과 같은 줄) | Caddy 뒤에서 원래 주소와 https 여부를 알아야 한다. 없으면 리디렉션 주소가 `http://`로 만들어진다 |
| M | 메일 · Google · 푸시 · Mattermost | `deploy/prod/.env.example`에 이름만 둔다: `SPRING_MAIL_HOST` · `PORT` · `USERNAME` · `PASSWORD`, `ITTING_MAIL_FROM`(필수, ③에서 채움), Mattermost 웹후크(기수별), Google 클라이언트, 푸시 키(운영용으로 새로 만든다) | 값은 사용자가 넣는다. Google은 콘솔의 리디렉션 URI에 `https://diguldigul.site/api/v1/oauth/google/callback`을 더해야 한다 |
| N | 문서 | `docs/infra/prod-server.md`를 새로 쓴다(구성, 배포 · 되돌리기, 백업 · 복구, 처음 한 번 만드는 순서, 비용). `test-server.md`는 바뀐 스크립트 사용법만 고친다. AGENTS.md의 저장소 지도, `docs/ci.md`의 검사 설명도 맞춘다 | 운영 절차를 테스트 서버 문서에 섞으면 어느 서버의 명령인지 헷갈린다 |

### 만들 것

| 파일 | 내용 |
|---|---|
| `deploy/prod/compose.yaml` | 프론트엔드 · 백엔드(`prod` 프로필) · MySQL · Redis. Mailpit 없음. 메모리 상한은 테스트 서버와 같게, 로그 크기 제한(J) |
| `deploy/prod/.env.example` | 운영 서버 `.env`의 이름 목록(값 없음) |
| `deploy/prod/frontend.build.env` | 운영 프론트엔드 빌드 값(비밀값 아님) |
| `deploy/prod/backup.sh` | MySQL 백업(G, H). `BACKUP_DRY_RUN=1`이면 올리지 않고 파일만 만든다 |
| `deploy/prod/it-ting-backup.service`, `.timer` | 백업을 매일 돌리는 systemd 단위 |
| `deploy/edge/caddy/Caddyfile.prod` | 운영 주소 블록, `www` → 루트 넘기기 |
| `deploy/edge/compose.yaml` | 설정 파일 이름과 주소 변수를 서버 종류에 따라 받게 고침 |
| `deploy/deploy.sh`, `setup-server.sh`, `set-env.sh` | 서버 종류를 받게 고침(F). `setup-server.sh`는 운영이면 백업 타이머도 설치 |
| `.github/workflows/deploy-prod.yml` | 검사 → 이미지 → 서버 배포 → 주소로 확인 → Discord 알림(D) |
| `.github/workflows/ci.yml` | `Docker 이미지 · 배포 설정` 검사에 운영 Compose · `Caddyfile.prod` · 새 스크립트 문법을 더함 |
| `backend/src/main/resources/application-prod.yml` | `forward-headers-strategy`(L), 맨 위 설명을 운영 서버 문서로 연결 |
| `docs/infra/prod-server.md` | 새 문서(N) |
| `docs/infra/test-server.md`, `docs/ci.md`, `AGENTS.md`, `README.md` | 바뀐 사용법과 새 파일을 반영 |

사용자가 할 일(순서와 명령은 `docs/infra/prod-server.md`에 넣는다):
1. VM · 고정 IP(A), 백업 버킷과 권한(G), 디스크 스냅샷 일정(I)
2. DNS A 레코드 둘: `@`와 `www` → 운영 고정 IP
3. 운영용 배포 키 만들기, `setup-server.sh prod …` 실행, 서버 `.env`에 값 넣기(M)
4. GitHub 변수 · 시크릿(E)
5. ③(메일)이 끝난 뒤 `test` → `main` PR 병합

### 테스트

API를 바꾸지 않는 설정 작업이다. `application-prod.yml`에 한 줄을 더하므로 `./gradlew build`는 돌린다.

| 무엇 | 확인 |
|---|---|
| Compose 설정 | `docker compose -f deploy/prod/compose.yaml config`, `deploy/edge/compose.yaml`을 테스트 · 운영 값으로 각각 `config` |
| Caddy 설정 | `caddy validate`로 `Caddyfile`(테스트)과 `Caddyfile.prod` |
| 스크립트 | `bash -n`으로 문법. `deploy.sh`가 `test/.env`만 있을 때 테스트, `prod/.env`만 있을 때 운영을 고르고, 둘 다 없거나 둘 다 있으면 멈춘다 |
| 로컬에서 운영 묶음 띄우기 | 내 PC에서 이미지 둘을 만들어 `SKIP_PULL=1`로 운영 Compose와 프록시를 다른 포트에 띄운다(메일은 임시 Mailpit으로). 헬스체크 UP, 첫 화면 200, `/swagger-ui.html`과 `/v3/api-docs`가 열리지 않음, `/api/v1/terms` 200, `www` 주소가 루트로 넘어감, 가입 → 로그인까지 화면에서 확인 |
| 테스트 서버가 그대로인지 | 같은 방식으로 테스트 묶음을 로컬에 띄워 고친 `deploy.sh` · 프록시 설정으로도 뜨는지 확인 |
| 백업 | 로컬 운영 묶음의 MySQL에 `BACKUP_DRY_RUN=1`로 백업 파일을 만들고, 빈 DB에 복구해 테이블 수와 `flyway_schema_history` 줄 수가 같은지 확인. 실패 경우(DB가 꺼져 있음)에 0이 아닌 값으로 끝나는지 확인 |
| 워크플로 | `actionlint`(있으면)와 YAML 문법. PR의 CI `Docker 이미지 · 배포 설정` 통과 |

로컬에서 확인할 수 없는 것(서버가 생긴 뒤 사용자와 함께 확인): GCS로 올리기와 수명 규칙, systemd 타이머가 실제로 도는 것, Let's Encrypt 인증서 발급, `deploy-prod`의 SSH 배포.

## 결과

### 한눈에 보기

`main`에 병합되면 운영 서버까지 가는 길이다. 테스트 서버(`deploy-test`)와 같은 순서이고, 굵은 칸이 이번에 새로 만든 것이다.

```mermaid
flowchart TD
    A["test → main PR 병합"] --> B["deploy-prod: 백엔드 빌드 · 테스트,<br/>프론트엔드 타입 검사 · 단위 테스트"]
    B --> C{"통과?"}
    C -- "아니오" --> X["이미지를 만들지 않는다.<br/>운영 서버는 그대로"]
    C -- "예" --> D["이미지 둘을 GHCR에 올림<br/>(태그: 커밋 SHA, prod)"]
    D --> E["SSH: deploy/ 를 서버로 복사,<br/>deploy.sh 실행"]
    E --> F{"prod/.env에<br/>필수 값이 있나?"}
    F -- "아니오" --> Y["멈춘다. 떠 있던 컨테이너는 그대로"]
    F -- "예" --> G["운영 묶음을 다시 띄우고<br/>백엔드 헬스체크를 기다림"]
    G --> H["Caddy가 Caddyfile.prod를 다시 읽음"]
    H --> I{"/actuator/health UP,<br/>첫 화면 200,<br/>/v3/api-docs 닫힘?"}
    I -- "예" --> J["Discord: 운영 서버 배포 성공"]
    I -- "아니오" --> K["Discord: 운영 서버 배포 실패"]
    X --> K
    Y --> K
```

운영 VM 안에서 요청이 가는 길과 백업이다.

```mermaid
flowchart LR
    U["브라우저"] -- "https://diguldigul.site" --> C["Caddy<br/>(80 · 443만 열림)"]
    W["https://www.diguldigul.site"] -- "301" --> C
    C -- "/api/*, /images/*,<br/>/actuator/health" --> B["백엔드<br/>(프로필 prod)"]
    C -- "나머지" --> F["프론트엔드<br/>(Next.js)"]
    B --> M[("MySQL")]
    B --> R[("Redis<br/>로그인 세션")]
    B --> I[("볼륨 images-data<br/>올린 사진")]
    T["systemd 타이머<br/>매일 04:00"] --> S["backup.sh<br/>mysqldump + gzip"]
    M -. "덤프" .-> S
    S -- "서비스 계정<br/>(파일 만들기만)" --> G[("GCS 버킷<br/>30일 보관")]
    D["디스크 스냅샷 일정<br/>매일 03:00, 7일 보관"] -. "VM 디스크 전체" .-> I
```

### 바꾼 것

| 파일 | 내용 |
|---|---|
| `deploy/prod/compose.yaml` | 운영 묶음: 프론트엔드, 백엔드(프로필 `prod`), MySQL 8.4, Redis 7.4. Mailpit 없음. 메일 값(`SPRING_MAIL_HOST` · `PORT`, `ITTING_MAIL_FROM`)이 없으면 멈춘다. 허용 출처는 운영 주소 하나. 컨테이너마다 로그 크기 제한 |
| `deploy/prod/.env.example` | 운영 서버 `.env`의 이름 목록(값 없음) |
| `deploy/prod/frontend.build.env` | 운영 프론트엔드 빌드 값(실제 모드, 목 영역 없음, 실험실 끔) |
| `deploy/prod/backup.sh` | `mysqldump --single-transaction` → gzip → GCS 버킷. VM 서비스 계정의 토큰으로 올린다. 실패하면 0이 아닌 값으로 끝나고 Discord로 알린다. `BACKUP_DRY_RUN=1`이면 파일만 만든다 |
| `deploy/prod/restore.sh` | 백업 파일로 DB를 되돌린다. `RESTORE_CONFIRM=<DB 이름>`이 있어야 돌고, 되돌리기 전에 지금 DB를 한 번 떠 둔다. 백엔드를 켜기 전에 Redis를 비운다(모두 다시 로그인) |
| `deploy/prod/it-ting-backup.service`, `.timer` | 백업을 매일 04:00(한국 시간)에 돌리는 systemd 단위 |
| `deploy/prod/backup-lifecycle.json` | 백업 버킷의 수명 규칙(30일 지난 파일 삭제) |
| `deploy/edge/caddy/Caddyfile.prod` | 운영 주소 블록(`/api/*`, `/images/*`, `/actuator/health`만 백엔드로), `www` → 루트 301 |
| `deploy/edge/compose.yaml` | 읽을 설정 파일을 `EDGE_CADDYFILE`로 받는다. 주소 변수(`TEST_HOST`, `TEST_MAIL_HOST`, `PROD_HOST`)는 그 서버에 있는 것만 채워진다 |
| `deploy/server-env.sh` | 새 파일. 이 서버가 테스트 서버인지 운영 서버인지 `.env`가 있는 폴더로 정하는 함수, `.env`에서 값 하나를 읽는 함수 |
| `deploy/deploy.sh` | 서버 종류를 스스로 고른다(`DEPLOY_ENV`로 정할 수도 있다). 프록시에 필요한 주소가 비어 있으면 띄우기 전에 멈춘다. `SKIP_PULL=1`이면 이미지를 받지도 지우지도 않는다 |
| `deploy/setup-server.sh` | 첫 인자로 `test` / `prod`를 받는다. 운영이면 `.env`에 주소 · DB 비밀번호 · 버킷 이름을 채우고 백업 타이머를 설치한다. 다른 서버의 `.env`가 이미 있으면 멈춘다 |
| `deploy/set-env.sh` | 서버 종류를 스스로 고르고 그 서버의 `.env.example`에 있는 이름만 받는다. `PROD_HOST`도 받지 않는다 |
| `.github/workflows/deploy-prod.yml` | 새 워크플로. `main` 푸시 · 수동 실행(되돌리기) → 검사 → 이미지(태그 SHA, `prod`) → SSH 배포 → 주소로 확인(`/v3/api-docs`가 열려 있으면 실패) → Discord 알림 |
| `.github/workflows/deploy-test.yml` | 서버로 복사할 때 `prod/`를 빼고, `deploy.sh`에 `DEPLOY_ENV=test`를 넘긴다 |
| `.github/workflows/ci.yml` | `Docker 이미지 · 배포 설정` 검사에 운영 Compose, `Caddyfile.prod`, 새 스크립트 문법, 서버 고르기 검사를 더함 |
| `scripts/ci/check-deploy-scripts.sh` | 새 검사. 가짜 `.env`로 서버 고르기(7가지), 값 읽기(4가지), `set-env.sh`가 받는 이름(7가지)을 확인한다 |
| `backend/src/main/resources/application-prod.yml` | `server.forward-headers-strategy: framework`(test 프로필과 같은 줄), 맨 위 설명을 운영 서버 문서로 연결 |
| `docs/infra/prod-server.md` | 새 문서. 구성, 배포 · 되돌리기, 운영 명령, DB 백업과 복구, 처음 한 번 만드는 순서(`gcloud` 명령), 비용 |
| `docs/infra/test-server.md`, `docs/ci.md`, `AGENTS.md`, `README.md` | 바뀐 스크립트 사용법(`setup-server.sh test …`), 새 파일과 워크플로, 운영 서버 문서 링크 |

### 확인한 것

- `./gradlew build` 통과. 테스트 860개(기존 860 + 새 0). 백엔드는 `application-prod.yml` 한 줄만 바뀌었다
- `git merge-tree --write-tree HEAD origin/dev`: 충돌 없음
- 로컬 코드 리뷰: P0 0건, P1 0건
- 설정 검사: `docker compose config`(테스트, 운영, 프록시를 두 설정 파일로), `caddy validate`(`Caddyfile`, `Caddyfile.prod`), `bash -n`(스크립트 6개), `actionlint`(워크플로 3개) 통과. systemd 단위는 Debian 12 컨테이너에서 `systemd-analyze verify`와 `systemd-analyze calendar` 통과(다음 실행 19:00 UTC)
- `bash scripts/ci/check-deploy-scripts.sh`: 18가지 모두 통과
- 문서의 `gcloud` 옵션 이름은 내 PC의 gcloud 548.0.0 도움말에서 확인했다(명령을 실제로 실행하지는 않았다)

내 PC에서 운영 묶음 띄우기. 이미지 둘을 로컬에서 만들고(프론트엔드는 `deploy/prod/frontend.build.env`로) `SKIP_PULL=1 deploy.sh`로 운영 Compose와 프록시를 다른 포트(18443)에 띄웠다. 주소는 `localhost`(Caddy가 자체 인증서를 쓴다), 메일은 임시 Mailpit으로 받았다.

| 확인 | 결과 |
|---|---|
| `deploy.sh`가 `prod/.env`만 보고 운영 묶음과 `Caddyfile.prod`를 고름 | 통과. 백엔드 로그에 `profile is active: "prod"` |
| `GET /actuator/health` | 200 `{"groups":["liveness","readiness"],"status":"UP"}`(상세 없음) |
| 첫 화면 `/` | 200, gzip 압축, `X-Robots-Tag` 없음 |
| `/swagger-ui.html`, `/swagger-ui/index.html`, `/v3/api-docs` | 모두 404 |
| `GET /api/v1/campuses`(로그인 불필요) | 200 |
| `GET /api/v1/me`(로그인 전) | 401 `UNAUTHENTICATED` |
| `POST /api/v1/email-verifications` | 201. Mailpit에 `[디굴디굴] 이메일 인증 코드` 1통(보낸 주소 `ITTING_MAIL_FROM`) |
| `https://www.localhost/login?x=1` | 301 → `https://localhost/login?x=1` |
| `http://` 로 접속 | 308 → `https://` |
| `POST /api/v1/sessions`(같은 출처) | 201. 쿠키 `ITTING_SESSION`에 `Secure; HttpOnly; SameSite=Lax` |
| 같은 요청을 `Origin: http://localhost:3000`으로 | 403(운영은 내 PC의 프론트엔드를 받지 않는다) |
| 화면(Playwright, 1440px): `/login`에서 로그인 | `/onboarding/name`("닉네임을 입력하세요")로 이동. 그 세션으로 `GET /api/v1/me` 200, `GET /api/v1/interest-categories` 200(대분류 12, 관심사 199) |
| 마이그레이션 | 빈 DB에 23개 적용, 테이블 43개 |
| 로그 크기 제한 | 네 컨테이너 모두 `json-file max-size:20m max-file:5` |
| 메모리(띄운 직후) | 백엔드 404MB, MySQL 457MB, 프론트엔드 48MB, Caddy 31MB, Redis 5MB. 합 약 0.95GB |
| `PROD_HOST`를 비우고 `deploy.sh` | "`prod/.env` 에 PROD_HOST가 필요합니다"로 멈춤(컨테이너를 건드리지 않음) |
| 운영 서버에서 `DEPLOY_ENV=test deploy.sh` | "`test/.env`가 없습니다"로 멈춤 |

백업과 복구(같은 로컬 운영 묶음에서).

| 확인 | 결과 |
|---|---|
| `BACKUP_DRY_RUN=1 backup.sh` | `itting-<시각>.sql.gz` 12.7KB. `CREATE TABLE` 43개, 마지막 줄 `-- Dump completed` |
| 버킷 이름 없이 실제 모드 | "BACKUP_BUCKET이 비었거나 버킷 이름이 아닙니다", 끝난 값 1 |
| MySQL을 멈춘 채 백업 | "mysqldump가 실패했습니다", 끝난 값 1, 파일을 남기지 않음 |
| 백업 뒤에 계정 1개 추가, 테이블 1개 추가, 관심사 1개 삭제 → `restore.sh` | (테이블, 마이그레이션, 계정, 관심사) = (44, 23, 2, 199) → (43, 23, 1, 200). 백업 시점과 같다. 백엔드가 다시 뜨고 로그인 201 |
| `RESTORE_CONFIRM` 없이, 틀린 값으로 | 둘 다 멈춤. DB 그대로 |
| 잘린 백업 파일로 | "끝까지 만들어진 백업 파일이 아닙니다"로 멈춤. 백엔드를 멈추지 않음 |
| 복구 전 떠 두기 | `before-restore-<시각>.sql.gz`가 같은 폴더에 생김 |
| 끝은 멀쩡하지만 SQL이 깨진 파일로(DB를 비운 뒤에 실패) | "복구가 도중에 멈췄습니다"와 떠 둔 파일의 경로를 알려 주고 끝난 값 1. 떠 둔 파일로 다시 돌리니 실패 전 내용으로 돌아옴(한글 값 포함) |

Codex 리뷰(PR #74, 커밋 `43d9db3`)의 P1 1건을 고쳤다: DB만 과거로 되돌리고 Redis의 로그인 세션을 남기면, 백업 뒤에 가입한 사람의 쿠키가 복구 뒤 같은 id를 받은 다른 사람의 계정에 붙는다(세션과 재설정 링크는 계정 id만 기억하고, 복구하면 `AUTO_INCREMENT`도 되돌아간다). `restore.sh`가 백엔드를 켜기 전에 Redis를 비우게 했다. 라벨을 붙인 임시 MySQL · Redis 컨테이너로 확인했다.

| 확인 | 결과 |
|---|---|
| 지적한 상황 재현: 백업 뒤 넣은 줄(id 2)이 복구로 사라진 뒤 새 줄을 넣음 | 새 줄이 id 2를 다시 받는다(지적이 맞다) |
| 세션 · 재설정 키 2개를 넣고 복구 | 복구 뒤 Redis 키 0개, 백엔드 켜짐 |
| Redis를 멈춘 채 복구(DB를 넣은 뒤 비우기에서 실패) | 끝난 값 1, 백엔드는 꺼진 채로 둠, "손으로 켜지 않습니다" 안내. Redis를 켜고 다시 돌리면 끝까지 감 |
| MySQL을 멈춘 채 복구(DB를 건드리기 전에 실패) | 끝난 값 1, 백엔드를 스스로 다시 켬 |
| Redis 컨테이너가 없을 때 | 백엔드를 멈추기 전에 거절 |

테스트 서버가 그대로인지. 같은 방식으로 테스트 묶음을 로컬에 띄웠다.

| 확인 | 결과 |
|---|---|
| 고친 `deploy.sh`가 `test/.env`만 보고 테스트 묶음과 `Caddyfile`을 고름 | 통과. 프로필 `test` |
| 헬스체크, 첫 화면 | 200, 200. `X-Robots-Tag: noindex, nofollow` 그대로 |
| `/swagger-ui.html`, `/v3/api-docs` | 200, 200(테스트 서버는 열려 있다) |
| 메일 화면(`TEST_MAIL_HOST`)을 인증 없이 | 401 |

확인하지 못한 것(운영 VM이 생긴 뒤 사용자와 함께 확인한다. 순서는 `docs/infra/prod-server.md`의 "6. 첫 배포"):

- GCS 버킷으로 올리기(VM 서비스 계정 토큰, 업로드 API)와 수명 규칙
- systemd 타이머가 서버에서 실제로 도는 것, 백업 실패의 Discord 알림
- Let's Encrypt 인증서 발급(`diguldigul.site`, `www.diguldigul.site`)
- `deploy-prod` 워크플로의 SSH 배포와 Discord 알림(`main`에 병합돼야 돈다)
- `setup-server.sh prod`를 실제 Debian 서버에서 실행하는 것(문법 검사만 했다)

### 계획과 달라진 점

- `restore.sh`는 복구할 때 Redis를 통째로 비운다(Codex P1). 모든 사용자가 다시 로그인하고, 비밀번호 재설정 링크와 가입 중이던 인증도 처음부터 다시 해야 한다. 세션만 골라 지우지 않은 것은 Redis에 계정 id로 묶인 값이 여럿(세션, 재설정 링크, Google 확인, 닉네임 잡아 두기)이라 하나라도 빠뜨리면 같은 문제가 남기 때문이다.
- `deploy/prod/restore.sh`를 더했다. 계획은 복구 절차를 문서에만 적는 것이었다. DB를 비우고 다시 넣는 명령은 따옴표가 겹쳐 손으로 치다 틀리기 쉽고, 돌려 본 적 없는 복구 절차는 필요한 날에 믿을 수 없어 스크립트로 만들어 로컬에서 돌려 봤다. 지금 DB를 지우는 스크립트라 `RESTORE_CONFIRM`에 DB 이름을 적어야만 돌고, 지우기 전에 지금 DB를 떠 둔다.
- VM에 전용 서비스 계정 `it-ting-prod-vm`을 붙이는 것으로 문서에 적었다. 계획은 "VM의 서비스 계정 권한으로 올린다"까지였다. 기본 서비스 계정은 프로젝트 전체에 넓은 권한을 가질 수 있어, 백업 버킷에 파일을 새로 만들 수만 있는 계정을 따로 만든다. 서버가 뚫려도 이미 올라간 백업을 읽거나 지울 수 없다. 그래서 복구할 때 백업 파일은 사람의 계정으로 내려받는다.
- `deploy/server-env.sh`(함수 둘)와 `deploy/prod/backup-lifecycle.json`, `scripts/ci/check-deploy-scripts.sh`를 더했다. "만들 것" 표에는 없던 파일이다. 서버 고르기가 `deploy.sh`와 `set-env.sh` 두 곳에 필요해 한 파일로 뺐고, 그 동작을 CI에서 확인하게 했다.
- `backup.sh`와 `restore.sh`는 `docker compose` 명령을 쓰지 않고 컨테이너를 라벨로 찾아 `docker exec`로 부른다. 로컬에서 돌려 보니 Compose 명령이 실패하면(`.env`의 필수 값이 비는 등) "아직 배포 전"으로 잘못 알고 조용히 건너뛰었다. 고친 뒤에는 `.env`의 다른 값과 상관없이 백업이 돈다.
- `deploy.sh`의 `SKIP_PULL=1`은 끝의 `docker image prune`도 건너뛴다. 내 PC에서 확인할 때 내 PC의 다른 이미지를 지우지 않게 했다. 서버의 동작은 그대로다.
- `deploy-test.yml`이 `DEPLOY_ENV=test`를 넘기고 `prod/` 폴더를 서버로 복사하지 않는다. `deploy-prod.yml`도 반대로 같다. 서버에 다른 서버의 설정이 남지 않게 했다.
- `deploy-prod`의 "주소로 확인"에 `/v3/api-docs`가 200이면 실패하는 검사를 넣었다. 운영 서버가 다른 프로필로 뜨는 실수를 배포 때 잡는다.
- 프론트엔드 이미지를 CI에서 운영 빌드 값으로 한 번 더 만들지는 않는다. 값만 다르고 Dockerfile이 같아 테스트 빌드 값으로 만드는 지금 검사로 충분하다고 봤다(로컬에서는 운영 값으로 만들어 띄웠다).
- "가입 → 로그인까지 화면에서 확인"은 로그인만 화면으로 했다. 가입은 Mattermost 웹후크(SSAFY 인증)가 있어야 끝나 로컬에서 할 수 없다. 계정은 SQL로 넣었고, 가입 흐름의 메일 발송(`POST /api/v1/email-verifications`)은 API로 확인했다.
- KAN-63의 정한 것 10("운영 서버를 같은 VM에 함께 둔다")은 사용자의 2026-12-03 결정으로 바뀌었다. KAN-63 문서는 그때의 기록이라 고치지 않았다.

### 남은 일

사용자가 할 일(순서와 명령은 `docs/infra/prod-server.md`의 "처음 한 번"):

1. 서비스 계정, 백업 버킷, 고정 IP, VM, 디스크 스냅샷 일정 만들기
2. DNS A 레코드 `@`, `www`를 운영 고정 IP로
3. 운영용 배포 키를 만들고 `setup-server.sh prod …` 실행, 서버 `.env`에 값 넣기
4. GitHub 변수 `PROD_HOST`, 시크릿 `PROD_SSH_USER` · `PROD_SSH_KEY` · `PROD_SSH_KNOWN_HOSTS`
5. 메일 서비스(다음 항목)가 끝난 뒤 `test` → `main` PR 병합. 그 전에 병합하면 `deploy-prod`가 메일 값이 없어 서버 단계에서 멈춘다

다음 작업으로 넘긴 것:

- 실제 메일 발송(SMTP): 서비스 고르기, `spring.mail.properties.*`(암호화 · 인증), 보내는 주소의 도메인 인증(SPF · DKIM). 메일 서비스가 잠깐 죽어도 `/actuator/health`가 DOWN이 되지 않게 메일 헬스체크를 뺄지도 그때 정한다(지금은 메일 서버에 붙지 못하면 헬스체크가 503이라 배포가 실패한다)
- 올린 사진의 외부 저장소. 끝나면 디스크 스냅샷 일정을 뺄 수 있다
- 테스트 서버의 로그 크기 제한(이번에는 운영만 걸었다)
- 필수 검사 `ci`와 `main` 보호 확인, 관리자 기능, 약관 화면 · 문의 창구(배포 준비 목록의 나머지)
- 배포 때 백엔드가 다시 뜨는 수십 초 동안 API가 502다. 무중단 배포는 사용자가 늘면 다시 본다

### 검토 순서

1. `docs/work/KAN-81.md`의 "정한 것"과 "계획과 달라진 점"
2. `docs/infra/prod-server.md`: 구성 → 배포 → DB 백업과 복구 → 처음 한 번
3. `deploy/prod/compose.yaml`, `deploy/prod/.env.example`, `deploy/edge/caddy/Caddyfile.prod`, `deploy/edge/compose.yaml`
4. `deploy/server-env.sh` → `deploy/deploy.sh` → `deploy/setup-server.sh` → `deploy/set-env.sh`
5. `deploy/prod/backup.sh`, `restore.sh`, `it-ting-backup.service`, `.timer`
6. `.github/workflows/deploy-prod.yml`(`deploy-test.yml`과 나란히 보면 다른 곳이 보인다), `ci.yml`, `scripts/ci/check-deploy-scripts.sh`
7. `backend/src/main/resources/application-prod.yml`
