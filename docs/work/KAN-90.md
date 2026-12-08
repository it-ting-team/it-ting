# KAN-90 사용자 행동 기록 ①: 저장 구조, 서버 쪽 기록, 받는 API

- Jira: [KAN-90](https://it-ting.atlassian.net/browse/KAN-90)
- 브랜치: `feature/be/KAN-90-activity-events`

## 계획

### 목표

`docs/infra/monitoring-metrics.md`의 "새로 기록할 것"을 저장할 곳을 만들고, 서버가 결과를 아는 일(로그인, 가입 인증 단계, 메일 발송)을 남긴다. 화면이 화면 진입 · 노출 · 클릭을 보낼 API를 만든다.

범위 밖:
- 프론트엔드에서 보내는 일(KAN-93)
- 주간 집계와 보는 방법(KAN-94)
- 개인정보처리방침 고치기. 화면이 보내기 시작하는 KAN-93에서 함께 한다

### 정한 것

| # | 질문 | 정한 답 | 정한 사람 |
|---|---|---|---|
| 1 | 행동 기록의 보관 기간 | 1년. 지난 줄은 정리 작업이 지운다. 주간 집계 결과는 기간 없이 둔다 | 사용자 (2026-12-09) |
| 2 | 개인정보처리방침 | Claude가 수집 항목 · 목적 · 보관 기간을 더해 병합한다. 사용자는 아침에 확인한다 | 사용자 (2026-12-09) |
| 3 | 활성 사용자(접속한 날) | 이미 `user_visit`에 남는다. 새로 만들지 않는다 | KAN-100 |

### 이번에 정할 것

| # | 무엇 | 정한 답 | 까닭 | 정한 사람 |
|---|---|---|---|---|
| A | 테이블 | `activity_event` 하나. 서버가 남긴 줄과 화면이 보낸 줄을 `source`로 가른다 | 한 방문 흐름의 클릭과 가입 단계를 같은 `visit_id`로 이어 세야 한다 | Claude가 정함(2026-12-09 위임) |
| B | 영역 이름 | `activity`. API 문서는 `docs/api/12-activity.md`, DB 문서는 `docs/db/activity.md` | 화면 명세가 없는 API라 새 번호를 쓴다 | Claude가 정함(2026-12-09 위임) |
| C | 방문 식별자 | 화면이 탭마다 만드는 UUID. `sessionStorage`에 두고 모든 API 요청의 헤더 `X-Itting-Visit`에 싣는다 | 탭을 닫으면 사라져 사람이나 기기를 오래 따라가지 않는다. 헤더로 받아야 서버가 남기는 줄과 이어진다 | Claude가 정함(2026-12-09 위임) |
| D | 남기지 않는 것 | 이메일, Mattermost 아이디, 닉네임, IP 주소, 브라우저 정보, 글 내용, 화면 주소의 실제 id | 지표에는 건수와 계정 id만 있으면 된다. `target`은 글자를 좁혀 받는다 | Claude가 정함(2026-12-09 위임) |
| E | 기록 실패 | 예외를 삼키고 로그만 남긴다. 트랜잭션 밖(컨트롤러, 트랜잭션 없는 서비스)에서 부른다 | 지표 때문에 로그인이나 가입이 실패하면 안 된다. 실패한 로그인도 남아야 한다 | Claude가 정함(2026-12-09 위임) |
| F | 만료와 5회 초과 | 사라진 순간은 남기지 않는다. 지워진 코드를 넣은 때(`*_CODE_EXPIRED`)와 틀린 때(`*_CODE_MISMATCH`)를 남기고, 집계에서 흐름별로 센다 | 코드는 Redis에서 저절로 사라져 그 순간을 알 수 없다 | Claude가 정함(2026-12-09 위임) |
| G | 받는 API | `POST /api/v1/activity-events`. 로그인 불필요, 한 번에 20개까지, IP마다 10분에 6000번 | 로그인 전 화면(첫 화면, 로그인, 가입)의 클릭을 받아야 한다 | Claude가 정함(2026-12-09 위임) |
| H | 시각 | 서버가 받은 시각 | 브라우저의 시계는 믿지 않는다 | Claude가 정함(2026-12-09 위임) |

### 만들 것

| 파일 | 내용 |
|---|---|
| `db/migration/V20261209_0250__create_activity_event.sql` | 테이블 |
| `activity/domain/ActivityEventName` | 종류 15개 |
| `activity/repository/ActivityEventRepository` | 넣기, 묶어 넣기, 지난 줄 지우기 |
| `activity/service/ActivityRecorder`, `VisitId` | 서버 쪽 기록, 헤더 읽기 |
| `activity/service/ActivityEventService`, `controller/ActivityEventController`, `dto/ActivityEventsRequest` | 받는 API |
| `activity/service/ActivityEventCleanupJob` | 1년 지난 줄 지우기(매일 04:40) |
| `auth`의 서비스 · 컨트롤러 6개 | 기록 남기기 |
| `SecurityConfig`, `RateLimitProperties`, `application.yml` | 로그인 없이 부르는 주소, 요청 제한 |
| `docs/db/activity.md`, `docs/api/12-activity.md` | 문서 |

### 테스트

- 받는 API: 로그인 없이, 로그인하고, 서버만 남기는 종류, 잘못된 값(방문 식별자 없음, 대상의 글자, 21개, 빈 목록)
- 서버 쪽 기록: 로그인 성공 · 실패와 방문 식별자, 이메일 인증의 발송 · 틀림 · 맞힘과 메일 발송
- 정리 작업: 1년이 지난 줄만 지운다

## 결과

### 한눈에 보기

```mermaid
flowchart TD
    F["화면: 탭마다 방문 식별자(UUID)"] -->|"X-Itting-Visit 헤더"| A["로그인 · 가입 인증 API"]
    F -->|"POST /api/v1/activity-events<br/>화면 진입 · 노출 · 클릭"| E["ActivityEventController"]
    A --> R["ActivityRecorder<br/>실패해도 요청은 그대로"]
    M["메일 발송 성공"] --> R
    E --> V{"값이 맞나<br/>화면이 보낼 수 있는 종류인가"}
    V -- "아니오" --> X["400 INVALID_INPUT"]
    V -- "예" --> T[("activity_event")]
    R --> T
    J["정리 작업<br/>매일 04:40"] -->|"1년 지난 줄 삭제"| T
```

```mermaid
erDiagram
    user ||--o{ activity_event : "계정을 아는 일"
    activity_event {
        BIGINT id PK
        VARCHAR name "일의 종류"
        VARCHAR source "SERVER 또는 CLIENT"
        BIGINT user_id FK "없을 수 있음"
        CHAR visit_id "방문 식별자"
        VARCHAR target "경로 틀, 버튼 이름, 방법"
        DATETIME created_at
    }
```

새로 만든 테이블은 `activity_event`이고 `user`는 읽기만 한다.

### 바꾼 것

| 파일 | 내용 |
|---|---|
| `backend/src/main/resources/db/migration/V20261209_0250__create_activity_event.sql` | 새 테이블 |
| `backend/.../activity/` | 새 영역. 종류, 저장, 서버 쪽 기록, 받는 API, 정리 작업 |
| `backend/.../auth/service/EmailVerificationService.java` | `EMAIL_CODE_SENT` · `VERIFIED` · `MISMATCH` · `EXPIRED` |
| `backend/.../auth/service/SsafyVerificationService.java` | `SSAFY_CODE_SENT`(기수) |
| `backend/.../auth/service/SignupService.java` | `SSAFY_CODE_VERIFIED` · `MISMATCH` · `EXPIRED`, `SIGNUP_COMPLETED` |
| `backend/.../auth/service/VerificationMailService.java` | `MAIL_SENT`(종류) |
| `backend/.../auth/controller/SessionController.java`, `service/GoogleOAuthService.java` | `LOGIN_SUCCESS`, `LOGIN_FAILURE` |
| `backend/.../global/security/SecurityConfig.java` | `PUBLIC_API`에 `POST /api/v1/activity-events` |
| `backend/.../global/ratelimit/RateLimitProperties.java`, `application.yml` | `activity-events` 제한 |
| `backend/src/test/.../activity/ActivityEventApiTests.java` | 테스트 7개 |
| `docs/db/activity.md`, `docs/api/12-activity.md` | 새 문서 |
| `docs/db/README.md`, `docs/api/README.md`, `docs/api-convention.md`, `docs/infra/monitoring-metrics.md` | 목록과 수집 상태 |

### 확인한 것

- `backend/`에서 `./gradlew build` 통과: 테스트 965개, 실패 0
- 로컬 코드 리뷰: P0 0건, P1 0건. 새 헤더 `X-Itting-Visit`은 CORS가 이미 모든 헤더를 허용하고, 프록시 접근 로그에는 헤더가 남지 않는 것을 확인
- `ActivityEventApiTests` 7개

### 리뷰에서 고친 것

- Codex P1: Google 로그인 성공 기록에 방문 식별자가 없었다. 콜백은 Google에서 돌아오는 브라우저 이동이라 헤더가 없다. 시작 주소가 `?visit=`으로 받아 로그인 시도와 함께 Redis에 두고, 콜백에서 그 값으로 남긴다. `docs/api/02-auth.md`의 `GET /api/v1/oauth/google`에 쿼리를 더했다. 화면이 붙이는 일은 KAN-93이다.

### 계획과 달라진 점

- 티켓은 "활성 사용자: 서비스 화면을 이용한 날을 남긴다"를 적지만 KAN-100에서 만든 `user_visit`이 이미 남기고 있어 새로 만들지 않았다. `user_visit`은 로그인한 계정의 API 요청을 기준으로 한다. 화면을 열어 두기만 해도 실시간 소식 연결이 다시 붙으면 그 날 접속으로 잡힐 수 있다. 화면 진입 기준으로 다시 세고 싶으면 `SCREEN_VIEW`의 `user_id`로 셀 수 있다(KAN-94).
- 로그인 "시도"는 따로 남기지 않고 성공과 실패의 합으로 본다.
- Google 로그인의 실패(Google 쪽에서 취소 · 오류)는 남기지 않는다.

### 남은 일

- KAN-93: 화면이 방문 식별자를 헤더에 싣고 행동 기록을 보낸다. 개인정보처리방침
- KAN-94: 집계
- 호출 결과 스크린샷은 사용자 Chrome이 있어야 올릴 수 있어 응답 텍스트만 PR에 넣었다

### 검토 순서

1. `docs/db/activity.md`, `docs/api/12-activity.md`
2. `V20261209_0250__create_activity_event.sql`
3. `activity/service/ActivityRecorder.java`, `VisitId.java`
4. `activity/controller/ActivityEventController.java`, `dto/ActivityEventsRequest.java`
5. `auth`의 기록 남기는 곳
6. `ActivityEventApiTests.java`
