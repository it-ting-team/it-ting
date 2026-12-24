# 계정 · 프로필 · 관심사 · 질문

계정, 프로필, 관심사, 자기소개 질문과 답변, 관통 프로젝트 링크, 가입할 수 있는 기수와 SSAFY 인증 웹후크를 저장한다. 계정(`user`)과 프로필(`user_profile`)은 테이블을 나눈다. 명세는 [02 로그인 · 회원가입](../spec/02-auth.md), [03 온보딩](../spec/03-onboarding.md), [04 내 땅굴](../spec/04-my-burrow.md), [10 설정 · 계정](../spec/10-settings.md), [11 운영 · 관리자](../spec/11-admin.md)다. 이름 규칙과 공통 칼럼은 [README](README.md)를 따른다.

```mermaid
erDiagram
    user ||--o{ user_suspension : "정지 기록"
    user ||--o{ profile_image_removal : "프로필 사진 지운 기록"
    user ||--o{ admin_role_history : "관리자 역할을 주고 뺀 기록"
    user ||--o| user_withdrawal : "탈퇴 기록"
    user ||--o| user_profile : "프로필"
    campus_floor ||--o{ user_profile : "프로필의 캠퍼스-층"
    interest_category ||--o{ interest : "세부 관심사"
    user ||--o{ user_interest : "3~10개, 순서 있음"
    interest ||--o{ user_interest : ""
    interest_category |o--o{ intro_question : "관심사 질문의 대분류"
    user ||--o{ user_answer : "질문 3개의 답변"
    intro_question ||--o{ user_answer : ""
    user ||--o{ user_project_link : "관통 프로젝트 링크, 순서 있음"
    generation ||--o{ mattermost_webhook : "SSAFY 인증 코드를 보내는 웹후크"
```

## 가입은 마쳐야 저장하고 온보딩은 다시 시작하기

### 기존 설계

이메일 가입은 비밀번호를 설정할 때, Google 가입은 첫 Google 로그인 때 `user`를 만든다. `ssafy_verified_at`과 `onboarded_at`으로 다음 화면을 판단한다. `user_profile`은 SSAFY 인증 때 만들고, 닉네임과 두더지 아이템은 온보딩 첫 단계에서 채우도록 되어 있었다.

### 문제와 재현 조건

가입 도중(SSAFY 인증을 마치기 전)에 나가면 남는 것 없이 처음부터 다시 가입해야 한다. 이메일 가입 2단계에서 계정을 만들면 SSAFY 인증을 하지 않은 반쪽 계정이 남고, 그 이메일로 다시 가입할 수 없다. SSAFY 인증까지 마친 뒤 온보딩에서 닉네임·관심사·답변을 고르다 나가면, 다음 로그인에서는 빈 온보딩 1단계로 시작해야 한다. 중간 입력을 프로필에 즉시 기록하면 이전 값이 다시 보이거나 미완료 닉네임이 중복 검사를 막을 수 있다.

### 원인

계정을 만드는 시점이 가입을 마치는 시점보다 빨랐고, 온보딩 중 화면 입력값의 저장 시점이 구분되어 있지 않았다.

### 해결 방법

| 시점 | DB 변경 |
| --- | --- |
| 이메일 인증, 비밀번호 입력, 첫 Google 로그인 | 없음. 가입에 필요한 값은 임시 저장소의 가입 진행 기록에 둔다([인증 코드 · 가입 진행 기록](#인증-코드--비밀번호-재설정-링크-db에-두지-않는다)) |
| SSAFY 인증과 필수 동의 완료 | `user`(로그인 수단, `mattermost_id`, `ssafy_verified_at`, `terms_agreed_at`)와 `user_profile`(기수·캠퍼스-층)을 한 트랜잭션에서 생성 |
| 온보딩 진행 중 | 단계 간 이동에 필요한 닉네임·아이템·관심사·답변은 현재 화면 흐름에서만 유지 |
| 온보딩 4에서 관심사 확정 | `user_profile`의 닉네임과 아이템, `user_interest`, `user_answer`, `burrow`, 해당 학기 `burrow_entrance`를 저장하고 `user.onboarded_at` 갱신 |

최종 확정은 한 트랜잭션으로 처리한다. 계정 행을 잠근 뒤 완료 여부를 다시 확인하고, 닉네임 중복은 기존 UNIQUE로 검사한다. 닉네임 충돌이나 입구 생성 실패 시 모두 롤백한다. 확정 요청을 재시도하면 이미 완료된 땅굴을 반환한다. 인증을 마쳤어도 `onboarded_at`이 없으면 일반 서비스 화면과 공개 프로필 조회 대상에서 제외한다.

미완료 데이터를 이미 저장한 환경이라면 `onboarded_at IS NULL`인 계정의 온보딩 입력만 식별해 정리한다. SSAFY 인증으로 확정된 기수·캠퍼스-층과 로그인 수단은 보존한다.

### 검증 결과

설계 검토에서 확인했다. 실행 검증에서는 아래 결과를 확인한다.

| 시나리오 | 기대 결과 |
| --- | --- |
| 이메일 인증과 비밀번호 입력 후 이탈 | 계정이 없다. 로그인되지 않고, 같은 이메일로 회원가입 1부터 다시 가입할 수 있다 |
| 첫 Google 로그인 후 SSAFY 인증 전 이탈 | 계정이 없다. 다시 Google로 들어오면 회원가입 3으로 진입 |
| SSAFY 인증 후 온보딩 중 이탈하고 다시 로그인 | 빈 온보딩 1단계로 진입. 인증 당시 소속은 유지 |
| 땅굴 미리보기에서 이전 단계로 이동 | 현재 온보딩 흐름에서 고른 입력은 유지 |
| 닉네임 충돌 또는 땅굴 입구 생성 실패 | 최종 입력 전체 롤백. `onboarded_at`은 비어 있음 |
| 최종 확정 요청 중복 제출 | 계정당 땅굴 1개, 땅굴당 입구 1개 |

## 탈퇴 후 같은 Mattermost 계정으로 다시 가입하기

### 기존 설계

탈퇴 시 `user`를 `WITHDRAWN`으로 바꾸고 로그인 정보와 Mattermost 식별자를 비운다. `user_profile`은 삭제하고 남겨야 하는 콘텐츠는 기존 `user.id`를 참조한다.

### 문제와 재현 조건

탈퇴한 사람이 같은 Mattermost 계정으로 다시 가입할 수 있어야 한다. 기존 `user.id`를 되살리면 이전 계정의 글이나 채팅 기록도 새 계정의 활동으로 나타난다. 탈퇴자가 받은 방명록은 땅굴과 함께 삭제하고, 쓴 방명록은 남겨야 한다.

### 원인

Mattermost 인증 정보와 콘텐츠가 참조하는 서비스 내부 계정 ID의 수명이 다르다.

### 해결 방법

`A2`, `G5`의 회원 식별 구조를 유지한다. 탈퇴 트랜잭션에서 `status`를 `WITHDRAWN`으로 바꾸고 `user_withdrawal`에 탈퇴 사유와 시각을 한 줄 남긴 뒤 `email`, `password_hash`, `google_sub`, `google_email`, `mattermost_id`를 NULL로 바꾼다. 프로필·땅굴과 의존 관계를 정리한다. 받은 방명록은 삭제하고 쓴 방명록은 남기며, 범위는 [들판 · 땅굴](burrow.md)에 정의한다.

재가입 시 현재 인증 가능한 계정에 대한 `mattermost_id` UNIQUE 규칙을 적용한다. 인증이 끝난 새 계정은 별도의 `user.id`를 사용한다. 과거 커뮤니티 글·댓글, 남은 방명록 글, 채팅 메시지, 지난 모임 기록은 기존 탈퇴 계정을 계속 가리킨다.

### 검증 결과

설계 검토에서 확인했다. 실행 시에는 탈퇴 후 동일한 Mattermost 식별자로 새 계정에서 인증할 수 있고, 탈퇴 전 콘텐츠에는 ‘탈퇴한 사용자’가 유지되는지 확인한다. 동일 식별자에 대한 인증 두 건을 동시에 확정하는 경우에는 한 계정만 식별자를 가져야 한다.

## 계정 영역 테이블 구조

계정 영역의 9개 테이블을 상세 검토할 수 있도록 정리했다. `미정`은 기존 설계나 서비스 명세에서 구체화되지 않은 타입 또는 제약이다.

### `user`

로그인 수단, SSAFY 인증, 온보딩 완료와 탈퇴 상태를 관리하는 계정이다.

| 컬럼 이름 | 타입 | 외래키·기본키 | NULL 허용 여부·UNIQUE 여부·도메인 범위 | 설명 |
| --- | --- | --- | --- | --- |
| `id` | `BIGINT` | PK | `NOT NULL`, PK로 유일 | 자동 증가. 다른 테이블이 참조하는 계정 ID |
| `email` | `VARCHAR(254)` | — | `NULL` 허용, `UNIQUE` | 이메일로 가입한 계정의 로그인 이메일 |
| `password_hash` | `VARCHAR(100)` | — | `NULL` 허용, 개별 UNIQUE 없음 | 이메일 로그인 비밀번호의 BCrypt 해시. Google로만 가입한 계정에서는 비어 있음 |
| `google_sub` | `VARCHAR(255)` | — | `NULL` 허용, `UNIQUE` | Google 로그인 또는 연동에 사용하는 Google 계정 식별자 |
| `google_email` | `VARCHAR(254)` | — | `NULL` 허용, 개별 UNIQUE 없음, 인덱스 `idx_user_google_email` | 연동된 Google 이메일. 설정의 연동 상태 화면에 표시. 이메일 가입 · 이메일 로그인이 같은 주소의 Google 계정을 찾을 때도 쓴다 |
| `mattermost_id` | `VARCHAR(64)` | — | `NULL` 허용, `UNIQUE` | SSAFY 인증을 완료한 계정의 Mattermost 식별자 |
| `ssafy_verified_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | SSAFY 인증을 마친 시각. 계정을 만들 때 넣는다 |
| `terms_agreed_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 필수 약관과 개인정보 수집·이용에 모두 동의한 시각. 계정을 만들 때 넣는다 |
| `onboarded_at` | `DATETIME` | — | `NULL` 허용, 개별 UNIQUE 없음 | 온보딩 마지막 단계에서 관심사를 확정한 시각 |
| `role` | `ENUM` | — | `NOT NULL`, 개별 UNIQUE 없음, `USER` / `ADMIN` | 서비스 사용자 또는 관리자 역할 |
| `status` | `ENUM` | — | `NOT NULL`, 개별 UNIQUE 없음, `ACTIVE` / `WITHDRAWN` | 계정 상태. 온보딩을 마쳤는지는 `onboarded_at`으로 판단 |
| `created_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 계정이 생성된 시각 |
| `updated_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 계정 정보가 마지막으로 갱신된 시각 |

이메일 가입과 Google 가입 모두 SSAFY 인증과 필수 동의를 마칠 때 계정 행을 생성한다. 이메일 길이는 이메일 주소의 최대 길이(254자)를 따른다. 이메일은 DB의 정렬 규칙(`utf8mb4_0900_ai_ci`)에 따라 대소문자를 가리지 않고 비교한다. 마이그레이션은 `V3__create_user.sql`이다. `google_email`의 인덱스(UNIQUE 아님)는 `V20261209_1358__add_user_google_email_index.sql`이 더했다(hotfix-v1 2). 그 전의 가입 진행 값은 임시 저장소에 두며, 가입 도중에 나가면 계정이 남지 않는다. 재로그인 시 온보딩 완료 시각에 따라 다음 화면을 정한다.

탈퇴하면 계정 ID를 남기고 로그인·인증 식별 정보를 비운다. 탈퇴한 시각과 사유는 [`user_withdrawal`](#user_withdrawal)에 따로 남긴다. 남는 글·댓글·쓴 방명록 글·채팅 메시지·지난 모임 기록은 기존 ID를 참조한다. 탈퇴자가 받은 방명록은 삭제하며, 재가입하면 새 계정 ID를 사용한다.

관리자 권한은 DB에서 직접 설정한다. 탈퇴한 사용자는 화면에서 "탈퇴한 사용자"와 기본 두더지로 보여준다. 받은 방명록은 탈퇴 시 삭제하고, 쓴 방명록을 포함한 보존 콘텐츠는 기존 계정 ID를 가리킨다.

### `user_withdrawal`

탈퇴 기록이다. 탈퇴한 계정과 사유, 시각을 한 곳에 모아 본다.

| 컬럼 이름 | 타입 | 외래키·기본키 | NULL 허용 여부·UNIQUE 여부·도메인 범위 | 설명 |
| --- | --- | --- | --- | --- |
| `id` | `BIGINT` | PK | `NOT NULL`, PK로 유일 | 자동 증가. 탈퇴 기록 ID |
| `user_id` | `BIGINT` | FK → `user.id` | `NOT NULL`, `UNIQUE` | 탈퇴한 계정 |
| `reason` | `ENUM` | — | `NULL` 허용, 개별 UNIQUE 없음, `NOT_USING`(자주 쓰지 않아요), `COURSE_ENDED`(SSAFY 과정이 끝났어요), `NO_MATCH`(맞는 사람이나 모임을 찾지 못했어요), `INCONVENIENT`(쓰기 불편해요), `UNPLEASANT`(불쾌한 일을 겪었어요), `ETC`(기타) | 사용자가 선택한 탈퇴 사유. 2026-12-10부터 API가 필수로 받는다. 그 전에 쌓인 줄은 비어 있을 수 있어 칼럼은 `NULL` 허용으로 둔다 |
| `reason_detail` | `VARCHAR(200)` | — | `NULL` 허용, 개별 UNIQUE 없음, 1 ~ 200자 | “기타”에 적은 글(앞뒤 공백을 뺌). `reason`이 `ETC`일 때만 채운다 |
| `created_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 탈퇴한 시각 |

다시 가입하면 새 계정 ID를 쓰므로 계정 하나에 탈퇴 기록은 하나다. `user.status`는 로그인과 조회에서 탈퇴한 계정을 바로 거르려고 그대로 둔다. 한 번 쓰고 바꾸지 않는 기록이라 `updated_at`과 `deleted_at`은 두지 않는다. 사유의 코드는 [API 명세](../api/10-settings.md#post-apiv1mewithdraw)를 쓰며 정했다. 화면의 글은 프론트엔드가 갖는다.

### `user_profile`

다른 사용자에게 표시하는 프로필이다. 계정당 프로필은 0~1개다. SSAFY 인증을 마쳐 계정을 만들 때 함께 생성하고, 탈퇴하면 삭제한다.

| 컬럼 이름 | 타입 | 외래키·기본키 | NULL 허용 여부·UNIQUE 여부·도메인 범위 | 설명 |
| --- | --- | --- | --- | --- |
| `user_id` | `BIGINT` | PK, FK → `user.id` | `NOT NULL`, PK로 유일 | 프로필 소유자의 계정 ID |
| `nickname` | `VARCHAR(12)` | — | `NULL` 허용, `UNIQUE`, 최대 12자 | 온보딩에서 입력하고 최종 확정 시 저장하는 닉네임 |
| `generation` | `SMALLINT` | — | `NOT NULL`, 개별 UNIQUE 없음 | SSAFY 인증에 사용한 기수(`generation.number`와 같은 값). FK는 걸지 않는다. 내 정보 수정에서 변경할 수 없음 |
| `campus_floor_id` | `BIGINT` | FK → `campus_floor.id` | `NOT NULL`, 개별 UNIQUE 없음 | 프로필 소속의 기준이 되는 캠퍼스·층 |
| `intro` | `VARCHAR(150)` | — | `NULL` 허용, 개별 UNIQUE 없음, 최대 150자 | 선택 자기소개 |
| `profile_image_url` | `VARCHAR(500)` | — | `NULL` 허용, 개별 UNIQUE 없음 | 선택 프로필 사진의 주소. 올리지 않으면 비움. `profile_image_id`가 가리키는 사진의 주소와 늘 같다(사용자 표시가 조인 없이 읽는다) |
| `profile_image_id` | `BIGINT` | FK → [`uploaded_image.id`](community.md#uploaded_image) | `NULL` 허용, UNIQUE | 프로필 사진으로 쓰는 올린 사진. 사진 하나는 프로필 하나에만 쓴다(KAN-113) |
| `mole_head` | `VARCHAR(30)` | — | `NULL` 허용, 개별 UNIQUE 없음, 머리 부위 아이템 코드 | 두더지 머리 아이템. NULL은 미착용 |
| `mole_face` | `VARCHAR(30)` | — | `NULL` 허용, 개별 UNIQUE 없음, 얼굴 부위 아이템 코드 | 두더지 얼굴 아이템. NULL은 미착용 |
| `mole_neck` | `VARCHAR(30)` | — | `NULL` 허용, 개별 UNIQUE 없음, 목 부위 아이템 코드 | 두더지 목 아이템. NULL은 미착용 |
| `mole_hand` | `VARCHAR(30)` | — | `NULL` 허용, 개별 UNIQUE 없음, 손 부위 아이템 코드 | 두더지 손 아이템. NULL은 미착용 |
| `created_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 행이 만들어진 시각 |
| `updated_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 프로필 정보가 마지막으로 갱신된 시각 |

SSAFY 인증이 완료되면 기수와 캠퍼스·층을 저장한다. 프로필 사진은 내 정보 수정에서 올린 사진(`uploaded_image`)을 `profile_image_id`로 가리키고, 그 주소를 `profile_image_url`에 함께 둔다. 사진을 바꾸거나 없애면, 탈퇴하면, 관리자가 지우면 옛 사진의 `uploaded_image` 줄과 파일을 바로 지운다(KAN-113). 닉네임은 온보딩 미완료 단계에서 NULL을 허용하며, 온보딩 완료에는 닉네임이 필요하다. 닉네임은 앞뒤 공백을 지운 뒤 한글 · 영어 · 숫자로 1 ~ 12자이고, UNIQUE는 DB 정렬 규칙대로 영어 대소문자를 가리지 않는다([온보딩 API](../api/03-onboarding.md#닉네임-규칙), KAN-44). 두더지 선택도 온보딩 최종 확정 시 반영한다.

- 남의 땅굴, 글 작성자, 프로필 팝업처럼 다른 사람을 보여줄 때 로그인 값은 노출하지 않고 프로필을 읽는다.
- 실명과 반은 받지 않는다. 프로필 사진은 선택이고, 올리지 않아도 두더지로 표시한다. 땅굴은 `burrow`([들판 · 땅굴](burrow.md))에 따로 있다.

### `user_suspension`

계정 정지 기간과 관리자의 정지·해제 조치를 기록한다.

| 컬럼 이름 | 타입 | 외래키·기본키 | NULL 허용 여부·UNIQUE 여부·도메인 범위 | 설명 |
| --- | --- | --- | --- | --- |
| `id` | `BIGINT` | PK | `NOT NULL`, PK로 유일 | 자동 증가. 정지 기록 ID |
| `user_id` | `BIGINT` | FK → `user.id` | `NOT NULL`, 개별 UNIQUE 없음 | 정지 대상 계정 |
| `reason` | `VARCHAR(200)` | — | `NOT NULL`, 개별 UNIQUE 없음 | 정지 사유. 정지된 사용자의 로그인 안내에 표시. 관리자가 고른 사유(`스팸·홍보` 등 여섯 가지) 또는 `고른 사유: 덧붙인 글`(덧붙인 글은 100자까지)을 글로 저장한다([관리자 API](../api/11-admin.md#사용자-조치), KAN-97) |
| `starts_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 정지 시작 시각 |
| `ends_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 정지 종료 시각 |
| `imposed_by` | `BIGINT` | FK → `user.id` | `NOT NULL`, 개별 UNIQUE 없음(신규 기록) | 정지를 등록한 관리자 계정 |
| `lifted_at` | `DATETIME` | — | `NULL` 허용, 개별 UNIQUE 없음 | 관리자가 수동으로 해제한 시각 |
| `lifted_by` | `BIGINT` | FK → `user.id` | `NULL` 허용, 개별 UNIQUE 없음 | 수동 해제한 관리자 계정 |
| `lift_reason` | `TEXT` | — | `NULL` 허용, 개별 UNIQUE 없음 | 수동 해제 사유 |
| `created_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 정지 조치를 등록한 시각 |
| `updated_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 행이 마지막으로 바뀐 시각 |

정지 기간은 늘 7일이다(`ends_at` = `starts_at` + 7일). 수동 해제 시 `lifted_at`, `lifted_by`, `lift_reason`(200자까지)을 함께 채운다. 기간 만료 여부는 `ends_at`에서 판단한다. 관리자를 알 수 없는 기존 정지 기록을 이관하는 경우의 예외는 [커뮤니티 · 신고](community.md)의 조치 이력 설계를 따른다.

### `profile_image_removal`

관리자가 프로필 사진을 지운 기록이다(KAN-113). 지우지 않는다. 사진 파일과 주소는 남기지 않는다.

| 컬럼 이름 | 타입 | 외래키·기본키 | NULL 허용 여부·UNIQUE 여부·도메인 범위 | 설명 |
| --- | --- | --- | --- | --- |
| `id` | `BIGINT` | PK | `NOT NULL`, PK로 유일 | 자동 증가 |
| `user_id` | `BIGINT` | FK → `user.id` | `NOT NULL`, 개별 UNIQUE 없음 | 사진이 지워진 계정 |
| `reason` | `VARCHAR(200)` | — | `NOT NULL`, 개별 UNIQUE 없음 | 지운 사유. 1 ~ 200자 |
| `removed_by` | `BIGINT` | FK → `user.id` | `NOT NULL`, 개별 UNIQUE 없음 | 지운 관리자 계정 |
| `created_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 지운 시각 |

인덱스는 `(user_id, id)`다. 사용자 조치 화면이 그 사람의 기록을 최근 것부터 읽는다.

### `admin_role_history`

관리자 역할을 주고 뺀 기록이다. 관리자 화면의 "운영자" 메뉴에서 지정하거나 뺄 때 한 줄이 생긴다([관리자 API](../api/11-admin.md#운영자), KAN-112). 지우지 않는다.

| 컬럼 이름 | 타입 | 외래키·기본키 | NULL 허용 여부·UNIQUE 여부·도메인 범위 | 설명 |
| --- | --- | --- | --- | --- |
| `id` | `BIGINT` | PK | `NOT NULL`, PK로 유일 | 자동 증가 |
| `user_id` | `BIGINT` | FK → `user.id` | `NOT NULL`, 개별 UNIQUE 없음 | 역할이 바뀐 계정 |
| `action` | `ENUM('GRANTED', 'REVOKED')` | — | `NOT NULL` | `GRANTED` 운영자로 지정, `REVOKED` 운영자에서 뺌 |
| `actor_id` | `BIGINT` | FK → `user.id` | `NOT NULL`, 개별 UNIQUE 없음 | 바꾼 운영자 계정 |
| `created_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 바꾼 시각 |

- 인덱스 `(user_id, id)`: 한 계정의 가장 최근 기록을 찾는다.
- 지금 운영자인지는 이 테이블이 아니라 `user.role`이 기준이다. DB에서 `user.role`을 직접 바꾼 것(첫 운영자)은 이 테이블에 남지 않는다. 목록의 "지정한 사람 · 지정한 날"은 그 계정의 가장 최근 기록이 `GRANTED`일 때만 보여 준다.
- 사유는 저장하지 않는다.

### `user_visit`

접속한 날을 남긴다. 로그인한 계정이 그 날(한국 시간) 처음 API를 부를 때 한 줄이 생긴다. 관리자 현황의 "오늘 · 이번 주 방문자"를 세는 데 쓴다([관리자 API](../api/11-admin.md#현황), KAN-100).

| 컬럼 이름 | 타입 | 외래키·기본키 | NULL 허용 여부·UNIQUE 여부·도메인 범위 | 설명 |
| --- | --- | --- | --- | --- |
| `id` | `BIGINT` | PK | `NOT NULL`, PK로 유일 | 자동 증가 |
| `user_id` | `BIGINT` | FK → `user.id`(`ON DELETE CASCADE`) | `NOT NULL`, `(user_id, visited_on)` UNIQUE | 접속한 계정 |
| `visited_on` | `DATE` | — | `NOT NULL`, `(user_id, visited_on)` UNIQUE | 접속한 날. 한국 시간의 날짜다 |
| `created_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 그 날 처음 접속한 시각 |

- 한 계정에 하루 한 줄이다. 몇 번 접속했는지, 무엇을 봤는지는 남기지 않는다.
- 요청마다 DB를 쓰지 않게 Redis에 "오늘 적음" 표시를 둔다(`itting:visit:<날짜>:<계정 id>`, 25시간). 표시가 사라져도 UNIQUE가 한 줄로 지킨다.
- 날짜로 세므로 `visited_on`에 인덱스를 둔다. 탈퇴해도 지우지 않는다(계정 id와 날짜뿐이다). 계정에 딸린 기록이라 `user` 줄을 지우면 함께 지워지게 했다. 서비스는 `user` 줄을 지우지 않으므로(탈퇴는 상태만 바꾼다) 테스트의 정리에서만 일어난다.
- 엔티티를 두지 않고 SQL로 넣고 센다.

### `interest_category`

관심사 대분류 목록이다. [00 공통](../spec/00-common.md) 5의 대분류 12개(세부 관심사 200개는 `interest`)를 운영자가 관리한다.

| 컬럼 이름 | 타입 | 외래키·기본키 | NULL 허용 여부·UNIQUE 여부·도메인 범위 | 설명 |
| --- | --- | --- | --- | --- |
| `id` | `BIGINT` | PK | `NOT NULL`, PK로 유일 | 자동 증가. 관심사 대분류 ID |
| `name` | `VARCHAR(20)` | — | `NOT NULL`, UNIQUE | 대분류 표시 이름. 이모지(아이콘)는 넣지 않는다(프론트엔드가 갖는다) |
| `created_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 행이 만들어진 시각 |
| `updated_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 행이 마지막으로 바뀐 시각 |
| `deleted_at` | `DATETIME` | — | `NULL` 허용, 개별 UNIQUE 없음 | 삭제한 시각. NULL이면 삭제되지 않음 |

대분류는 운영자가 DB에서 직접 관리한다(관리 화면 없음). 세부 관심사는 관리자가 `/admin`에서 이름을 고치고 새로 더한다([11 운영 · 관리자](../api/11-admin.md#관심사)). 대분류는 커뮤니티 글의 태그와 관심사 질문의 연결에 쓴다.

### `interest`

사용자가 선택하는 세부 관심사 목록이다.

| 컬럼 이름 | 타입 | 외래키·기본키 | NULL 허용 여부·UNIQUE 여부·도메인 범위 | 설명 |
| --- | --- | --- | --- | --- |
| `id` | `BIGINT` | PK | `NOT NULL`, PK로 유일 | 자동 증가. 세부 관심사 ID |
| `interest_category_id` | `BIGINT` | FK → `interest_category.id` | `NOT NULL`, 개별 UNIQUE 없음 | 세부 관심사가 속한 대분류 |
| `code` | `VARCHAR(40)` | — | `NOT NULL`, UNIQUE, 영어 소문자 · 숫자 · 밑줄 | 바뀌지 않는 코드(`cafe_coffee` …). 앱이 이 코드로 가구 · 무드를 잇는다. 만든 뒤에는 바꾸지 않는다(KAN-99) |
| `name` | `VARCHAR(30)` | — | `NOT NULL`, UNIQUE(대분류가 달라도 겹치지 않음) | 세부 관심사 표시 이름. 관리자가 고칠 수 있다. 처음 값은 [00 공통](../spec/00-common.md) 5의 표와 같다 |
| `display_order` | `SMALLINT` | — | `NOT NULL`, 개별 UNIQUE 없음, 대분류 안에서 `1`부터 | 대분류 안에서 보여 주는 순서. [00 공통](../spec/00-common.md) 5의 표 순서와 같다. 숨긴 관심사는 `999` |
| `created_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 행이 만들어진 시각 |
| `updated_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 행이 마지막으로 바뀐 시각 |
| `deleted_at` | `DATETIME` | — | `NULL` 허용, 개별 UNIQUE 없음 | 삭제한 시각. NULL이면 삭제되지 않음 |

세부 관심사는 땅굴 가구와 겹치는 관심사를 표시하는 데 사용한다. 가구는 세부 관심사마다 하나로 정해져 있고, 어느 코드에 어느 가구인지는 프론트엔드가 갖는다. KAN-99 마이그레이션이 `code`를 더하고, 그때 있던 200개(숨긴 기타언어 포함)를 앱이 쓰던 코드로 이름을 찾아 채웠다. 새 관심사는 관리자가 고른 가구의 코드로 만들고 그 대분류의 맨 뒤(`display_order`가 가장 큰 값 + 1)에 붙는다.

목록은 대분류 id, 그 안에서는 `display_order`, 같으면 id 순으로 준다. id 순서는 넣은 순서일 뿐이라 화면 순서와 다르다. `display_order`에는 유일 제약이 없다. 개발자가 DB에서 순서를 고칠 때 두 줄의 값을 맞바꿀 수 있게 하려는 것이다. 새 관심사는 그 대분류의 가장 큰 값 다음으로 붙인다([11 관리자](../spec/11-admin.md#관리자--관심사) 관심사 3). 관리자 화면에서는 관심사를 숨기거나 지우거나 순서를 바꾸지 않는다(관심사 4). 숨긴 관심사는 KAN-78 마이그레이션이 숨긴 기타언어 하나이고, 줄은 지우지 않고 `deleted_at`만 채웠다.

### `user_interest`

사용자가 고른 세부 관심사와 선택 순서를 저장한다.

| 컬럼 이름 | 타입 | 외래키·기본키 | NULL 허용 여부·UNIQUE 여부·도메인 범위 | 설명 |
| --- | --- | --- | --- | --- |
| `user_id` | `BIGINT` | 복합 PK, FK → `user.id` | `NOT NULL`, 개별 UNIQUE 없음 | 관심사를 고른 사용자 |
| `interest_id` | `BIGINT` | 복합 PK, FK → `interest.id` | `NOT NULL`, 개별 UNIQUE 없음 | 선택한 세부 관심사 |
| `sort_order` | `TINYINT` | — | `NOT NULL`, 개별 UNIQUE 없음, `1`–`10`(CHECK), `1`이 대표 관심사 | 사용자마다 관심사를 고른 순서. 이 값으로 선택 목록을 정렬 |
| `created_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 행이 만들어진 시각 |
| `updated_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 행이 마지막으로 바뀐 시각 |

복합 기본키는 `PK(user_id, interest_id)`다. 사용자 한 명은 관심사를 3~10개 고른다. 선택하지 않게 된 관심사의 행은 지운다. 가구는 관심사마다 하나로 정해져 있어 사용자가 고르지 않으므로 저장하지 않는다.

### `intro_question`

운영자가 추가·수정하는 자기소개 질문 목록이다.

| 컬럼 이름 | 타입 | 외래키·기본키 | NULL 허용 여부·UNIQUE 여부·도메인 범위 | 설명 |
| --- | --- | --- | --- | --- |
| `id` | `BIGINT` | PK | `NOT NULL`, PK로 유일 | 자동 증가. 질문 ID |
| `type` | `ENUM` | — | `NOT NULL`, 개별 UNIQUE 없음, `INTEREST` / `TMI` | 관심사 질문 또는 TMI 질문 |
| `interest_category_id` | `BIGINT` | FK → `interest_category.id` | `NULL` 허용, 개별 UNIQUE 없음, `INTEREST`일 때 필수 | 관심사 질문에 연결된 대분류. TMI는 비워 둠 |
| `content` | `TEXT` | — | `NOT NULL`, 개별 UNIQUE 없음 | 사용자에게 표시할 질문 문구. 관리자가 더하고 고치며 API가 100자까지 받는다(KAN-99) |
| `created_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 질문이 생성된 시각 |
| `updated_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 행이 마지막으로 바뀐 시각 |

관리자가 질문을 추가·수정하며, 숨기거나 지우지 않는다. `type`과 `interest_category_id`의 짝(`INTEREST`면 대분류 필수, `TMI`면 비움)은 CHECK 제약으로 지킨다(KAN-43).

처음 값: 대분류 12개는 [00 공통](../spec/00-common.md) 5의 표 순서대로 넣어 id 순이 표 순서와 같다(KAN-43 마이그레이션). 세부 관심사는 KAN-43이 90개를 넣었고, KAN-78 마이그레이션이 199개로 늘렸다. 49개는 id를 둔 채 이름만 바꿨고(예: 카페/커피 → 카페), 기타언어 1개는 숨기면서 고른 사람의 `user_interest` 줄을 지우고 남은 `sort_order`를 1부터 다시 매겼으며, 110개는 id 91 ~ 200으로 더했다. KAN-144 마이그레이션이 음악·댄스에 발라드(`ballad`)를 K-POP 바로 다음 순서로 더해 200개가 됐다(그 뒤 관심사의 `display_order`는 한 칸씩 밀었다. 관리자가 같은 이름이나 코드를 먼저 더했으면 건너뛴다). 그래서 세부 관심사는 id 순이 표 순서와 다르고, 표 순서는 `display_order`에 있다. 자기소개 질문은 명세에 문구가 없어 초안 40개(대분류마다 관심사 질문 2개 = 24개, TMI 16개)를 넣었다. 문구는 [작업 기록](../work/KAN-43.md#부록-자기소개-질문-초안)에 있고, 바꿀 때는 새 마이그레이션으로 고친다.

### `user_answer`

사용자가 자기소개용으로 선택한 질문과 각 자리의 답변을 기록한다.

| 컬럼 이름 | 타입 | 외래키·기본키 | NULL 허용 여부·UNIQUE 여부·도메인 범위 | 설명 |
| --- | --- | --- | --- | --- |
| `user_id` | `BIGINT` | 복합 PK, FK → `user.id` | `NOT NULL`, 개별 UNIQUE 없음 | 질문에 답한 사용자 |
| `slot` | `TINYINT` | 복합 PK | `NOT NULL`, 개별 UNIQUE 없음, `1`, `2`, `3`만 허용 | 자기소개에서 질문과 답변이 보이는 자리 |
| `intro_question_id` | `BIGINT` | FK → `intro_question.id` | `NOT NULL`, 개별 UNIQUE 없음 | 선택한 자기소개 질문 |
| `answer` | `VARCHAR(50)` | — | `NOT NULL`, 개별 UNIQUE 없음, 1~50자 | 선택 질문에 작성한 답변 |
| `created_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 행이 만들어진 시각 |
| `updated_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 행이 마지막으로 바뀐 시각 |

복합 기본키 `PK(user_id, slot)`는 같은 사용자의 자리 중복을 막는다. 복합 UNIQUE `UNIQUE(user_id, intro_question_id)`는 같은 사용자가 한 질문을 여러 자리에 고르는 것을 막는다. `slot`의 1 ~ 3과 답변의 1 ~ 50자는 CHECK 제약으로 지킨다(KAN-44). 답변의 최소 길이는 처음에 10자였고 KAN-132에서 1자로 낮췄다(`V20261211_1128__relax_user_answer_length.sql`).

온보딩 최종 확정 시 서로 다른 질문 3개와 각 답변을 저장한다. 질문을 다시 고르면 같은 자리의 질문 ID와 답변을 갱신한다.

### `user_project_link`

땅굴에 올린 SSAFY 관통 프로젝트 링크다. 한 줄이 링크 하나다. 내 땅굴, 남의 땅굴, 탐색의 방노트에 보인다(KAN-168).

| 컬럼 이름 | 타입 | 외래키·기본키 | NULL 허용 여부·UNIQUE 여부·도메인 범위 | 설명 |
| --- | --- | --- | --- | --- |
| `id` | `BIGINT` | PK | `NOT NULL`, 자동 증가 | 프로젝트 링크 ID |
| `user_id` | `BIGINT` | FK → `user.id` | `NOT NULL`, 개별 UNIQUE 없음 | 링크를 올린 사용자 |
| `title` | `VARCHAR(30)` | — | `NOT NULL`, 개별 UNIQUE 없음, 1 ~ 30자 | 제목 |
| `summary` | `VARCHAR(60)` | — | `NULL` 허용, 개별 UNIQUE 없음, 최대 60자 | 한 줄 소개. 쓰지 않았으면 NULL |
| `url` | `VARCHAR(500)` | — | `NOT NULL`, 개별 UNIQUE 없음, `http://`나 `https://`로 시작 | 주소. 같은 주소를 두 번 올릴 수 있다 |
| `sort_order` | `SMALLINT` | — | `NOT NULL`, 개별 UNIQUE 없음, 1부터 | 보이는 순서 |
| `created_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 행이 만들어진 시각 |
| `updated_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 행이 마지막으로 바뀐 시각 |

- 내 정보 수정의 "저장하기"가 목록 전체를 저장한다. 남은 줄은 고치고, 빠진 줄은 지우고, 새 줄을 만든 뒤 `sort_order`를 보낸 순서로 맞춘다([내 땅굴 API](../api/04-my-burrow.md#patch-apiv1meprofile)).
- 한 사람의 목록을 순서대로 읽으므로 `(user_id, sort_order)`에 인덱스를 둔다. 순서를 바꾸는 도중에 번호가 잠깐 겹치므로 UNIQUE는 걸지 않는다. 같은 사람의 저장은 프로필 행을 잠가 차례로 처리한다.
- 한 사람에 30개까지다. 개수, 최소 길이, 주소의 모양은 DB 제약이 아니라 API가 지킨다.
- 지울 때는 줄을 지운다. 탈퇴하면 그 사람의 줄을 모두 지운다.

### `generation`

기수다. 회원가입과 추천 친구 설정의 기수 목록이 이 테이블에서 나온다. 관리자가 화면에서 더하고 SSAFY 인증을 켜고 끈다([운영 · 관리자 API](../api/11-admin.md)). 지우지 않는다.

| 컬럼 이름 | 타입 | 외래키·기본키 | NULL 허용 여부·UNIQUE 여부·도메인 범위 | 설명 |
| --- | --- | --- | --- | --- |
| `id` | `BIGINT` | PK | `NOT NULL`, 자동 증가 | 기수 줄의 ID |
| `number` | `INT` | — | `NOT NULL`, `UNIQUE`, 1 ~ 99 | 기수(15). API가 주고받는 값은 이 번호다 |
| `verification_enabled_at` | `DATETIME` | — | `NULL` 허용, 개별 UNIQUE 없음 | SSAFY 인증을 켠 시각. 값이 있으면 이 기수로 가입할 수 있고, 비어 있으면 가입 화면의 목록에서 빠진다 |
| `created_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 행이 만들어진 시각 |
| `updated_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 마지막으로 켜거나 끈 시각 |

- `user_profile.generation`은 이 테이블을 FK로 가리키지 않고 기수 번호를 그대로 갖는다. 기수는 지우지 않으므로 어긋나지 않는다.
- SSAFY 인증이 켜진 기수에는 웹후크가 하나 이상 있어야 한다. 이 규칙은 DB 제약이 아니라 관리자 API가 지킨다(기수 줄을 잠그고 확인한다).
- 처음 값 15 · 16은 마이그레이션으로 넣었고 둘 다 꺼져 있다(2026-12-08, KAN-95).

### `mattermost_webhook`

기수마다의 Mattermost Incoming Webhook이다. SSAFY 인증 코드와 모임 · 대화 요청 알림([알림 API](../api/09-notification.md#mattermost로도-보내는-알림))을 DM으로 보내는 데 쓴다. 한 기수에 여러 개를 두면 등록한 순서(`id`)로 돌아가며 쓴다.

| 컬럼 이름 | 타입 | 외래키·기본키 | NULL 허용 여부·UNIQUE 여부·도메인 범위 | 설명 |
| --- | --- | --- | --- | --- |
| `id` | `BIGINT` | PK | `NOT NULL`, 자동 증가 | 웹후크 ID |
| `generation_id` | `BIGINT` | FK → `generation.id` | `NOT NULL`, (`generation_id`, `url`) `UNIQUE` | 이 웹후크를 쓰는 기수 |
| `url` | `VARCHAR(500)` | — | `NOT NULL`, (`generation_id`, `url`) `UNIQUE`, `https://`로 시작 | 웹후크 주소. **비밀값이다** |
| `memo` | `VARCHAR(20)` | — | `NOT NULL`, 개별 UNIQUE 없음, 1 ~ 20자 | 누구 계정에서 만든 웹후크인지 알아보는 메모 |
| `created_at` | `DATETIME` | — | `NOT NULL`, 개별 UNIQUE 없음 | 등록한 시각 |

- `url`은 그대로(평문) 저장한다. 주소를 아는 사람은 그 웹후크를 만든 팀원 이름으로 DM을 보낼 수 있으므로 API 응답과 로그에는 내보내지 않는다(응답에는 끝 4글자만). DB 덤프와 백업에는 들어간다.
- 한 번 쓰면 바꾸지 않아 `updated_at`이 없다. 지우면 줄을 바로 지워 `deleted_at`도 없다.

## 인증 코드 · 비밀번호 재설정 링크 (DB에 두지 않는다)

잠깐 쓰고 버리는 값이라 MySQL이 아니라 임시 저장소(Redis)에 둔다. 만료 시간이 지나면 저절로 사라진다.

| 값 | 무엇을 기억하나 | 만료 |
|---|---|---|
| 이메일 인증 코드 | 숫자 6자리 코드, 만료 시각, 틀린 횟수(키는 소문자로 바꾼 이메일, `itting:email-code:<이메일>`). 마지막으로 보낸 시각은 따로 둔다(`itting:email-code-sent:<이메일>`) | 5분. 5번 틀리면 지운다. 보낸 시각은 60초(재전송 간격) |
| 가입 진행 기록 | 가입 방법, 인증한 이메일 또는 Google 식별자와 Google 이메일. 가입 쿠키로 찾는다(`itting:signup:<토큰>`) | 1시간. 계정을 만들면 지운다([로그인 · 회원가입 API](../api/02-auth.md#가입-진행)) |
| SSAFY(Mattermost) 인증 코드 | 가입 진행 기록 안에 Mattermost ID, 기수, 숫자 6자리 코드, 만료 시각, 틀린 횟수, 마지막으로 보낸 시각 | 코드는 5분, 5번 틀리면 지운다. 재전송 간격 60초 |
| 비밀번호 재설정 링크 | 계정, 만료 시각(`itting:password-reset:<링크 값>`). 계정마다 마지막 링크(`itting:password-reset-user:<계정 id>`), 입력한 이메일마다(`itting:password-reset-sent:<이메일>`)와 계정마다(`itting:password-reset-sent-user:<계정 id>`) 마지막으로 요청한 시각 | 30분. 한 번 쓰면 지운다. 다시 보내면 이전 링크를 지운다. 요청 간격 60초(입력 이메일과 계정 둘 다) |
| 맡아 둔 닉네임 | 닉네임마다 맡은 계정(`itting:nickname-hold:<소문자로 바꾼 닉네임>`), 계정마다 맡은 닉네임(`itting:nickname-hold-user:<계정 id>`) | 5분. 닉네임을 저장하거나 다른 닉네임을 확인하면 지운다([온보딩 API](../api/03-onboarding.md#닉네임-맡아-두기)) |

## 저장하지 않는 것

### 계산해서 내려주는 값

| 값 | 무엇에서 계산하나 |
|---|---|
| 대표 관심사 | `user_interest`에서 `sort_order`가 1인 것 |
| 땅굴 무드(벽 · 바닥) | 대표 관심사가 속한 `interest_category`. 벽지는 주인이 직접 골랐으면 `burrow.wallpaper`가 먼저다([들판 · 땅굴](burrow.md#burrow)) |
| 땅굴 이름("닉네임의 땅굴"), 관심사 가구 수 | `user_profile.nickname`, `user_interest` 줄 수 |
| 가입 방법(이메일 / Google로만), Google 연동 상태 | `password_hash`, `google_sub`가 있는지 |
| 지금 정지 중인지, 정지 안내의 남은 기간 | `user_suspension`의 기간과 `lifted_at` |
| 로그인 뒤 갈 곳(온보딩 / 새 학기 안내 / 내 땅굴) | `onboarded_at`, 땅굴의 `burrow_entrance`가 이번 학기 들판에 있는지([들판 · 땅굴](burrow.md)) |
| 온보딩 2 세부 관심사 칩의 고른 사람 수 | 관심사별 `user_interest` 줄 수 |
| 겹치는 관심사 | 두 사람의 `user_interest` |
| 인증 코드의 남은 시간 | 임시 저장소(Redis)에 남은 만료 시간 |

### 프론트엔드가 관리하는 것

- 두더지와 아이템 그림, 관심사마다 하나로 정해진 가구와 그 그림, 방 안의 자리, 무드별 벽 · 바닥 그림과 벽지 그림(고른 벽지의 코드만 `burrow.wallpaper`에 저장), 분야 아이콘과 한 줄 안내
- 견본 방(팀이 만들어 둔 예시 방)의 내용 전체, 비로그인이 구경한 방 수
- 온보딩 진행 표시, 글자 수 표시, 안내 문구

### 추가로 저장하지 않는 것

- 온보딩 미완료 입력의 로그인 간 복원 데이터. 같은 온보딩 흐름 안에서 화면 상태로 유지한다.
- 가입 경로와 로그인 후 이동 화면. 인증 수단과 `onboarded_at`에서 판단한다.
- 가입을 마치지 않은 사람의 입력. 계정을 만들기 전에는 DB에 아무것도 두지 않는다.
- 이전 계정과 새 계정의 연결. 과거 기록은 기존 `user.id`로 표시한다.

## 같은 이메일의 Google 계정과 이메일 계정

hotfix-v1 2(2026-12-09)에서 정했다. Google 로그인은 그대로 `google_sub`로만 계정을 찾고, 이메일이 같아도 **자동으로 묶지 않는다**. 대신 안내한다.

- 이메일 가입: 인증 코드를 요청할 때와 계정을 만들 때 `user.google_email`에 같은 주소가 있으면 막는다(`EMAIL_GOOGLE_ACCOUNT`). 같은 사람의 계정이 둘 생기지 않게 한다.
- 이메일 로그인: `user.email`로 찾은 계정이 없고 `user.google_email`에 같은 주소가 있으면 Google로 로그인하게 알린다(`LOGIN_GOOGLE_ACCOUNT`).
- Google 로그인: 처음 쓰는 Google 계정인데 그 이메일이 어떤 계정의 `user.email`과 같으면 가입을 시작하지 않고 로그인 화면으로 보낸다(`GOOGLE_EMAIL_ACCOUNT_EXISTS`). 그 계정에 Google을 붙이려면 이메일로 로그인한 뒤 설정에서 연동한다.
- 비교는 칼럼의 정렬 규칙(`utf8mb4_0900_ai_ci`)으로 대소문자를 가리지 않는다. 탈퇴한 계정은 두 이메일을 비워 두므로 걸리지 않는다.

## 명세에 없어 구현 단계로 넘기는 것

아래 항목은 [명세의 보류한 결정](../spec/open-issues.md)과 함께 검토한다.

- 내 정보 수정에서 관심사를 넣고 뺄 때의 순서 규칙, 뺀 관심사에 딸린 질문 · 답변의 처리(남은 검토 항목 44)
