# KAN-95 관리자: 기수 · SSAFY 인증 웹후크 관리

- Jira: [KAN-95](https://it-ting.atlassian.net/browse/KAN-95)
- 브랜치: `feature/common/KAN-95-admin-generation-webhook`

## 계획

### 목표

SSAFY 인증 코드를 보내는 Mattermost 웹후크와 고를 수 있는 기수를 서버 설정 · `.env`에서 DB로 옮기고, 관리자 화면에서 등록하고 켜고 끈다. 지금은 웹후크를 바꾸려면 서버 `.env`를 고치고 다시 띄워야 하고, 값이 없는 15기는 목록에 보이는데도 코드 받기가 `503`으로 끝난다.

새 API(관리자만, 문서는 새로 만드는 `docs/api/11-admin.md`):

- `GET /api/v1/admin/generations` 기수와 그 기수의 웹후크 목록
- `POST /api/v1/admin/generations` 기수 추가
- `PUT /api/v1/admin/generations/{generation}/verification` SSAFY 인증 켜기
- `DELETE /api/v1/admin/generations/{generation}/verification` SSAFY 인증 끄기
- `POST /api/v1/admin/generations/{generation}/webhooks` 웹후크 등록
- `DELETE /api/v1/admin/generations/{generation}/webhooks/{webhookId}` 웹후크 삭제
- `POST /api/v1/admin/generations/{generation}/webhooks/{webhookId}/test-messages` 시험 발송

바뀌는 API:

- `GET /api/v1/generations` ([API 명세](../api/00-common.md#get-apiv1generations)): 서버 설정 대신 DB를 읽는다. 응답에 `canVerify`를 더한다
- `POST /api/v1/ssafy-verifications` ([API 명세](../api/02-auth.md)): 웹후크를 DB에서 읽는다. 요청 · 응답 · 에러 코드는 그대로다
- `GET /api/v1/me` ([API 명세](../api/02-auth.md)): `role`을 더한다

범위 밖:

- 관리자 화면의 다른 메뉴(현황, 신고, 사용자 조치, 공지, 관심사, 질문, 새 학기). 지금처럼 목 데이터로 둔다
- 캠퍼스 · 층 목록 관리, 관리자 지정. 지금처럼 DB에서 직접 한다
- 기수 삭제. 그 기수로 가입한 계정이 있으므로 만들지 않는다. 끄면 된다
- 누가 언제 웹후크를 등록 · 삭제했는지의 기록. 서버 로그에 관리자 id와 기수만 남긴다

### 정한 것

| # | 질문 | 정한 답 | 정한 사람 |
|---|---|---|---|
| 1 | 관리자 화면에서 무엇까지 다루나 | 기수마다 웹후크 주소를 추가 · 삭제하고, 기수 단위로 SSAFY 인증을 켜고 끈다. `.env`의 웹후크 값은 없앤다. 주소는 DB에 두고 화면에는 끝 몇 글자만 보인다 | 사용자 (2026-12-08) |
| 2 | 화면은 누가 만드나 | 이 티켓에서 백엔드와 `/admin`의 "SSAFY 인증" 메뉴를 함께 만들고, 실제 서버에 붙여 눌러 본다 | 사용자 (2026-12-08) |
| 3 | 테스트 서버 `.env`의 16기 웹후크 | 옮기는 코드를 만들지 않는다. 배포 뒤 관리자 화면에서 다시 등록한다. 그때까지 테스트 서버의 16기 가입은 멈춘다 | 사용자 (2026-12-08) |
| 4 | 관리자는 누구인가 | 일반 계정의 `user.role`을 DB에서 직접 `ADMIN`으로 바꾼 사람 | 명세 11 기능 목록 1 |
| 5 | 웹후크를 쓰는 방식 | 기수마다 여러 개를 돌아가며 쓰고, 실패하면 다음 것으로 보낸다. 모두 `400`이면 성공으로 답한다 | KAN-39, `docs/api/02-auth.md` |
| 6 | 웹후크 주소를 로그에 남기나 | 남기지 않는다. 기수와 몇 번째인지만 남긴다 | KAN-39 |
| 7 | 인증을 끈 기수가 추천 친구 설정에서도 빠지나 | 가입에서만 빠진다. `GET /generations`는 등록된 기수를 모두 주고 `canVerify`를 더한다. 가입 화면은 `canVerify`가 참인 기수만, 추천 친구 설정은 모두 보여 준다 | 사용자 (2026-12-08) |
| 8 | 웹후크가 하나도 없는 기수 | 켤 수 없다(`409 GENERATION_WEBHOOK_REQUIRED`). 켜진 기수의 마지막 웹후크는 지울 수 없다(같은 코드). 먼저 끄고 지운다 | 사용자 (2026-12-08) |
| 9 | 웹후크 주소를 DB에 어떻게 두나 | 그대로 저장한다. API는 끝 4글자(`urlTail`)만 준다. 주소는 `https://`로 시작하고 500자까지. DB 백업 파일에 주소가 들어간다는 점을 운영 문서에 적는다 | 사용자 (2026-12-08) |
| 10 | 등록한 웹후크가 되는지 확인하는 법 | 웹후크마다 "시험 보내기"를 둔다. 누른 관리자 자신의 Mattermost ID로 시험 메시지가 간다. 관리자가 가입한 기수의 웹후크만 이렇게 확인할 수 있다 | 사용자 (2026-12-08) |
| 11 | 기수를 어디서 더하나 | 15 · 16기는 마이그레이션으로 넣는다(둘 다 꺼진 상태). 그 뒤는 관리자 화면에서 더한다. 기수 번호는 1 ~ 99. 기수 삭제는 만들지 않는다 | 사용자 (2026-12-08) |
| 12 | 관리자가 아닌 계정이 관리자 API를 부르면 | `403 FORBIDDEN`. 화면은 `GET /me`의 `role`을 보고 `ADMIN`이 아니면 없는 주소 화면을 보여 준다. 명세의 "없는 주소처럼 보인다"는 화면이 맡는다 | 사용자 (2026-12-08) |
| 13 | 역할을 DB에서 바꾼 뒤 | 다시 로그인해야 관리자가 된다. 역할은 로그인할 때 세션에 담는다 | 사용자 (2026-12-08) |
| 14 | 웹후크에 붙이는 이름 | 등록할 때 메모(20자까지, 예: "준환 계정")를 함께 받는다 | 사용자 (2026-12-08) |
| 15 | 명세를 바꾼다 | `docs/spec/11-admin.md`: 메뉴에 "SSAFY 인증"을 더하고 화면 절을 새로 쓴다. "DB에서 직접" 목록에서 기수 목록 관리를 뺀다(캠퍼스 · 층은 남긴다) | 사용자 (2026-12-08) |

### 테이블

영역은 `generation`이다. 문서는 `docs/db/account.md`에 절을 더한다(가입 · 인증에 딸린 값이다).

`generation`

| 칼럼 | 타입 | 제약 | 뜻 |
|---|---|---|---|
| `id` | `BIGINT` | PK | |
| `number` | `INT` | `UNIQUE` | 기수(15) |
| `verification_enabled_at` | `DATETIME(6)` | `NULL` 허용 | 값이 있으면 SSAFY 인증이 켜져 있다 |
| `created_at`, `updated_at` | `DATETIME(6)` | | |

`mattermost_webhook`

| 칼럼 | 타입 | 제약 | 뜻 |
|---|---|---|---|
| `id` | `BIGINT` | PK | |
| `generation_id` | `BIGINT` | FK `generation.id` | |
| `url` | `VARCHAR(500)` | `UNIQUE(generation_id, url)` | Incoming Webhook 주소. 비밀값이다 |
| `memo` | `VARCHAR(20)` | | 누구 계정의 웹후크인지 |
| `created_at` | `DATETIME(6)` | | 한 번 쓰면 바뀌지 않는다. 지우면 줄을 지운다 |

`user_profile.generation`은 지금처럼 숫자로 둔다(FK를 걸지 않는다).

### 만들 것

| 파일 | 내용 |
|---|---|
| `docs/spec/11-admin.md` | 메뉴와 "관리자 – SSAFY 인증" 절 |
| `docs/api/11-admin.md` (새 파일), `docs/api/README.md` | 관리자 API 7개, 관리자 권한 규칙 |
| `docs/api/00-common.md`, `docs/api/02-auth.md` | 기수 목록의 출처와 `canVerify`, 웹후크 출처, `GET /me`의 `role` |
| `docs/db/account.md` | 두 테이블 |
| `backend/.../db/migration/V<시각>__create_generation.sql` | 두 테이블, 15 · 16기 줄 |
| `generation/domain/Generation`, `MattermostWebhook`, `GenerationErrorCode` | 엔티티, 에러 코드(`GENERATION_NOT_FOUND`, `GENERATION_DUPLICATED`, `GENERATION_WEBHOOK_REQUIRED`, `MATTERMOST_WEBHOOK_NOT_FOUND`, `MATTERMOST_WEBHOOK_DUPLICATED`) |
| `generation/repository/*`, `generation/service/GenerationService`, `GenerationAdminService` | 목록 · 켜기 · 끄기 · 등록 · 삭제 |
| `generation/controller/GenerationAdminController`, `generation/dto/*` | 관리자 API |
| `auth/service/MattermostService` | 웹후크를 DB에서 읽는다. 시험 발송은 실패를 그대로 알린다(`400`을 성공으로 보지 않는다) |
| `auth/service/SsafyVerificationService`, `burrow/service/DailyRecommendationService` | 가입은 켜진 기수만, 추천은 등록된 기수 모두 |
| `global/security/SecurityConfig` | `/api/v1/admin/**`는 `ROLE_ADMIN`만 |
| `auth` 의 `GET /me` 응답 | `role` |
| `GenerationProperties`, `MattermostProperties`, `application*.yml`, `deploy/*/compose.yaml`, `deploy/*/.env.example`, `.env.example`, `deploy/set-env.sh` | 설정 `itting.generations`, `itting.mattermost.webhooks`와 환경 변수 `MATTERMOST_WEBHOOK_URLS_*`를 지운다 |
| `docs/infra/test-server.md`, `prod-server.md`, `README.md` | 웹후크는 관리자 화면에서 등록한다. 관리자 계정 만드는 법. 백업 파일에 웹후크 주소가 들어간다는 점 |
| `backend/src/test/.../support/*` | 테스트가 웹후크를 설정 대신 DB에 넣는다(기수 17 ~ 21의 실패 상황 포함) |
| `frontend/src/api/admin/*`, `frontend/src/screens/admin/Admin.tsx` | "SSAFY 인증" 메뉴: 기수별 스위치, 웹후크 목록 · 등록 · 삭제 · 시험 보내기, 기수 추가. 목과 실제 둘 다 |
| `frontend/src/api/common/*`, `screens/start/Auth.tsx`, `api/auth/*` | `canVerify`로 가입 화면의 기수를 거른다. `GET /me`의 `role`로 `/admin`을 막는다 |

### 테스트

| API | 정상 | 실패 |
|---|---|---|
| `GET /admin/generations` | 관리자 → 기수와 웹후크(`urlTail`만, 주소 전체는 없음) | 일반 계정 → `403 FORBIDDEN`, 로그인 안 함 → `401` |
| `POST /admin/generations` | 17 → `201` | 이미 있는 기수 → `409 GENERATION_DUPLICATED`, 0 → `400 INVALID_INPUT` |
| `PUT …/verification` | 웹후크 있는 기수 → 켜짐, 다시 켜도 성공 | 웹후크 없음 → `409 GENERATION_WEBHOOK_REQUIRED`, 없는 기수 → `404 GENERATION_NOT_FOUND` |
| `DELETE …/verification` | 꺼짐. 그 기수로 코드 받기 → `400 INVALID_INPUT` | 없는 기수 → `404` |
| `POST …/webhooks` | 등록 → `201`, 바로 그 웹후크로 코드가 간다(서버를 다시 띄우지 않음) | `http://` 주소 → `400`, 같은 주소 → `409 MATTERMOST_WEBHOOK_DUPLICATED` |
| `DELETE …/webhooks/{id}` | 삭제 | 켜진 기수의 마지막 → `409 GENERATION_WEBHOOK_REQUIRED`, 다른 기수의 id → `404 MATTERMOST_WEBHOOK_NOT_FOUND` |
| `POST …/test-messages` | 관리자 ID로 발송 | 웹후크가 `400` · 연결 실패 → `503 VERIFICATION_SEND_FAILED` |
| `GET /generations` | 꺼진 기수는 `canVerify: false` | — |
| `POST /ssafy-verifications` | 기존 테스트 전부(돌려 쓰기, 다음 웹후크로 넘어가기, 모두 `400`) | 꺼진 기수 → `400 INVALID_INPUT` |
| `GET /me` | `role` | — |

화면 연동: 로컬에서 실제 모드로 띄워 관리자 계정으로 15기 웹후크 등록 → 시험 보내기 → 켜기 → 가입 화면에 15기가 보이는지, 끄면 사라지는지 본다.

## 결과

### 한눈에 보기

관리자가 화면에서 웹후크를 등록하고 기수를 켜면, 그 기수가 가입 화면에 나오고 인증 코드가 그 웹후크로 나간다.

```mermaid
flowchart TD
    A["관리자 화면 /admin<br/>SSAFY 인증"] --> B{"로그인한 계정의<br/>역할이 ADMIN인가"}
    B -- "아니오" --> C["403 FORBIDDEN<br/>화면은 없는 주소"]
    B -- "예" --> D["기수 추가<br/>(꺼진 상태)"]
    D --> E["웹후크 등록<br/>주소는 DB에, 응답은 끝 4글자"]
    E --> F["시험 보내기<br/>관리자 자신의 Mattermost로"]
    F --> G{"웹후크가<br/>하나 이상 있는가"}
    G -- "아니오" --> H["409<br/>GENERATION_WEBHOOK_REQUIRED"]
    G -- "예" --> I["SSAFY 인증 켜기"]
    I --> J["GET /generations<br/>canVerify: true"]
    J --> K["가입 화면의 기수 목록에 나옴"]
    K --> L["POST /ssafy-verifications<br/>DB의 웹후크로 코드 발송"]
    I --> M["끄기"]
    M --> N["가입 화면에서 빠짐<br/>이미 가입한 사람은 그대로"]
```

새로 만든 테이블은 `generation`, `mattermost_webhook`이다. `user_profile`은 바꾸지 않았고, 기수 번호를 값으로만 갖는다(FK 없음).

```mermaid
erDiagram
    generation ||--o{ mattermost_webhook : "웹후크"
    generation {
        BIGINT id PK
        INT number UK "기수"
        DATETIME verification_enabled_at "NULL이면 꺼짐"
        DATETIME created_at
        DATETIME updated_at
    }
    mattermost_webhook {
        BIGINT id PK
        BIGINT generation_id FK
        VARCHAR url "비밀값"
        VARCHAR memo "20자까지"
        DATETIME created_at
    }
```

### 바꾼 것

| 파일 | 내용 |
|---|---|
| `backend/.../db/migration/V20261208_0947__create_generation.sql` | `generation`, `mattermost_webhook` 테이블. 15 · 16기를 꺼진 상태로 넣음 |
| `backend/.../generation/domain/` | `Generation`, `MattermostWebhook`, `GenerationErrorCode` |
| `backend/.../generation/repository/` | 두 저장소. 기수 줄을 잠그고 읽는 `findByNumberForUpdate` |
| `backend/.../generation/service/GenerationAdminService.java` | 기수 추가, 켜기 · 끄기, 웹후크 등록 · 삭제 · 시험 발송 |
| `backend/.../generation/controller/GenerationAdminController.java` | `/api/v1/admin/generations` API 7개 |
| `backend/.../generation/service/GenerationService.java` | 설정 대신 DB에서 읽음. `GenerationProperties`는 지움 |
| `backend/.../auth/service/MattermostService.java` | 웹후크를 DB에서 읽음. 시험 발송 추가 |
| `backend/.../global/security/SecurityConfig.java` | `/api/v1/admin/**`는 `ADMIN` 역할만 |
| `backend/.../auth/dto/MeResponse.java`, `MeService.java` | `GET /me`에 `role` |
| `application*.yml`, `.env.example`, `deploy/` | 기수 · 웹후크 환경 변수를 뺌 |
| `backend/src/test/.../GenerationAdminApiTests.java` 외 | 관리자 API 테스트. 테스트용 기수 · 웹후크는 `TestcontainersConfiguration`이 DB에 넣음 |
| `docs/api/11-admin.md` | 새 문서. API 7개 |
| `docs/api/00-common.md`, `02-auth.md`, `05-explore-visit.md`, `README.md` | `canVerify`, `role`, 웹후크의 출처 |
| `docs/spec/11-admin.md`, `02-auth.md` | "관리자 – SSAFY 인증" 절 |
| `docs/db/account.md`, `README.md` | 두 테이블 |
| `docs/infra/test-server.md`, `prod-server.md`, `README.md` | 환경 변수 삭제, 첫 관리자 만드는 법, 웹후크 등록 순서 |
| `frontend/src/api/admin/` | 타입, 실제 · 목 구현, 훅, 에러 문구 |
| `frontend/src/screens/admin/SsafyVerification.tsx`, `Admin.tsx` | "SSAFY 인증" 메뉴와 화면. 관리자가 아니면 없는 주소 |
| `frontend/src/api/common/`, `auth/`, `screens/start/Auth.tsx` | 가입 화면은 `canVerify`인 기수만. `MeVM.isAdmin` |

### 확인한 것

- `./gradlew build` 통과. 테스트 882개, 실패 0개
- `git merge-tree --write-tree HEAD origin/dev`: 충돌 없음
- 프론트엔드: `npx tsc --noEmit` 통과, 바꾼 파일 `eslint` 오류 0건, `npx vitest run` 723개 가운데 1개 실패. 실패한 `unsaved-guard.test.ts`는 이번에 건드리지 않은 `burrow/MyBurrow.tsx`를 Windows 경로(`burrow\MyBurrow.tsx`)로 읽어 예외 목록과 맞지 않아 나는 것으로, Windows에서만 난다
- 로컬 코드 리뷰: P0 0건, P1 0건
- 로컬에서 실제 서버로 API를 부른 결과(전용 MySQL · Redis, 가짜 Mattermost)

  | 호출 | 결과 |
  |---|---|
  | 로그인하지 않고 `GET /admin/generations` | `401 UNAUTHENTICATED` |
  | 일반 계정으로 `GET /admin/generations` | `403 FORBIDDEN` |
  | 관리자로 `GET /admin/generations` | `200`, 주소는 `urlTail`만 |
  | `POST /admin/generations` `{17}` / 다시 / `{0}` | `201` / `409 GENERATION_DUPLICATED` / `400 INVALID_INPUT` |
  | 웹후크 없는 기수 켜기 | `409 GENERATION_WEBHOOK_REQUIRED` |
  | 웹후크 등록: `http://` / 정상 / 같은 주소 | `400` / `201` / `409 MATTERMOST_WEBHOOK_DUPLICATED` |
  | 켜진 기수의 마지막 웹후크 삭제 / 끈 뒤 / 다시 | `409` / `200` / `404 MATTERMOST_WEBHOOK_NOT_FOUND` |
  | 시험 발송: 가짜 Mattermost / 닿지 않는 주소 | `200`(관리자의 ID로 도착) / `503 VERIFICATION_SEND_FAILED` |
  | 서버 로그에 웹후크 주소 | 0건 |

- 화면 연동 확인(실제 모드 프론트엔드, Playwright)

  | 화면에서 한 일 | 결과 |
  |---|---|
  | 로그인하지 않고, 또 일반 계정으로 `/admin` | 없는 주소 화면 |
  | 관리자로 `/admin` | "SSAFY 인증" 메뉴와 기수 카드 |
  | 기수 추가 18 / 한 번 더 | 카드가 생김 / "이미 있는 기수예요." |
  | 웹후크가 없는 18기의 켜기 버튼 | 눌리지 않음 |
  | 웹후크 등록(앞뒤 공백을 붙여 넣음) | 등록됨, 주소는 `····9z8y` |
  | 18기 켜기 | 켜짐, 마지막 웹후크의 삭제 버튼이 막힘 |
  | 시험 보내기: 닿지 않는 주소 / 가짜 Mattermost | "보내지 못했어요…" / "시험 메시지를 보냈어요…" |
  | 가입 3단계의 기수 목록 | 켜진 18 · 16기만 |
  | 가입 3단계에서 16기로 코드 받기 | 가짜 Mattermost에 도착 |
  | 16기를 끈 뒤 가입 3단계 | 18기만 |

### 계획과 달라진 점

- 실제 서버에 붙은 `/admin`은 "SSAFY 인증" 메뉴만 보여 준다. 나머지 메뉴(신고, 사용자 등)는 서버 API가 없어 목 데이터로만 그려지므로, 실제 화면에 섞이면 가짜 숫자가 보인다. 목 사이트에서는 전과 같이 모두 보인다.
- 새 서버에는 가입할 수 있는 기수가 없다(15 · 16기가 꺼진 채로 들어가고, 켜려면 관리자 계정이 있어야 한다). 첫 관리자를 만드는 순서를 `docs/infra/test-server.md`의 "관리자 계정과 SSAFY 인증 웹후크"에 적었다. 내 PC의 로컬 DB도 같다.
- 웹후크 주소와 메모는 앞뒤 공백을 뗀 뒤에 검사한다(복사해 붙일 때 딸려 온 공백으로 거절하지 않게).
- 시험 발송 `POST …/test-messages`는 만들어지는 것이 없어 `201`이 아닌 `200`으로 답한다.
- 프론트엔드의 기수 목록은 캐시하지 않고 화면에 들어올 때마다 다시 받는다. 관리자가 켜고 끈 것이 가입 화면에 바로 보이게 하려는 것이다.
- 관리자도 온보딩과 새 학기 선택을 마쳐야 관리자 API를 부를 수 있다(다른 API와 같은 기본 규칙).
- 테스트의 기수 · 웹후크는 설정 값 대신 `TestcontainersConfiguration`이 DB에 넣는다. 설정을 읽던 `GenerationServiceTests`는 지웠다.

### 남은 일

- 배포한 뒤 테스트 서버에서 16기 웹후크를 관리자 화면으로 다시 등록하고 켠다(그 전까지 가입이 멈춘다). 서버 `.env`의 `MATTERMOST_WEBHOOK_URLS_*`는 지운다.
- 운영 서버는 처음 띄울 때 첫 관리자를 만드는 순서를 따른다.
- 관리자 역할을 주고 빼는 화면은 없다. DB에서 바꾼다.
- `/admin`의 나머지 메뉴는 서버 API가 없다.

### 검토 순서

1. `docs/spec/11-admin.md`의 "관리자 – SSAFY 인증", `docs/api/11-admin.md`
2. `docs/db/account.md`, 마이그레이션, `generation/domain/`
3. `SecurityConfig` → `GenerationAdminController` → `GenerationAdminService` → `GenerationService` → `MattermostService`
4. `GenerationAdminApiTests`, `TestcontainersConfiguration`
5. `frontend/src/api/admin/`, `SsafyVerification.tsx`, `Admin.tsx`, `Auth.tsx`
6. `docs/infra/test-server.md`의 "관리자 계정과 SSAFY 인증 웹후크"
