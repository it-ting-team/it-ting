# KAN-78 [BE] 관심사 목록 199개로 늘리기: 이름 바꾸기 · 추가 마이그레이션

- Jira: [KAN-78](https://it-ting.atlassian.net/browse/KAN-78)
- 브랜치: `feature/be/KAN-78-interest-list-199`

## 계획

### 목표

서버의 세부 관심사를 90개에서 **199개**로 늘린다(대분류 12개는 그대로). 프론트엔드 목록(KAN-77, PR #70)은 2026-11-30에 dev에 병합됐다. 앱은 서버 관심사를 이름으로 잇기 때문에, 지금 dev는 이름이 바뀐 49개의 땅굴 가구 · 무드가 빠지는 상태다. 이 작업이 병합되어야 dev → test 배포를 할 수 있다.

- `GET /api/v1/interest-categories` ([API 명세](../api/00-common.md#get-apiv1interest-categories)): 주는 개수와 순서가 바뀐다. 주소 · 응답 모양 · 에러 코드는 그대로다

| 처리 | 개수 | 예 |
|---|---|---|
| 그대로 | 40 | 맛집탐방, 클라이밍, 영화 |
| 이름 바꿈 | 49 | 카페/커피 → 카페, 헬스/필라테스/요가 → 헬스, 액세서리/기타 → 금속공예 |
| 추가 | 110 | 커피, 디저트, 소주, 필라테스, 요가 |
| 숨김 | 1 | 기타언어 |

범위 밖:
- 관심사 최대 개수 10 → 15: 팀에서 정한 뒤 따로 한다. `sort_order` CHECK 1 ~ 10과 API의 3 ~ 10개는 그대로 둔다(KAN-78 티켓)
- 명세 `docs/spec/00-common.md` 5의 표: KAN-77에서 이미 고쳤다
- 대분류의 순서 칼럼: 대분류 12개는 바뀌지 않아 id 순이 표 순서와 같다. 더하지 않는다
- dev → test 배포: 병합 뒤 사용자가 정한다

### 정한 것

| # | 질문 | 정한 답 | 정한 사람 |
|---|---|---|---|
| 1 | 목록과 순서 | 대분류 12 · 세부 199. 이름 · 순서는 명세 00 공통 5의 표, 티켓 첨부 `interest_v3_9_server_changes.csv`와 같다 | 사용자 (2026-11-27 ~ 28, KAN-77 정한 것 1) |
| 2 | 이름이 바뀐 49개 | id는 그대로 두고 이름만 바꾼다. 이미 고른 사람의 선택(`user_interest`)이 이어진다 | KAN-78 티켓 |
| 3 | 기타언어 | 서버는 숨긴다(`deleted_at`). 줄은 지우지 않는다 | 사용자 (2026-11-28, KAN-77 정한 것 2) |
| 4 | 최대 개수 | 10개 그대로 | 사용자 (2026-11-28) |
| 5 | 새 110개의 id | 초안이 넣는 순서대로 91 ~ 200. 프론트엔드 목 서버(`frontend/src/api/mock/seedIds.ts`)가 이 번호를 쓴다 | KAN-78 티켓 댓글 (2026-11-30) |
| 6 | 병합된 마이그레이션 | `V20261123_0036`은 고치지 않고 새 마이그레이션을 더한다 | AGENTS.md |
| 7 | 대분류 안의 순서(A) | `interest.display_order SMALLINT NOT NULL` 칼럼을 더하고, 목록을 대분류 id · `display_order` · id 순으로 준다. 값은 대분류 안에서 1부터(예: 음식·음료의 맛집탐방 1, 카페 2, 디저트 3, 커피 4). 숨긴 기타언어는 999. 유일 제약은 걸지 않는다(운영자가 DB에서 순서를 바꿀 때 두 줄을 맞바꾸기 어렵다). 까닭: id 순이면 새 관심사가 대분류 맨 뒤에 붙는데(카페 2번, 커피 92번), 명세는 "목록은 아래 표를 따른다"이고 앱 화면은 서버가 준 순서대로 보여 준다 | 사용자 (2026-12-03) |
| 8 | 기타언어를 고른 사람(B) | 그 사람의 `user_interest`에서 기타언어 줄을 **지우고**, 남은 관심사의 `sort_order`를 1부터 다시 매긴다(대표 관심사였으면 다음 것이 대표). 3개보다 적어지는 사람은 그대로 둔다(다음에 관심사를 고칠 때 3개 이상 고른다). 까닭: 지우지 않으면 땅굴 · 프로필에 목록에 없는 관심사가 남고, 내 정보 수정에서 그 id를 다시 보내면 `404 INTEREST_NOT_FOUND`가 난다. 운영 데이터는 아직 없고 테스트 서버 계정만 해당한다 | 사용자 (2026-12-03) |
| 9 | 새 110개의 id(C) | `INSERT`에 id 91 ~ 200을 **직접 적는다**(초안은 자동 번호). 누군가 DB에 관심사를 직접 넣은 적이 있어도 환경마다 번호가 달라지지 않고, 번호가 이미 쓰였으면 마이그레이션이 실패해 바로 드러난다. 대분류(`V20261123_0036`)도 id를 직접 적었다 | 사용자 (2026-12-03) |

### 이번에 정할 것 (확인 부탁)

없음. A · B · C는 2026-12-03에 제안대로 정해 "정한 것" 7 ~ 9로 옮겼다.

### 만들 것

| 파일 | 내용 |
|---|---|
| `backend/src/main/resources/db/migration/V20261203_2052__expand_interest_list.sql` | ① 이름 바꿈 49개(`UPDATE … WHERE name = '지금 이름'`) ② 기타언어: `user_interest` 줄 지우기, `deleted_at` 채우기, `sort_order` 다시 매기기(B) ③ 새 110개 `INSERT`(C) ④ `display_order` 칼럼과 값(A). 티켓 첨부 초안을 바탕으로 한다 |
| `backend/src/main/java/com/itting/interest/domain/Interest.java` | `displayOrder` 필드 |
| `backend/src/main/java/com/itting/interest/repository/InterestRepository.java` | 조회를 `display_order` · id 순으로 |
| `backend/src/main/java/com/itting/interest/service/InterestService.java` | 새 조회 메서드 사용, 주석의 개수 |
| `backend/src/main/java/com/itting/interest/dto/InterestTagResponse.java`, `community/dto/PostDetailResponse.java` | Swagger 예시 이름 "러닝/마라톤" → "러닝" |
| `backend/src/test/java/com/itting/interest/InterestCategoryApiTests.java` | 개수 · 순서 · 이름 검사를 199개 목록으로 |
| `backend/src/test/java/com/itting/interest/InterestListMigrationTests.java` | 새 시험. 이 마이그레이션 직전까지만 적용한 빈 DB에 기타언어를 고른 사람을 넣고 마이그레이션을 돌려 본다 |
| `docs/db/account.md` | `interest`의 `display_order`, 세부 관심사 개수, 처음 값 설명 |
| `docs/api/00-common.md` | `GET /api/v1/interest-categories`의 개수 · 주는 순서 · 응답 예, "구현 단계로 넘기는 것"의 순서 설명 |

초안에서 확인한 것(스크립트로 대조):
- 이름 바꿈 49개의 "지금 이름"이 모두 지금 DB의 90개 안에 있다
- 바꾼 뒤 199개가 명세 표의 199개와 이름 · 대분류 · 순서까지 같다
- 이름을 차례로 바꾸는 도중에도, 새로 넣을 때도 `uk_interest_name`과 부딪히지 않는다. 가장 긴 이름은 10자다(칼럼 30자)

### 테스트

| 무엇 | 정상 | 실패 · 경계 |
|---|---|---|
| `GET /api/v1/interest-categories` | 대분류 12개, 세부 199개. 대분류별 개수 22 · 26 · 18 · 17 · 21 · 13 · 13 · 13 · 12 · 16 · 15 · 13. 음식·음료 22개가 표 순서와 같다. 스포츠가 헬스 · 필라테스 · 요가로 시작한다(id 8 · 106 · 107, id 순이 아님을 확인) | 기타언어와 옛 이름(카페/커피 등)이 목록에 없다. 로그인하지 않으면 `401 UNAUTHENTICATED`(기존) |
| 고른 사람 수 | 새 이름(러닝)으로 고른 사람 수가 나온다(기존 시험을 새 이름으로) | 아무도 고르지 않으면 0 |
| 지운 관심사 | 지운 대분류 · 세부 관심사는 빠진다(기존 시험을 새 이름으로) | |
| 마이그레이션(B) | 기타언어를 2번째로 고른 사람: 줄이 지워지고 남은 것이 1, 2, 3 …으로 다시 매겨진다. 이름이 바뀐 관심사(카페/커피)를 고른 사람: id 그대로 "카페"로 보인다 | 기타언어가 대표(1번)였던 사람: 다음 관심사가 1번이 된다. 3개만 골랐던 사람: 2개로 남는다. 기타언어를 고르지 않은 사람: 그대로 |
| 저장 | 새 관심사 id(91 ~ 200)로 온보딩이 된다 | 숨긴 기타언어 id로 저장하면 `404 INTEREST_NOT_FOUND`(기존 검사) |

끝난 뒤 확인:
- `./gradlew build`
- Swagger 호출 화면과 응답 텍스트(`api-evidence`): `GET /api/v1/interest-categories`
- 화면 연동: 로컬 백엔드 + 실제 모드 프론트엔드에서 온보딩 2의 관심사 목록(199개, 표 순서)과 땅굴 가구

## 결과

### 한눈에 보기

마이그레이션 `V20261203_2052`가 지금 있는 90개를 차례로 바꾸는 단계다.

```mermaid
flowchart TD
    A["처음 값 90개<br/>(V20261123_0036)"] --> B["① 49개는 이름만 바꿈<br/>id 그대로 (카페/커피 → 카페)"]
    B --> C{"기타언어를<br/>고른 사람이 있나"}
    C -- "예" --> D["② 그 사람의 user_interest에서<br/>기타언어 줄을 지움"]
    C -- "아니오" --> E
    D --> E["② 기타언어에 deleted_at 채움<br/>(줄은 남김)"]
    E --> F["② 빈 번호가 생긴 사람만<br/>sort_order를 1부터 다시 매김"]
    F --> G["③ 새 110개 INSERT<br/>id 91 ~ 200을 직접 적음"]
    G --> H{"91 ~ 200 가운데<br/>이미 쓴 id가 있나"}
    H -- "예" --> H1["마이그레이션 실패<br/>(서버가 뜨지 않아 바로 드러남)"]
    H -- "아니오" --> I["④ display_order 칼럼 추가<br/>대분류 안에서 1부터, 숨긴 것은 999"]
    I --> J["보이는 관심사 199개 + 숨긴 1개"]
```

`GET /api/v1/interest-categories`가 목록을 만드는 순서다. 주소와 응답 모양은 그대로이고, 세부 관심사의 순서만 바뀌었다.

```mermaid
flowchart TD
    A["GET /api/v1/interest-categories"] --> B{"로그인했나"}
    B -- "아니오" --> B1["401 UNAUTHENTICATED"]
    B -- "예" --> C["지우지 않은 대분류를 id 순으로"]
    C --> D["지우지 않은 세부 관심사를<br/>display_order, id 순으로 읽어<br/>대분류별로 묶음"]
    D --> E["세부 관심사마다 고른 사람 수"]
    E --> F["200 대분류 12개 · 세부 199개<br/>(스포츠: 헬스 8, 필라테스 106, 요가 107, 러닝 9)"]
```

바꾼 테이블은 `interest`(칼럼 `display_order` 추가, 이름 49개 변경, 110줄 추가, 1줄 숨김)와 `user_interest`(기타언어 줄 삭제, `sort_order` 다시 매김)다. `interest_category`는 읽기만 한다. 새로 만든 테이블은 없다.

```mermaid
erDiagram
    interest_category ||--o{ interest : "대분류 12개"
    interest ||--o{ user_interest : "고른 사람"
    interest_category {
        BIGINT id PK
        VARCHAR30 name UK
    }
    interest {
        BIGINT id PK "1 ~ 90 처음 값, 91 ~ 200 추가"
        BIGINT interest_category_id FK
        VARCHAR30 name UK "명세 표와 같은 글자"
        SMALLINT display_order "새 칼럼. 대분류 안에서 1부터"
        DATETIME deleted_at "기타언어만 채움"
    }
    user_interest {
        BIGINT user_id PK "FK"
        BIGINT interest_id PK "FK"
        TINYINT sort_order "1 ~ 10. 1이 대표"
    }
```

### 바꾼 것

| 파일 | 내용 |
|---|---|
| `db/migration/V20261203_2052__expand_interest_list.sql` | ① 이름 바꿈 49개 ② 기타언어: 고른 사람의 줄 삭제, `deleted_at` 채움, `sort_order` 다시 매김 ③ 새 110개(id 91 ~ 200) ④ `display_order` 칼럼(`SMALLINT NOT NULL`)과 값 |
| `interest/domain/Interest` | `displayOrder` 필드 |
| `interest/repository/InterestRepository` | `findAllByDeletedAtIsNullOrderByDisplayOrderAscIdAsc` (전에는 id 순) |
| `interest/service/InterestService` | 새 조회 메서드 사용 |
| `interest/controller/InterestCategoryController`, `interest/dto/InterestCategoryListResponse` | Swagger 설명의 "id 순"을 보여 주는 순서로 |
| `interest/dto/InterestTagResponse`, `community/dto/PostDetailResponse` | Swagger 예시 "러닝/마라톤"(id 12) → "러닝"(id 9) |
| `InterestCategoryApiTests` | 199개 목록으로 고침. 명세 표와 이름 · 순서 대조, id 순이 아님, 숨긴 것 · 옛 이름이 없음 시험 추가 |
| `InterestListMigrationTests` | 새 시험. 이 마이그레이션 직전까지 적용한 DB에 사람과 고른 관심사를 넣고 마이그레이션을 돌린다 |
| `OnboardingApiTests` | 새 관심사 id(92 · 107 · 200)로 온보딩, 숨긴 기타언어는 `404 INTEREST_NOT_FOUND` |
| `docs/db/account.md` | `interest.display_order`, 개수 199, 순서 · 숨김 설명, 처음 값 경과 |
| `docs/api/00-common.md` | `GET /api/v1/interest-categories`의 개수 · 주는 순서 · 응답 예, "구현하며 정한 것"의 순서 설명 |

### 확인한 것

- `./gradlew build` 통과. 테스트 860개(기존 852 + 새 8)
  - 목록이 명세 `docs/spec/00-common.md` 5의 표와 대분류 12개 · 세부 199개의 이름과 순서까지 같다(시험이 명세 파일을 읽어 대조한다)
  - 대분류별 개수 22 · 26 · 18 · 17 · 21 · 13 · 13 · 13 · 12 · 16 · 15 · 13. 스포츠는 헬스(8) · 필라테스(106) · 요가(107) · 러닝(9) 순이다
  - 기타언어와 옛 이름(카페/커피, 헬스/필라테스/요가, 액세서리/기타)은 목록에 없다
  - 마이그레이션: 90개 → 보이는 199개 + 숨긴 1개. 새 110개는 id 91 ~ 200. `display_order`는 대분류마다 1부터 빠짐없이 이어지고 숨긴 것만 999다
  - 마이그레이션: 이름이 바뀐 관심사(카페/커피, 헬스/필라테스/요가)를 고른 사람은 id 그대로 새 이름으로 보이고 줄의 `updated_at`도 그대로다
  - 마이그레이션: 기타언어를 2번째로 고른 사람은 1 · 2 · 3으로, 대표(1번)였던 사람은 다음 관심사가 1번이 되고 2개가 남는다. 고르지 않은 사람의 줄은 바뀌지 않는다
  - 새 관심사(커피 92, 요가 107, 그외동물 200)로 온보딩이 되고 고른 순서대로 저장된다. 숨긴 기타언어를 보내면 `404 INTEREST_NOT_FOUND`이고 아무것도 저장되지 않는다
- 초안 대조(스크립트): 티켓 첨부 초안 · CSV · 명세 표 · `V20261123_0036`을 맞춰 봤다. 이름 바꿈 49개의 옛 이름이 모두 지금 90개 안에 있고, 결과 199개가 명세 표와 같고, 이름을 차례로 바꾸는 도중과 새로 넣을 때 `uk_interest_name`과 부딪히지 않는다
- `user_interest`에는 `(user_id, sort_order)` 유일 제약이 없어(PK는 `(user_id, interest_id)`), 순서를 한 문장으로 다시 매겨도 도중에 부딪히지 않는다
- 화면 연동(2026-12-03): 빈 MySQL · Redis를 따로 띄워 이 브랜치의 백엔드와 실제 모드 프론트엔드(`origin/dev` 95f6a93 포함)로 확인했다
  - 온보딩 2: 대분류 12개를 차례로 눌러 세부 관심사 199개가 명세 표 순서대로 나온다(개수 22 · 26 · 18 · 17 · 21 · 13 · 13 · 13 · 12 · 16 · 15 · 13)
  - 카페(2) · 커피(92) · 헬스(8) · 요가(107) · 그외동물(200)을 골라 온보딩을 마쳤다. 요청의 `interestIds`가 `[2, 92, 8, 107, 200]`이고 `201`이 났으며 `user_interest`에 그 순서로 저장됐다
  - 땅굴 만들기 화면에 대표 관심사 "카페"의 무드(골목 카페)와 관심사별 가구(에스프레소 머신, 핸드드립 세트, 덤벨 타워, 요가 매트)가 나오고, 내 땅굴에 가구가 놓였다. 이름이 바뀐 것(카페, 헬스)과 새로 넣은 것(커피, 요가, 그외동물) 모두 이어진다
- `git merge-tree --write-tree HEAD origin/dev`: 충돌 없음(#71 · #72 병합 뒤의 `origin/dev` 95f6a93 위)
- 로컬 코드 리뷰: P0 0건, P1 0건. 리뷰에서 Swagger 설명에 "id 순"이 남아 있는 것을 찾아 고쳤다(계획과 달라진 점)

### 계획과 달라진 점

- 명세 표 대조 시험을 더했다(`목록이_명세_00_공통_5의_표와_이름과_순서까지_같다`). 시험이 `docs/spec/00-common.md`를 직접 읽는다. 앱이 이름으로 잇기 때문에 명세 표의 글자를 고치면 이 시험이 실패해 서버 목록도 함께 고치게 된다. CI의 백엔드 검사는 저장소 전체를 받아 `backend/`에서 돌므로 파일을 찾는다
- Swagger 예시의 이름만 고치려던 두 DTO에서 id 예시도 12 → 9로 고쳤다(러닝의 실제 id)
- `InterestCategoryController`와 `InterestCategoryListResponse`의 Swagger 설명("id 순")도 고쳤다. 계획의 "만들 것"에 없던 파일이다
- `InterestListMigrationTests`는 Testcontainers의 MySQL에 root로 붙어 DB(`interest_list_migration`)를 하나 더 만들어 쓴다. 테스트 계정은 자기 DB에만 권한이 있고, 다른 테스트가 쓰는 DB는 이미 마이그레이션이 끝나 있어서다. 시험이 끝나면 그 DB를 지운다
- `docs/db/account.md`의 `display_order` 설명을 같은 날 병합된 관리자 명세(#72, [11 관리자](../spec/11-admin.md#관리자--관심사) 관심사 3 · 4)에 맞췄다. 새 관심사는 대분류의 가장 큰 값 다음으로 붙이고, 관리자 화면은 숨기거나 순서를 바꾸지 않는다. 기타언어를 숨긴 것은 2026-11-28에 정한 것(정한 것 3)이라 그대로 했다
- 화면 연동은 사용자가 띄워 둔 컨테이너를 건드리지 않으려고 MySQL · Redis를 다른 포트로 따로 띄워서 했다

### 남은 일

- dev → test 배포: 사용자가 정한다. 배포하면 테스트 서버 DB에 이 마이그레이션이 적용된다. 테스트 서버에서 누군가 `interest`에 줄을 직접 넣어 id 91 ~ 200을 이미 썼다면 마이그레이션이 실패한다(정한 것 9). 기타언어를 고른 테스트 계정은 그 관심사가 빠지고, 3개만 골랐던 계정은 2개가 된다(정한 것 8)
- 관심사 최대 개수 10 → 15: 팀에서 정한 뒤 따로 한다(범위 밖)
- 관리자의 관심사 이름 고치기 · 추가([11 관리자](../spec/11-admin.md#관리자--관심사)): 명세는 "이름이 아니라 바뀌지 않는 코드로 가구와 잇는다"고 적었는데, 지금 앱은 이름으로 잇는다(`frontend/src/api/onboarding/interestMap.ts`). 관리자 기능을 만들 때 서버가 코드를 주도록 바꿔야 하고, 그때 명세 표 대조 시험의 기준도 다시 정한다

### 검토 순서

1. `docs/db/account.md`의 `interest`, `docs/api/00-common.md`의 `GET /api/v1/interest-categories`
2. `V20261203_2052__expand_interest_list.sql` (②의 삭제 · 다시 매기기와 ③의 id가 볼 곳이다. ①과 ④는 목록이다)
3. `Interest` → `InterestRepository` → `InterestService`
4. `InterestListMigrationTests` → `InterestCategoryApiTests` → `OnboardingApiTests`
