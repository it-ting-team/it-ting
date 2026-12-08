# 행동 기록

지표를 세는 데 쓰는 기록이다. 무엇을 왜 세는지는 [모니터링 지표](../infra/monitoring-metrics.md)에, 받는 API는 [행동 기록 API](../api/12-activity.md)에 있다. 접속한 날은 [`user_visit`](account.md#user_visit)에 따로 남는다.

## `activity_event`

일어난 일 하나가 한 줄이다. 서버가 처리 결과를 보고 남기는 줄(`SERVER`)과 화면이 보낸 줄(`CLIENT`)이 함께 있다.

| 컬럼 이름 | 타입 | 외래키·기본키 | NULL 허용 여부·UNIQUE 여부·도메인 범위 | 설명 |
| --- | --- | --- | --- | --- |
| `id` | `BIGINT` | PK | `NOT NULL`, PK로 유일 | 자동 증가 |
| `name` | `VARCHAR(40)` | — | `NOT NULL`, 아래 표의 값 | 일의 종류 |
| `source` | `VARCHAR(10)` | — | `NOT NULL`, `SERVER` 또는 `CLIENT` | 누가 남겼나 |
| `user_id` | `BIGINT` | FK → `user.id`(`ON DELETE CASCADE`) | `NULL` 허용 | 계정을 아는 일이면 그 계정. 로그인 전의 일이면 비운다 |
| `visit_id` | `CHAR(36)` | — | `NULL` 허용, UUID 모양 | 방문 식별자. 아래 참고 |
| `target` | `VARCHAR(80)` | — | `NULL` 허용 | 일마다 뜻이 다르다. 아래 표 |
| `created_at` | `DATETIME(6)` | — | `NOT NULL` | 서버가 남긴 시각(UTC). 화면이 보낸 줄도 서버가 받은 시각이다 |

인덱스: `created_at`(기간으로 세고 지운다), `(name, created_at)`(종류별로 센다), `visit_id`(한 흐름을 잇는다).

### 종류

| `name` | 남기는 쪽 | 언제 | `user_id` | `target` |
|---|---|---|---|---|
| `SCREEN_VIEW` | 화면 | 화면에 들어옴 | 로그인했으면 | 화면의 경로 틀. 예: `/meetups/[id]` |
| `IMPRESSION` | 화면 | 버튼이나 카드가 화면에 보임 | 로그인했으면 | 버튼 · 카드의 이름. 예: `landing.signup` |
| `CLICK` | 화면 | 버튼이나 카드를 누름 | 로그인했으면 | 버튼 · 카드의 이름 |
| `LOGIN_SUCCESS` | 서버 | 로그인 성공 | 있음 | 방법. `EMAIL`, `GOOGLE` |
| `LOGIN_FAILURE` | 서버 | 이메일이나 비밀번호가 틀림(`LOGIN_FAILED`) | 없음 | `EMAIL` |
| `EMAIL_CODE_SENT` | 서버 | 이메일 인증 코드를 보냄(다시 보내기 포함) | 없음 | 없음 |
| `EMAIL_CODE_VERIFIED` | 서버 | 이메일 인증 코드를 맞힘 | 없음 | 없음 |
| `EMAIL_CODE_MISMATCH` | 서버 | 이메일 인증 코드가 틀림 | 없음 | 없음 |
| `EMAIL_CODE_EXPIRED` | 서버 | 만료됐거나 5번 틀려 지워진 코드를 넣음 | 없음 | 없음 |
| `SSAFY_CODE_SENT` | 서버 | SSAFY 인증 코드를 보냄(다시 보내기 포함) | 없음 | 기수. 예: `16` |
| `SSAFY_CODE_VERIFIED` | 서버 | SSAFY 인증 코드를 맞힘(가입 요청에서 확인한다) | 없음 | 기수 |
| `SSAFY_CODE_MISMATCH` | 서버 | SSAFY 인증 코드가 틀림 | 없음 | 없음 |
| `SSAFY_CODE_EXPIRED` | 서버 | 만료됐거나 5번 틀려 지워진 코드를 넣음 | 없음 | 없음 |
| `SIGNUP_COMPLETED` | 서버 | 가입을 마쳐 계정이 생김 | 있음 | 방법. `EMAIL`, `GOOGLE` |
| `MAIL_SENT` | 서버 | 메일 한 통을 보내는 데 성공 | 없음 | 종류. `VERIFICATION`, `PASSWORD_RESET` |

- 지표 문서의 "재전송"은 한 방문 흐름의 `*_CODE_SENT`가 두 번째부터인 줄이다. "5회 초과"는 한 흐름의 `*_CODE_MISMATCH`가 5줄인 경우다. "만료"는 `*_CODE_EXPIRED`와, 보냈지만 맞히지 못하고 끝난 흐름으로 본다. 코드는 Redis에서 저절로 사라지므로 사라진 순간은 남지 않는다.
- "하루 메일 발송 수"는 그 날(한국 시간)의 `MAIL_SENT` 줄 수다.
- 로그인 "시도"는 `LOGIN_SUCCESS` + `LOGIN_FAILURE`다. 요청 제한(`429`)이나 정지된 계정으로 막힌 요청은 남기지 않는다.

### 방문 식별자

로그인 전의 화면 진입 · 클릭과 서버가 남긴 가입 단계를 한 흐름으로 잇는 값이다.

- 화면이 탭을 열 때 임의의 UUID를 만들어 `sessionStorage`에 둔다. 탭을 닫으면 사라진다. 계정이나 기기를 가리키지 않는다.
- 화면은 이 값을 모든 API 요청의 헤더 `X-Itting-Visit`에 싣고, 행동 기록을 보낼 때는 본문의 `visitId`에 넣는다.
- 서버는 헤더의 값이 UUID 모양일 때만 쓴다. 없거나 모양이 다르면 비운다.

### 남기지 않는 것

- 이메일, Mattermost 아이디, 닉네임, IP 주소, 브라우저 정보, 글 · 채팅 · 방명록의 내용
- 화면 주소의 실제 id. 화면은 경로 틀만 보낸다(`/meetups/12`가 아니라 `/meetups/[id]`). 서버는 `target`을 영어 소문자, 숫자, `_ . / [ ] -` 80자까지로 좁혀 사람이 넣은 글이 들어오지 못하게 한다

### 보관

- 1년이 지난 줄은 정리 작업이 지운다(매일 04:40, `ActivityEventCleanupJob`). 주간 집계 결과는 따로 보관한다(KAN-94).
- 탈퇴해도 지우지 않는다. 탈퇴는 `user` 줄의 상태만 바꾸고, 이 줄에는 계정 id와 일의 종류뿐이다. `user` 줄을 지우면 함께 지워지게 했다(서비스는 `user` 줄을 지우지 않는다).
- 엔티티를 두지 않고 SQL로 넣고 지운다.
- 집계할 때 관리자 계정(`user.role = ADMIN`)의 줄은 뺀다. 날짜는 한국 시간으로 자른다.
