# KAN-99 관리자: 관심사 이름 수정 · 추가, 자기소개 질문 추가 · 수정

- Jira: [KAN-99](https://it-ting.atlassian.net/browse/KAN-99)
- 브랜치: `feature/common/KAN-99-admin-interest-question`

## 계획

### 목표

관심사와 자기소개 질문을 지금은 마이그레이션이나 DB로만 바꿀 수 있다. 관리자가 `/admin`에서 세부 관심사의 이름을 고치고 새 관심사를 더하며, 자기소개 질문을 더하고 고치게 한다([명세](../spec/11-admin.md#관리자--관심사), [자기소개 질문](../spec/11-admin.md#관리자--기능-목록) 2 ~ 4).

먼저 풀어야 하는 문제가 있다. 명세는 관심사가 "바뀌지 않는 코드"로 가구와 이어진다고 하는데, 지금 서버에는 코드가 없고 앱이 **이름으로** 잇는다(`frontend/src/api/onboarding/interestMap.ts`). 이대로 이름을 고치면 그 관심사의 가구 · 무드 · 이펙트가 사라진다. 그래서 서버에 코드를 두고 앱이 코드로 잇게 바꾼다.

- `PUT /api/v1/admin/interests/{interestId}`: 이름 고치기
- `POST /api/v1/admin/interests`: 새 관심사
- `POST /api/v1/admin/intro-questions`, `PUT /api/v1/admin/intro-questions/{introQuestionId}`: 질문 추가 · 수정
- 관심사를 돌려주는 응답에 `code`를 더한다

범위 밖:
- 관심사 · 질문을 숨기거나 지우거나 순서를 바꾸는 것: 명세가 하지 않는다고 했다
- 새 가구(3D 모델)를 만드는 것: 앱 배포로 넣는다

### 정한 것

| # | 질문 | 정한 답 | 정한 사람 |
|---|---|---|---|
| 1 | 관심사 목록 | 대분류별로 세부 관심사와 그 가구 | 명세 11 관심사 1 |
| 2 | 이름 고치기 | 세부 관심사의 이름만. 코드로 이어져 고른 사람의 관심사 · 가구 · 무드는 그대로 | 명세 11 관심사 2 |
| 3 | 새 관심사 | 대분류, 이름, 아직 관심사에 붙지 않은 가구 가운데 하나. 그 대분류의 맨 뒤에 붙는다. 가구는 앱 배포로 먼저 넣는다 | 명세 11 관심사 3 |
| 4 | 하지 않는 것 | 숨기기 · 지우기 · 순서 바꾸기 | 명세 11 관심사 4 |
| 5 | 질문 | 문구, 종류(관심사 / TMI), 관심사 질문이면 대분류. 필터, 목록, 수정. 숨기거나 지우지 않는다 | 명세 11 기능 목록 2 ~ 4 |
| 6 | 이름 길이 · 유일 | 30자, 대분류가 달라도 겹치지 않음 | `docs/db/account.md` |
| 7 | 아래 A ~ I | 제안대로 | Claude가 정함 (2026-12-08 사용자 위임: "알아서 끝까지 진행") |

### 이번에 정할 것

위임에 따라 제안대로 정하고 진행한다.

| # | 무엇 | 제안 | 까닭 |
|---|---|---|---|
| A | 코드를 어디에 두나 | `interest.code`(`VARCHAR(40)`, NOT NULL, UNIQUE). 지금 199개(와 숨긴 기타언어)는 앱의 코드(`cafe_coffee` …)를 이름으로 찾아 채운다 | 앱이 이미 이 코드로 가구 · 무드를 고른다. KAN-78의 "남은 일"과 `interestMap.ts`의 제안이 같다 |
| B | 응답 | 관심사를 주는 모든 응답(목록의 `interests[]`, 관심사 태그)에 `code`를 더한다. 앱은 코드로 잇고, 화면에는 서버가 준 이름을 보여 준다 | 이름을 고쳐도 가구가 그대로다 |
| C | 새 관심사의 "가구 고르기" | 가구는 코드로 정해진다. 관리자 화면이 앱에 들어 있는 가구 가운데 서버 관심사에 아직 없는 코드를 보여 주고, 고른 코드를 `code`로 보낸다. 서버에 가구 칼럼을 따로 두지 않는다 | 가구가 무엇인지는 앱만 안다. 관심사 하나에 가구 하나라 코드 하나면 된다. 지금은 붙지 않은 가구가 없어 화면에 "새 가구는 앱 배포로 먼저 넣어요"가 보인다 |
| D | 코드의 모양 | 영어 소문자 · 숫자 · 밑줄 1 ~ 40자. 이미 있으면 `409 INTEREST_CODE_DUPLICATED` | 앱의 코드 모양 |
| E | 이름이 겹칠 때 | `409 INTEREST_NAME_DUPLICATED`. 숨긴 관심사(기타언어)의 이름과도 겹칠 수 없다 | DB의 UNIQUE |
| F | 대분류 이름 | 고치지 않는다. 대분류는 코드를 두지 않고 지금처럼 이름 · 순서로 잇는다 | 명세의 "아직 정하지 않은 것"이고 이 티켓의 할 일에 없다 |
| G | 관리자 화면의 목록 | 새 API 없이 `GET /api/v1/interest-categories`, `GET /api/v1/intro-questions`를 쓴다 | 필요한 값(이름, 코드, 종류, 대분류)이 다 있다 |
| H | 질문 문구 길이 | 1 ~ 100자 | 지금 가장 긴 질문이 그보다 짧고, 방노트 한 줄에 보인다 |
| I | 질문의 종류 바꾸기 | 수정에서 문구 · 종류 · 대분류를 모두 바꿀 수 있다. 이미 그 질문에 답한 사람의 답은 그대로 둔다 | 명세의 수정에 제한이 없다 |

### 만들 것

| 파일 | 내용 |
|---|---|
| `db/migration/V20261208_1741__add_interest_code.sql` | `interest.code` 더하고 채우기 |
| `interest/controller/InterestAdminController.java`, `service/InterestAdminService.java`, `dto/` | 이름 고치기, 새 관심사 |
| `question/controller/IntroQuestionAdminController.java`, `service/`, `dto/` | 질문 추가 · 수정 |
| `interest/dto/*Response`, `InterestTagService` | `code` |
| `docs/api/11-admin.md`, `03-onboarding.md`, `00-common.md`, `docs/db/account.md` | API, `code`, 칼럼 |
| `frontend/src/api/onboarding/interestMap.ts` 등 | 코드로 잇기 |
| `frontend/src/screens/admin/InterestManage.tsx`, `QuestionManage.tsx` | 두 화면을 실제 서버에 |

### 테스트

| API | 정상 | 실패 |
|---|---|---|
| `PUT /admin/interests/{interestId}` | 이름이 바뀌고 코드 · 순서 · 고른 사람은 그대로 | 일반 계정 `403`, 빈 이름 · 31자 `400`, 겹치는 이름 `409`, 없는 관심사 `404` |
| `POST /admin/interests` | 그 대분류의 맨 뒤에 붙고 목록에 보임 | 겹치는 코드 · 이름 `409`, 없는 대분류 `404`, 코드 모양 `400` |
| `POST /admin/intro-questions` | 관심사 질문 · TMI 질문이 목록에 보임 | 관심사 질문인데 대분류 없음 · TMI인데 대분류 있음 `400`, 없는 대분류 `404` |
| `PUT /admin/intro-questions/{introQuestionId}` | 문구 · 종류 · 대분류가 바뀜 | 없는 질문 `404` |
| 마이그레이션 | 199개와 기타언어의 코드가 앱의 코드와 같다 | — |

## 결과
### 한눈에 보기

관심사의 이름을 고칠 때 지나가는 길이다.

```mermaid
flowchart TD
    A["PUT /admin/interests/{interestId}"] --> B{"관리자인가"}
    B -- 아니오 --> B1["403 FORBIDDEN"]
    B -- 예 --> C{"이름이 1 ~ 30자인가"}
    C -- 아니오 --> C1["400 INVALID_INPUT"]
    C -- 예 --> D{"관심사가 있는가"}
    D -- 아니오 --> D1["404 INTEREST_NOT_FOUND"]
    D -- 예 --> E{"다른 관심사가 쓰는 이름인가"}
    E -- 예 --> E1["409 INTEREST_NAME_DUPLICATED"]
    E -- 아니오 --> F["interest.name만 바꿈<br/>code · 순서 · user_interest는 그대로"]
    F --> G["200 관심사"]
```

이름을 고친 뒤에도 가구가 그대로인 까닭이다. 앱은 이름이 아니라 코드로 가구를 고른다.

```mermaid
sequenceDiagram
    participant A as 관리자
    participant S as 서버
    participant U as 사용자의 앱
    A->>S: PUT /admin/interests/9 { name: "달리기 모임" }
    S->>S: interest.name만 바꿈 (code = running 그대로)
    S-->>A: 200
    U->>S: GET /interest-categories, GET /me/burrow
    S-->>U: { id: 9, code: "running", name: "달리기 모임" }
    U->>U: code로 가구 · 무드를 고르고<br/>화면에는 name을 보여 줌
```

`interest`에 `code` 칼럼을 더했다. 다른 테이블은 읽기만 한다.

```mermaid
erDiagram
    interest_category ||--o{ interest : "세부 관심사"
    interest ||--o{ user_interest : "고른 사람"
    interest_category ||--o{ intro_question : "관심사 질문"
    interest {
        BIGINT id PK
        BIGINT interest_category_id FK
        VARCHAR code UK "새로 더함. 바뀌지 않음"
        VARCHAR name UK "관리자가 고침"
        SMALLINT display_order
    }
    intro_question {
        BIGINT id PK
        VARCHAR type "INTEREST, TMI"
        BIGINT interest_category_id FK "TMI면 NULL"
        TEXT content
    }
```

### 바꾼 것

| 무엇 | 내용 |
|---|---|
| 마이그레이션 | `V20261208_1741__add_interest_code.sql`: `interest.code`(`VARCHAR(40)`, `NOT NULL`, UNIQUE)를 더하고 200개(숨긴 기타언어 포함)를 앱의 코드로 채웠다 |
| 관심사 API 2개 | `POST /admin/interests`, `PUT /admin/interests/{interestId}`. `interest` 패키지의 `InterestAdminController` · `InterestAdminService` · `InterestCreateRequest` · `InterestRenameRequest` · `AdminInterestResponse` |
| 질문 API 2개 | `POST /admin/intro-questions`, `PUT /admin/intro-questions/{introQuestionId}`. `question` 패키지의 `IntroQuestionAdminController` · `IntroQuestionAdminService` · `IntroQuestionSaveRequest` |
| 응답의 `code` | 관심사 목록(`interests[]`)과 관심사 태그(프로필, 땅굴, 들판, 채팅, 커뮤니티 글의 겹치는 관심사)에 `code`를 더했다 |
| 문서 | `docs/api/11-admin.md`(API 4개, 영역 규칙 "관심사" · "자기소개 질문", 정한 것), `docs/api/00-common.md`(`code`), 다른 API 문서의 예시, `docs/api/README.md`, `docs/db/account.md`(`interest.code`) |
| 프론트엔드: 코드로 잇기 | `api/onboarding/interestMap.ts`와 각 영역의 매퍼가 `code`로 관심사를 찾고 서버가 준 이름을 보여 준다. `data/interests.ts`의 `learnInterest`가 받은 이름을 그 코드의 이름으로 익혀, 앱 안에서 이름으로 찾는 곳이 그대로 동작한다 |
| 프론트엔드: 화면 | `screens/admin/InterestManage.tsx`(대분류별 목록 · 가구 · 이름 고치기 · 추가), `QuestionManage.tsx`(필터 · 목록 · 추가 · 수정). 실제 모드의 `/admin`에 두 메뉴를 열었다. 옛 초안의 `Questions`와 `data/admin.ts`를 지웠다 |
| 프론트엔드: 저장 전 확인 | 공지 화면에 있던 확인(취소 · × · 배경 · ESC · 화면 이동)을 `screens/admin/discardGuard.tsx`로 옮겨 세 화면이 함께 쓴다 |

### 확인한 것

- `backend/`에서 `./gradlew build` 통과(테스트 921개, 실패 0). 새 테스트 `InterestAdminApiTests` 6개, `IntroQuestionAdminApiTests` 5개
- `frontend/`에서 `tsc --noEmit`, ESLint(오류 0) 통과. `npm test`는 `unsaved-guard.test.ts` 1개만 실패한다. Windows의 경로 구분자 때문에 이 PC에서만 실패하는 기존 문제다. 새 테스트: `admin-interest-question.test.ts` 3개(이름 고치기, 붙지 않은 가구가 없을 때, 질문 추가 · 수정), `interest-map.test.ts`에 이름을 고친 관심사 4개와 마이그레이션의 코드가 앱의 코드와 같은지 1개
- 마이그레이션: 새 DB에 적용하면 관심사 200개의 코드가 모두 채워지고 겹치지 않는다. 이름으로 찾지 못해 대체 코드(`interest_<id>`)가 들어간 줄은 0개다
- 화면 연동: 내 전용 MySQL · Redis와 `app.jar`, 실제 모드 프론트엔드로 확인했다
  - `/admin`에 "관심사", "자기소개 질문 관리" 메뉴가 보임
  - 관심사: 대분류 12개, 199줄이 이름 · 가구 · 코드 · 고른 사람 수로 보임. "러닝"을 이미 있는 "헬스"로 고치면 "이미 있는 관심사 이름이에요", "달리기 모임"으로 고치면 목록의 이름만 바뀌고 가구(러닝화) · 코드(`running`) · 고른 사람(1명)은 그대로
  - "+ 관심사 추가"는 붙지 않은 가구가 없어 "새 가구는 앱 배포로 먼저 넣어요"가 보임
  - 질문: 40개와 비율(관심사 60% · TMI 40%)이 보임. 관심사 질문을 더하고, TMI로 바꾸면 대분류 칸이 사라지고 "—"로 저장됨. 필터가 동작함. ESC는 한 번 더 묻고 "계속 쓰기"는 창을 그대로 둠
  - 그 관심사를 고른 사용자의 땅굴: 관심사 칩이 "달리기 모임"으로 보이고 가구가 그대로 놓임. `GET /me/burrow`가 `code: "running"`, `name: "달리기 모임"`을 줌
- 로컬 코드 리뷰: P0 0건, P1 0건. 하나를 미리 고쳤다: 같은 이름 · 코드의 요청이 동시에 오면 겹침 검사를 함께 통과한 뒤 DB의 UNIQUE에 걸려 `500`이 났다. 그때도 `409`로 답한다
- Codex 리뷰 P1 1건 고침: 이름을 다른 관심사의 코드와 같은 글자(`coffee`)로 고치면, 앱이 그 글자를 코드로 먼저 읽어 러닝을 고른 사람의 방에 커피 가구가 놓였다. 서버가 그런 이름을 `409 INTEREST_NAME_DUPLICATED`로 받지 않는다(새 코드가 어느 이름과 같은 글자인 것도 `409 INTEREST_CODE_DUPLICATED`). 같은 글자가 코드와 이름 둘을 가리키는 일이 없어져 앱의 찾기가 어긋나지 않는다. 테스트를 더했다
- Codex 재리뷰 P1 4건 고침(모두 프론트엔드, 테스트 추가)
  - 서버가 준 코드가 앱에 없는데 이름이 앱의 다른 관심사와 같으면 그 관심사로 이었다. 코드가 있으면 코드만 보고, 앱에 없는 코드의 이름은 앱의 관심사와 끊는다
  - 내 정보 수정을 열어 둔 사이 관리자가 이름을 고치고 그 이름을 다른 관심사에 주면, 이름으로 다시 찾아 다른 관심사가 저장됐다. 전부터 골라 둔 관심사는 화면을 열 때의 서버 id로 저장한다
  - 목 서버: 있던 질문을 고친 뒤 질문을 더하면 id가 겹쳐 다른 질문을 덮어썼다. id를 다른 목 id와 같은 곳에서 받는다
  - 목 서버: 관리자가 더한 질문에 답을 저장하면 `404`였다. 답변 저장 검사와 내 땅굴의 Q&A가 질문 목록과 같은 값을 본다
- Codex 세 번째 리뷰 P1 3건 고침(모두 프론트엔드, 테스트 추가)
  - 저장돼 있던 id를 이름으로 찾을 때 물려받은 속성까지 읽어, 이름이 `constructor` 같은 글자면 잘못된 값을 보냈다. 자기 속성만 본다
  - 내 정보 수정의 초안이 옛 이름을 들고 있으면 고르기 화면이 그 관심사를 안 고른 것으로 보여, 새 이름으로 또 고르면 같은 id가 두 번 갔다. 고르기 화면을 열기 전에 지금 이름으로 맞춘다
  - 목 서버: 관리자가 더한 관심사를 골라 저장하면 `404`였다. 저장 검사와 관심사 태그가 관심사 목록과 같은 값을 본다

### 계획과 달라진 점

- "이번에 정할 것" A ~ I는 사용자 위임(2026-12-08)에 따라 Claude가 제안대로 정했다.
- 앱 안에서는 지금도 관심사를 이름으로 들고 다닌다(저장된 값, 화면 사이의 값). 이것을 모두 코드로 바꾸지 않고, 서버가 준 이름을 그 코드의 이름으로 익혀 두는 방식(`learnInterest`)으로 했다. 바꾸는 곳이 적고 결과가 같다.
- 관리자 화면 세 곳이 같은 저장 전 확인을 쓰도록 `discardGuard.tsx`로 모았다. 계획에 없던 정리다.
- 이름과 코드가 서로도 겹칠 수 없다는 규칙을 더했다(Codex 리뷰). 계획에는 이름끼리, 코드끼리만 있었다.
- 관심사를 더하고 고친 응답으로 `id`, `interestCategoryId`, `code`, `name`, `displayOrder`를 준다. 계획에는 응답 모양을 적지 않았다.

### 남은 일

- 앱 안에서는 관심사를 지금도 이름으로 들고 다닌다. 실제 서버에는 id로 저장해 어긋나지 않지만, 목 모드에서 관리자가 두 관심사의 이름을 서로 바꿔 쓰면 목 사용자 저장소의 관심사가 다른 관심사로 바뀐다(Codex 네 번째 리뷰 P1). 사용자 결정(2026-12-08)으로 이 PR에서 고치지 않고 [KAN-108](https://it-ting.atlassian.net/browse/KAN-108)로 뗐다.
- 3D 장면의 가구에 붙는 화면 낭독용 이름처럼 앱의 표(`TAG_TREE`)에서 이름을 읽는 곳은 고친 뒤에도 옛 이름이다. 눈에 보이는 칩과 목록은 새 이름이다.
- 새 관심사는 지금 더할 수 없다. 앱에 든 가구 199개가 모두 관심사에 붙어 있다. 새 가구를 앱에 넣는 배포가 먼저다.
- 대분류 이름을 고치는 것은 명세가 정하지 않아 만들지 않았다.
- 관리자가 이름을 고친 직후에도 다른 사용자의 열려 있는 화면은 다시 받기 전까지 옛 이름을 보여 준다. 가구와 저장은 코드 · id로 하므로 어긋나지 않는다.

### 검토 순서

1. `docs/api/11-admin.md`의 "관심사" · "자기소개 질문" 규칙과 API 4개, `docs/api/00-common.md`의 `code`
2. `V20261208_1741__add_interest_code.sql`
3. `interest/service/InterestAdminService.java`, `question/service/IntroQuestionAdminService.java`
4. `InterestAdminApiTests.java`, `IntroQuestionAdminApiTests.java`
5. `frontend/src/api/onboarding/interestMap.ts`, `data/interests.ts`의 `learnInterest`
6. `frontend/src/screens/admin/InterestManage.tsx`, `QuestionManage.tsx`, `discardGuard.tsx`
