# 내 땅굴 API

내 땅굴과 내 정보를 보고, 두더지 · 땅굴 벽지 · 내 정보를 바꾸고, 방명록을 읽고 지우는 일을 다룬다. 규칙은 [API 공통 규칙](../api-convention.md)을 따른다.

- 명세: [04 내 땅굴](../spec/04-my-burrow.md)
- DB 설계: [계정 · 프로필 · 관심사 · 질문](../db/account.md), [들판 · 땅굴](../db/burrow.md)

## 목록

이 영역의 API는 모두 온보딩을 마친 계정만 부를 수 있다([로그인 · 회원가입 API](02-auth.md#온보딩을-마치지-않은-계정)). 새 학기가 열린 뒤 이번 학기의 캠퍼스 · 층을 아직 고르지 않은 계정도 부를 수 없다. 고르기 전에는 `403`과 `NEW_TERM_INCOMPLETE`로 답한다([로그인 · 회원가입 API](02-auth.md#새-학기를-고르지-않은-계정)).

| 메서드 | 주소 | 하는 일 | 로그인 | 명세의 화면 · 항목 |
|---|---|---|---|---|
| `GET` | `/api/v1/me/burrow` | 내 땅굴과 내 정보를 준다 | 필요 | 내 땅굴 2 ~ 4, 6 ~ 8 |
| `GET` | `/api/v1/me/burrow/today-visitors` | 오늘 내 땅굴에 다녀간 사람 수를 준다. 내 땅굴의 "방문자수" 배지 | 필요 | [오늘 방문자 수](../spec/04-my-burrow.md#오늘-방문자-수) |
| `PATCH` | `/api/v1/me/mole` | 두더지 아이템을 바꾼다 | 필요 | 꾸미기 모드 · 두더지 탭 4 |
| `PATCH` | `/api/v1/me/burrow` | 땅굴 벽지를 바꾼다 | 필요 | 꾸미기 모드 · 벽지 탭 4 |
| `PATCH` | `/api/v1/me/profile` | 내 정보를 바꾼다 | 필요 | 내 정보 수정 1 ~ 6 |
| `GET` | `/api/v1/burrows/{burrowId}/guestbook-entries` | 땅굴의 방명록 글 목록을 준다 | 필요 | 방명록 전체 보기 1, 2, 4, 05 방문자 뷰 · 방명록 2 |
| `DELETE` | `/api/v1/guestbook-entries/{guestbookEntryId}` | 방명록 글을 지운다 | 필요 | 방명록 삭제 확인 2, 05 방문자 뷰 · 방명록 3 |

방명록 API 둘은 땅굴 주인과 방문자가 함께 쓴다. 방명록을 쓰는 API는 [05 탐색 · 방문](README.md)에서 다룬다.

## 화면마다 부르는 API

| 화면 | 부르는 때 | API | API 없이 프론트엔드가 하는 것 |
|---|---|---|---|
| 땅굴 메인 – 내 땅굴 | 화면을 열 때 | `GET /api/v1/me/burrow`, `GET /api/v1/me/notifications?category=BURROW`, `GET /api/v1/me/burrow/today-visitors` | 가구와 땅굴 무드, 가구의 말풍선, 우체통의 깃발과 편지(안 읽은 새 방명록 알림), 내 정보 카드 접기와 "방노트" 버튼, 꾸미기 안내 말풍선 |
| 방명록 전체 보기 | 열 때, 페이지 번호를 누를 때 | `GET /api/v1/burrows/{burrowId}/guestbook-entries` | 시간 표기, 글이 없을 때의 문구 |
| 방명록 전체 보기 | 열 때, 열려 있는 동안 새 방명록 알림이 올 때 | 안 읽은 `GUESTBOOK_ENTRY_CREATED`마다 `POST /api/v1/notifications/{notificationId}/read` | 닫으면 우체통 끄기 |
| 방명록 삭제 확인 | "삭제" | `DELETE /api/v1/guestbook-entries/{guestbookEntryId}` | 확인 문구, 완료 토스트 |
| 꾸미기 모드 · 두더지 탭 | "저장하기"(두더지를 바꿨을 때) | `PATCH /api/v1/me/mole` | 아이템 목록과 그림, 저장하기 전에 땅굴 안 두더지에 바로 보여 주기, 저장 전 취소 확인 |
| 꾸미기 모드 · 벽지 탭 | "저장하기"(벽지를 바꿨을 때) | `PATCH /api/v1/me/burrow` | 벽지 목록과 견본 그림, "자동"일 때의 벽지, 저장하기 전에 땅굴 벽에 바로 보여 주기, 저장 전 취소 확인 |
| 내 정보 수정 | 열 때 | [`GET /api/v1/campuses`](00-common.md#get-apiv1campuses) | 지금 값은 내 땅굴을 열 때 받은 것을 쓴다 |
| 내 정보 수정 | 닉네임을 바꿨을 때 | [`POST /api/v1/nicknames/check`](03-onboarding.md#post-apiv1nicknamescheck) | 글자 수 표시 |
| 내 정보 수정 · 질문 다시 고르기 | 질문 목록을 열 때 | [`GET /api/v1/intro-questions`](00-common.md#get-apiv1intro-questions) | 추천 · 관심사 · TMI 필터, 고른 자리의 질문을 바꾸고 답변 칸 비우기 |
| 내 정보 수정 · 관심사 고르기 | 화면을 열 때 | [`GET /api/v1/interest-categories`](00-common.md#get-apiv1interest-categories) | 고른 관심사와 순서, 3 ~ 10개 제한, "고르기 완료"로 칩에 반영, 저장 전 취소 확인 |
| 내 정보 수정 | "저장하기" | `PATCH /api/v1/me/profile` | 관통 프로젝트의 추가 · 수정 · 삭제 · 순서 바꾸기(저장하기 전까지 화면 상태), 글자 수 표시와 주소 검사, 저장한 뒤 내 정보 카드로 돌아가기 |

방명록 글의 "신고"는 [`POST /api/v1/reports`](08-community.md#post-apiv1reports)에 `targetType`을 `GUESTBOOK`으로 보낸다.

`GET /api/v1/me/burrow/today-visitors`의 `count`는 내 땅굴의 "방문자수 N명" 배지에 쓴다. 누르면 뜨는 "방문자수는 매일 초기화됩니다"는 API 없이 프론트엔드가 띄운다(KAN-141).

## 영역 규칙

### 내 땅굴을 그리는 값

- 가구와 땅굴 무드는 저장하지도 주지도 않는다. 프론트엔드가 `interests`로 그린다. 가구는 관심사마다 하나이고, 무드는 첫 번째 관심사(대표 관심사)의 `interestCategoryId`로 정한다([온보딩 API](03-onboarding.md#가구와-땅굴-무드)).
- 벽지만 다르다. 주인이 꾸미기 모드에서 직접 고른 벽지는 `burrow.wallpaper`에 코드로 저장하고 `wallpaper`로 준다(KAN-161). 고르지 않았으면 `null`이고, 프론트엔드가 지금처럼 대표 관심사로 그린다. 고른 뒤에는 대표 관심사를 바꿔도 그 값 그대로다. 코드와 검사는 [벽지 코드](#벽지-코드)를 따른다.
- 우체통의 깃발은 `guestbookCount`가 아니라 안 읽은 새 방명록 알림으로 올린다. 프론트엔드가 [알림 목록](09-notification.md#get-apiv1menotifications)을 `category=BURROW`로 받아 안 읽은 `GUESTBOOK_ENTRY_CREATED`가 있으면 올리고, 방명록 전체 보기를 열면 그 알림들을 [읽음](09-notification.md#post-apiv1notificationsnotificationidread)으로 바꾼다. 새 글은 실시간 소식 `NOTIFICATION_UNREAD_CHANGED`로 바로 반영한다(명세 04 내 땅굴 8).
- 단골은 숫자(`regularCount`)만 준다. 누가 단골로 담았는지는 주지 않는다.

### 저장하는 단위

저장은 화면마다 API를 따로 둔다. 한 API는 한 화면의 값만 받는다.

| 화면 | API | 받는 값 |
|---|---|---|
| 꾸미기 모드 · 두더지 탭의 "저장하기" | `PATCH /api/v1/me/mole` | 두더지 아이템 네 부위 |
| 꾸미기 모드 · 벽지 탭의 "저장하기" | `PATCH /api/v1/me/burrow` | `wallpaper` |
| 내 정보 수정의 "저장하기" | `PATCH /api/v1/me/profile` | `nickname`, `campusFloorId`, `interestIds`, `answers`, `intro`, `profileImageId`(선택), `projects`(선택) |

- 방을 꾸미는 값 가운데 저장하는 것은 벽지뿐이다. 가구와 색은 관심사로 정해져 있어 사용자가 고르지 않는다([내 땅굴을 그리는 값](#내-땅굴을-그리는-값)).
- 꾸미기 모드의 "저장하기"는 하나지만 API는 둘이다. 두더지는 프로필(`user_profile`)의 값이고 벽지는 땅굴(`burrow`)의 값이기 때문이다. 프론트엔드는 바뀐 값의 API만 부르고, 둘 다 바뀌었으면 두더지, 벽지 순서로 부른다. 하나가 실패하면 꾸미기 모드에 남고, 먼저 성공한 쪽은 저장된 채로 둔다.
- 세 API 모두 표에 "선택"이라고 적은 것을 빼고 받는 값을 전부 필수로 받는다. 바꾸지 않은 값도 지금 값을 담아 보내고, 하나라도 빠지면 `400`과 `INVALID_INPUT`이다. 보낸 것만 바꾸는 방식은 쓰지 않는다.
- 프로필 사진(`profileImageId`)은 다르다. 키를 보내지 않으면 사진을 그대로 두고, `null`을 보내면 사진을 없앤다. 사진 파일은 [`POST /api/v1/images`](08-community.md#post-apiv1images)로 먼저 올린다(KAN-113).
- 관통 프로젝트 링크(`projects`)도 키를 보내지 않으면 그대로 둔다. 보내면 목록 전체로 바꾼다. 빈 목록은 모두 지우기이고, `null`은 `400`과 `INVALID_INPUT`이다(KAN-168).
- 화면이 값을 모두 갖고 있으므로 다 받는다. 빠뜨린 값이 조용히 지나가지 않고 바로 드러난다.
- 관심사 고르기의 "고르기 완료"와 질문 다시 고르기는 저장이 아니다. 프론트엔드의 화면 상태만 바뀌고, 내 정보 수정의 "저장하기"에서 한 번에 저장한다.
- 내 정보를 저장하면 응답으로 바뀐 내 땅굴 전체를, 두더지를 저장하면 저장한 두더지 아이템을, 벽지를 저장하면 저장한 벽지 코드를 준다. 프론트엔드는 다시 조회하지 않고 이 값으로 화면을 바꾼다.

### 벽지 코드

- 벽지의 목록과 그림은 프론트엔드에 있다. 서버는 고른 벽지의 코드만 저장한다. 벽지 테이블은 없다.
- 코드는 영어 대문자, 숫자, 밑줄로 30자 이하다(예: `WALLPAPER_02_STARS`). 두더지 아이템 코드와 모양이 같다([온보딩 API](03-onboarding.md#두더지-아이템)).
- 서버는 코드의 모양만 검사한다. 어떤 벽지가 있는지는 보지 않는다. 벽지를 더하거나 뺄 때 프론트엔드만 바꾸면 된다.
- 프론트엔드는 모르는 코드를 `null`처럼 다룬다. 고르지 않은 것으로 보고 대표 관심사로 그린다.
- `null`은 "자동"이다. 고른 벽지가 없어 대표 관심사를 따른다. 벽지를 한 번도 고르지 않은 계정과 같다.
- 지금 프론트엔드가 가진 벽지는 8종이다.

| 코드 | 이름 |
|---|---|
| `WALLPAPER_01_DEFAULT` | 기본 |
| `WALLPAPER_02_STARS` | 별자리 |
| `WALLPAPER_03_FLOWER` | 꽃무늬 |
| `WALLPAPER_04_MODERN` | 모던 |
| `WALLPAPER_05_CHECK` | 체크 |
| `WALLPAPER_06_DOT` | 도트 |
| `WALLPAPER_07_FOREST` | 숲 |
| `WALLPAPER_08_STRIPE` | 줄무늬 |

### 캠퍼스-층을 저장할 때

내 정보를 저장할 때마다 `campusFloorId`로 프로필의 캠퍼스-층과 땅굴 입구가 놓인 들판을 함께 맞춘다.

| 보낸 `campusFloorId` | 서버가 하는 일 |
|---|---|
| 프로필과 같음 | 바꾸지 않는다 |
| 프로필과 다름 | `user_profile.campus_floor_id`를 바꾼다. 땅굴 입구의 `campus_floor_id`를 새 층으로, `slot`을 새 들판의 다음 자리 번호로 바꾼다 |

- 이 API를 부르는 계정의 입구는 늘 이번 학기 들판에 있다. 온보딩을 마칠 때 생기고, 새 학기가 열리면 새 학기 안내에서 반드시 이사하기 때문이다([05 탐색 · 방문](../spec/05-explore-visit.md#땅굴-메인--새-학기-안내)).
- 땅굴 하나에 입구는 하나다. 옮기면 있던 자리는 빈다. 땅굴은 같은 땅굴이라 단골, 방명록, 대화는 그대로다.
- 기수는 가입할 때 SSAFY 인증에 쓴 값이라 바꿀 수 없다. 받지 않는다.

### 방명록 글이 보이는 동안

- 방명록 글은 시간이 지나도 지워지지 않는다. 오래된 글도 목록의 뒤쪽 페이지에서 볼 수 있다. 주인이나 쓴 사람이 지울 때, 주인이 탈퇴할 때, 관리자가 지울 때만 없어진다.
- 신고로 가려진 글(`guestbook_entry.status`가 `HIDDEN`)은 목록과 글 수에서 뺀다. 주인, 방문자, 쓴 사람 누구에게도 주지 않고, 지울 수도 없다. 관리자가 복구해 `PUBLIC`으로 돌아오면 다시 준다([명세의 영역 규칙](../spec/04-my-burrow.md#방명록-글이-만들어지고-없어지는-때)).
- 쓴 글은 주인도 쓴 사람도 고칠 수 없다. 수정하는 API가 없다.
- 주인은 자기 땅굴의 방명록에 글을 쓸 수 없다. 쓰는 API가 막는다.

## GET /api/v1/me/burrow

내 땅굴과 내 정보 카드에 보여 줄 값을 한 번에 준다. 내 땅굴 화면을 열 때 부른다. 꾸미기 모드와 내 정보 수정도 이 응답의 값을 지금 값으로 쓴다.

- 로그인: 필요
- 명세: 내 땅굴 2 ~ 4, 6 ~ 8

### 요청

없다.

```text
GET /api/v1/me/burrow
```

### 응답 `data`

| 이름 | 타입 | 설명 | 값이 오는 곳 |
|---|---|---|---|
| `burrowId` | 숫자 | 내 땅굴의 id. 방명록 목록을 부를 때 쓴다 | `burrow.id` |
| `owner` | 객체 | 땅굴 주인인 나의 [사용자 표시](00-common.md#사용자-표시). 닉네임, 두더지 아이템, 캠퍼스 · 기수 · 층이 들어 있다 | |
| `campusFloorId` | 숫자 | 프로필의 캠퍼스-층 id. 내 정보 수정에서 지금 값을 고른 채로 열 때 쓴다 | `user_profile.campus_floor_id` |
| `intro` | 문자열 | 자기소개. 쓰지 않았으면 `null` | `user_profile.intro` |
| `profileImageId` | 숫자 | 프로필 사진으로 쓰는 사진의 id. 사진이 없으면 `null`. 사진의 주소는 `owner.profileImageUrl`이다 | `user_profile.profile_image_id` |
| `wallpaper` | 문자열 | 내가 고른 [벽지 코드](#벽지-코드). 고르지 않았으면 `null`이고 대표 관심사로 그린다 | `burrow.wallpaper` |
| `interests` | 목록 | 내 [관심사 태그](00-common.md#관심사-태그). 고른 순서이고 첫 번째가 대표 관심사다. 내 관심사라 `isShared`는 모두 `false`다 | |
| `answers` | 목록 | 자기소개 질문과 답변 3개. 자리 순서다 | |
| `answers[].slot` | 숫자 | 보이는 자리. 1 ~ 3 | `user_answer.slot` |
| `answers[].introQuestionId` | 숫자 | 질문의 id | `user_answer.intro_question_id` |
| `answers[].question` | 문자열 | 질문 문구 | `intro_question.content` |
| `answers[].answer` | 문자열 | 답변. 1 ~ 50자 | `user_answer.answer` |
| `projects` | 목록 | 내가 올린 관통 [프로젝트 링크](05-explore-visit.md#프로젝트-링크). 보이는 순서이고, 없으면 빈 목록이다 | |
| `regularCount` | 숫자 | 내 땅굴을 단골로 담은 사람 수 | 계산: `regular_burrow`에서 `burrow_id`가 내 땅굴인 줄 수 |
| `guestbookCount` | 숫자 | 방명록 글 수 | 계산: `guestbook_entry`에서 내 땅굴에 달리고 가려지지 않은 줄 수 |
| `entrance` | 객체 | 이번 학기 들판에 놓인 내 땅굴 입구. "탐색"을 누르면 이 들판으로 간다 | |
| `entrance.termId` | 숫자 | 그 들판의 학기 id | `burrow_entrance.term_id` |
| `entrance.campusFloorId` | 숫자 | 그 들판의 캠퍼스-층 id | `burrow_entrance.campus_floor_id` |
| `entrance.slot` | 숫자 | 그 들판에서의 자리 번호 | `burrow_entrance.slot` |

### 주는 방식

- 세션의 계정으로 `burrow`를 찾아 그 땅굴 하나의 값만 준다. 주소에 id를 받지 않는다.
- `interests`는 `user_interest.sort_order`가 작은 것부터, `answers`는 `user_answer.slot`이 작은 것부터, `projects`는 `user_project_link.sort_order`가 작은 것부터 준다.
- `entrance`는 내 땅굴의 입구다. 땅굴 하나에 하나이고, 이 API를 부르는 계정의 입구는 늘 이번 학기 들판에 있다. `null`이 오지 않는다([캠퍼스-층을 저장할 때](#캠퍼스-층을-저장할-때)).
- 가구, 색, 우체통의 모습은 담지 않는다. 벽지는 주인이 직접 고른 코드만 `wallpaper`로 준다. 방명록 글의 내용도 담지 않고 글 수만 준다.

### 응답 예시

```json
{
  "success": true,
  "data": {
    "burrowId": 18,
    "owner": {
      "id": 31,
      "nickname": "두더지왕",
      "profileImageUrl": null,
      "mole": { "head": "CAP_RED", "face": null, "neck": "SCARF_GREEN", "hand": null },
      "campusName": "서울",
      "generation": 14,
      "floor": 2,
      "isWithdrawn": false
    },
    "campusFloorId": 12,
    "intro": null,
    "profileImageId": null,
    "wallpaper": null,
    "interests": [
      { "id": 12, "code": "running", "name": "러닝", "interestCategoryId": 3, "isShared": false },
      { "id": 47, "code": "indie_music", "name": "인디 음악", "interestCategoryId": 1, "isShared": false },
      { "id": 5, "code": "board_game", "name": "보드게임", "interestCategoryId": 4, "isShared": false }
    ],
    "answers": [
      { "slot": 1, "introQuestionId": 5, "question": "운동하고 나서 꼭 먹는 것은?", "answer": "운동하고 나면 무조건 제로 콜라를 마셔요" },
      { "slot": 2, "introQuestionId": 2, "question": "요즘 가장 많이 듣는 노래는?", "answer": "요즘은 인디 밴드 노래만 돌려 듣고 있어요" },
      { "slot": 3, "introQuestionId": 21, "question": "최근에 산 것 중 가장 잘 산 것은?", "answer": "출퇴근용으로 산 접이식 자전거가 최고예요" }
    ],
    "projects": [
      { "id": 3, "title": "잇팅", "summary": "두더지로 만나는 SSAFY 친구 찾기", "url": "https://github.com/example/it-ting" }
    ],
    "regularCount": 7,
    "guestbookCount": 3,
    "entrance": { "termId": 4, "campusFloorId": 12, "slot": 31 }
  },
  "error": null
}
```

### 에러

공통 에러 코드만 쓴다.

## GET /api/v1/me/burrow/today-visitors

오늘(한국 시간) 내 땅굴에 다녀간 사람 수를 준다. 조회수가 아니라 사람 수다. 누가 다녀갔는지는 주지 않는다. 내 땅굴의 "방문자수" 배지에 쓴다(KAN-141).

- 로그인: 필요
- 명세: [오늘 방문자 수](../spec/04-my-burrow.md#오늘-방문자-수)

### 요청

없다.

```text
GET /api/v1/me/burrow/today-visitors
```

### 응답 `data`

| 이름 | 타입 | 설명 | 값이 오는 곳 |
|---|---|---|---|
| `count` | 숫자 | 오늘 내 땅굴에 다녀간 사람 수. 아무도 오지 않았으면 `0` | 계산: `burrow_visit`에서 `burrow_id`가 내 땅굴이고 `visited_on`이 오늘인 줄 수 |

### 주는 방식

- 세션의 계정으로 내 땅굴을 찾아 그 땅굴의 수만 준다. 주소에 id를 받지 않으므로 남의 수는 볼 수 없다.
- "오늘"은 한국 시간 달력의 하루(00:00 ~ 24:00)다. 자정이 지나면 `0`부터 다시 센다.
- 방문은 방문자 뷰가 [`POST /api/v1/burrows/{burrowId}/visits`](05-explore-visit.md#post-apiv1burrowsburrowidvisits)로 남긴다. 같은 사람은 하루 한 번만 센다. 나는 세지 않는다. 관리자도 다른 회원과 같이 센다.
- 오늘 다녀간 뒤 탈퇴한 사람은 탈퇴할 때 기록이 지워져 빠진다. 다녀간 뒤 정지된 사람은 그대로 센다.
- 누가 다녀갔는지 목록은 어떤 API로도 주지 않는다.

### 응답 예시

```json
{
  "success": true,
  "data": { "count": 3 },
  "error": null
}
```

### 에러

공통 에러 코드만 쓴다.

## PATCH /api/v1/me/mole

두더지가 걸친 아이템을 바꾼다. 꾸미기 모드 · 두더지 탭의 "저장하기"가 부른다.

- 로그인: 필요
- 명세: 꾸미기 모드 · 두더지 탭 4

### 요청

네 부위를 모두 보낸다. 바꾸지 않은 부위도 지금 값을 담는다. 키가 빠지면 `400`과 `INVALID_INPUT`이고, `"hand": null`처럼 `null`을 보낸 부위는 "없음"이다.

| 위치 | 이름 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| 본문 | `head` | 문자열 | ✓ | 머리 아이템 코드. "없음"이면 `null` |
| 본문 | `face` | 문자열 | ✓ | 얼굴 아이템 코드. "없음"이면 `null` |
| 본문 | `neck` | 문자열 | ✓ | 목 아이템 코드. "없음"이면 `null` |
| 본문 | `hand` | 문자열 | ✓ | 손 아이템 코드. "없음"이면 `null` |

아이템 코드의 모양은 온보딩과 같다([온보딩 API](03-onboarding.md#두더지-아이템)).

```text
PATCH /api/v1/me/mole
```

```json
{ "head": "CAP_RED", "face": "GLASSES_ROUND", "neck": null, "hand": null }
```

### 서버가 하는 일

1. 입력값의 모양을 본다. 네 부위가 모두 있는지와 아이템 코드의 모양이다. 어긋나면 `400`과 `INVALID_INPUT`이고 `fields`에 어긋난 것을 모두 담는다.
2. `user_profile.mole_head`, `mole_face`, `mole_neck`, `mole_hand`를 보낸 값으로 바꾼다. `null`을 보낸 부위는 비운다.

### 응답 `data`

저장한 뒤의 두더지 아이템이다. [사용자 표시](00-common.md#사용자-표시)의 `mole`과 모양이 같다. 프론트엔드는 내 땅굴을 열 때 받은 `owner.mole`을 이 값으로 바꾼다.

| 이름 | 타입 | 설명 | 값이 오는 곳 |
|---|---|---|---|
| `head` | 문자열 | 머리 아이템 코드. 없으면 `null` | `user_profile.mole_head` |
| `face` | 문자열 | 얼굴 아이템 코드. 없으면 `null` | `user_profile.mole_face` |
| `neck` | 문자열 | 목 아이템 코드. 없으면 `null` | `user_profile.mole_neck` |
| `hand` | 문자열 | 손 아이템 코드. 없으면 `null` | `user_profile.mole_hand` |

### 응답 예시

```json
{
  "success": true,
  "data": { "head": "CAP_RED", "face": "GLASSES_ROUND", "neck": null, "hand": null },
  "error": null
}
```

### 에러

공통 에러 코드에 더해 아래를 쓴다.

| 상태 | `code` | 때 |
|---|---|---|
| `401` | `UNAUTHENTICATED` | 탈퇴하는 중에 같은 계정이 부름. 탈퇴가 끝난 뒤 답한다 |

## PATCH /api/v1/me/burrow

내 땅굴의 벽지를 바꾼다. 꾸미기 모드 · 벽지 탭에서 벽지를 바꾸고 "저장하기"를 누르면 부른다(KAN-161).

- 로그인: 필요
- 명세: 꾸미기 모드 · 벽지 탭 4

### 요청

`wallpaper` 키를 꼭 보낸다. 키가 빠지면 `400`과 `INVALID_INPUT`이고, `"wallpaper": null`은 "자동"이다(고른 벽지를 비워 대표 관심사를 따르게 한다).

| 위치 | 이름 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| 본문 | `wallpaper` | 문자열 | ✓ | [벽지 코드](#벽지-코드). 영어 대문자 · 숫자 · 밑줄로 30자 이하. "자동"이면 `null` |

```text
PATCH /api/v1/me/burrow
```

```json
{ "wallpaper": "WALLPAPER_02_STARS" }
```

"자동"으로 되돌릴 때:

```json
{ "wallpaper": null }
```

### 서버가 하는 일

1. 입력값의 모양을 본다. `wallpaper` 키가 있는지와 코드의 모양이다. 어긋나면 `400`과 `INVALID_INPUT`이고 `fields`에 `wallpaper`를 담는다. 목록에 있는 벽지인지는 보지 않는다.
2. 세션의 계정으로 내 땅굴을 찾아 `burrow.wallpaper`를 보낸 값으로 바꾼다. `null`을 보내면 비운다. 주소에 id를 받지 않으므로 남의 땅굴은 바꿀 수 없다.
3. 같은 값을 다시 보내도 `200`이다.

대표 관심사를 바꾸는 [내 정보 저장](#patch-apiv1meprofile)은 `burrow.wallpaper`를 건드리지 않는다. 고른 벽지는 "자동"으로 되돌릴 때까지 그대로다.

### 응답 `data`

저장한 뒤의 벽지다. 프론트엔드는 내 땅굴을 열 때 받은 `wallpaper`를 이 값으로 바꾼다.

| 이름 | 타입 | 설명 | 값이 오는 곳 |
|---|---|---|---|
| `wallpaper` | 문자열 | 저장한 [벽지 코드](#벽지-코드). 비웠으면 `null` | `burrow.wallpaper` |

### 응답 예시

```json
{
  "success": true,
  "data": { "wallpaper": "WALLPAPER_02_STARS" },
  "error": null
}
```

코드의 모양이 틀렸을 때:

```json
{
  "success": false,
  "data": null,
  "error": {
    "code": "INVALID_INPUT",
    "message": "입력값이 올바르지 않습니다.",
    "fields": [{ "field": "wallpaper", "message": "영어 대문자, 숫자, 밑줄로 30자 이하여야 합니다." }],
    "detail": null
  }
}
```

### 에러

공통 에러 코드에 더해 아래를 쓴다.

| 상태 | `code` | 때 |
|---|---|---|
| `401` | `UNAUTHENTICATED` | 탈퇴하는 중에 같은 계정이 부름. 탈퇴가 끝난 뒤 답한다 |

## PATCH /api/v1/me/profile

내 정보를 바꾼다. 내 정보 수정의 "저장하기"가 부른다. 두더지 아이템은 받지 않는다([저장하는 단위](#저장하는-단위)).

- 로그인: 필요
- 명세: 내 정보 수정 1 ~ 6

### 요청

프로필 사진과 프로젝트 링크를 뺀 다섯 값을 모두 보낸다. 바꾸지 않은 값도 지금 값을 담는다. 하나라도 빠지면 `400`과 `INVALID_INPUT`이다. `profileImageId`와 `projects`만 보내지 않아도 된다.

| 위치 | 이름 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| 본문 | `nickname` | 문자열 | ✓ | 닉네임. 규칙은 온보딩과 같다([닉네임 규칙](03-onboarding.md#닉네임-규칙): 앞뒤 공백을 지운 뒤 한글 · 영어 · 숫자로 1 ~ 12자, 영어 대소문자는 가리지 않는다) |
| 본문 | `campusFloorId` | 숫자 | ✓ | 캠퍼스-층의 id. [`GET /api/v1/campuses`](00-common.md#get-apiv1campuses)의 `floors[].id` |
| 본문 | `interestIds` | 목록 | ✓ | 세부 관심사의 id. 3 ~ 10개이고 같은 id를 두 번 넣지 않는다. 보낸 순서로 저장하고 첫 번째가 대표 관심사다 |
| 본문 | `answers` | 목록 | ✓ | 질문과 답변. 정확히 3개이고 보낸 순서가 자리 순서다 |
| 본문 | `answers[].introQuestionId` | 숫자 | ✓ | 질문의 id. 세 질문이 서로 달라야 한다 |
| 본문 | `answers[].answer` | 문자열 | ✓ | 답변. 앞뒤 공백을 지운 뒤 1 ~ 50자. 공백만 보내면 빈 답으로 본다 |
| 본문 | `intro` | 문자열 | ✓ | 자기소개. 150자 이하(이모지도 한 자로 센다). 쓰지 않았으면 `null`을 보낸다. 앞뒤 공백을 지우고, `null`이거나 지운 뒤 비었으면 자기소개를 비운다. 줄바꿈은 그대로 둔다 |
| 본문 | `profileImageId` | 숫자 | | 프로필 사진으로 쓸 사진의 id. [`POST /api/v1/images`](08-community.md#post-apiv1images)가 준 `imageId`다. 키를 보내지 않으면 사진을 그대로 두고, `null`을 보내면 사진을 없앤다. 내가 올린 사진이어야 하고, 글 · 채팅 메시지 · 다른 프로필에 이미 쓰인 사진은 쓸 수 없다 |
| 본문 | `projects` | 목록 | | 관통 프로젝트 링크의 목록 전체. 30개 이하이고 보낸 순서가 보이는 순서다. 키를 보내지 않으면 그대로 두고, 빈 목록이면 모두 지운다. `null`은 받지 않는다 |
| 본문 | `projects[].id` | 숫자 | | 고칠 프로젝트 링크의 id. 보내지 않거나 `null`이면 새로 만든다. 내 것이어야 하고 같은 id를 두 번 넣지 않는다 |
| 본문 | `projects[].title` | 문자열 | ✓ | 제목. 앞뒤 공백을 지운 뒤 1 ~ 30자(이모지도 한 자로 센다) |
| 본문 | `projects[].summary` | 문자열 | | 한 줄 소개. 앞뒤 공백을 지운 뒤 60자 이하. 보내지 않거나 `null`이거나 지운 뒤 비었으면 비운다 |
| 본문 | `projects[].url` | 문자열 | ✓ | 주소. 앞뒤 공백을 지운 뒤 1 ~ 500자. `http://`나 `https://`로 시작하고 호스트가 있어야 하며, 가운데에 공백이 없어야 한다 |

```text
PATCH /api/v1/me/profile
```

```json
{
  "nickname": "두더지왕",
  "campusFloorId": 15,
  "interestIds": [47, 12, 5, 30],
  "answers": [
    { "introQuestionId": 5, "answer": "운동하고 나면 무조건 제로 콜라를 마셔요" },
    { "introQuestionId": 8, "answer": "주말마다 한강에서 십 킬로미터씩 달려요" },
    { "introQuestionId": 21, "answer": "출퇴근용으로 산 접이식 자전거가 최고예요" }
  ],
  "intro": "달리기와 음악을 좋아하는 14기입니다.",
  "profileImageId": 12,
  "projects": [
    { "title": "알고리즘 스터디 도우미", "summary": null, "url": "https://example.com/study" },
    { "id": 3, "title": "잇팅", "summary": "두더지로 만나는 SSAFY 친구 찾기", "url": "https://github.com/example/it-ting" }
  ]
}
```

### 서버가 하는 일

1. 입력값의 모양을 본다. 다섯 값이 모두 있는지, 닉네임 길이, 관심사 개수와 겹침, 답변 개수와 질문 겹침, 답변 길이, 자기소개 길이, 프로젝트 링크의 개수 · 길이 · 주소다. 어긋나면 `400`과 `INVALID_INPUT`이고 `fields`에 어긋난 것을 모두 담는다.
2. `campusFloorId`가 지우지 않은 캠퍼스-층인지 본다. 아니면 `404`와 `CAMPUS_FLOOR_NOT_FOUND`.
3. `interestIds`가 모두 지우지 않은 세부 관심사인지 본다. 아니면 `404`와 `INTEREST_NOT_FOUND`.
4. `answers[].introQuestionId`가 모두 있는 질문인지 본다. 아니면 `404`와 `INTRO_QUESTION_NOT_FOUND`.
5. `projects[].id`가 모두 내 프로젝트 링크이고 겹치지 않는지 본다. 아니면 `400`과 `INVALID_INPUT`이고 `fields`에 `projects[n].id`를 담는다. 남의 것인지 없는 것인지는 가르지 않는다. 내 것도 남의 것도 바뀌지 않는다.
6. `nickname`이 지금 닉네임과 다르면, 다른 계정이 그 닉네임을 맡아 두었거나 쓰고 있는지 본다([닉네임 맡아 두기](03-onboarding.md#닉네임-맡아-두기)). 맡아 둔 시간이 남아 있거나 쓰고 있으면 `409`와 `NICKNAME_DUPLICATED`. 온보딩 확정처럼 이 계정 몫으로 맡은 뒤에 본다.
7. 아래 표의 값을 한 트랜잭션으로 저장한다. 같은 사람의 저장이 동시에 오면 프로필 행을 잠가 차례로 처리한다.
8. 저장하다 닉네임이 겹치면 모두 되돌리고 `409`와 `NICKNAME_DUPLICATED`.
9. 땅굴 입구의 자리 번호는 온보딩 확정과 같이 새 캠퍼스-층 행을 잠근 뒤 정한다. 같은 순간에 같은 층으로 옮겨 와도 번호가 겹치지 않는다([DB 설계](../db/burrow.md#burrow_entrance)). 입구는 프로필의 캠퍼스-층을 바꾸기 전에 옮긴다. 프로필을 먼저 바꾸면 외래 키 검사가 그 캠퍼스-층 행에 공유 잠금을 걸어, 같은 층으로 옮기는 다른 요청과 교착이 생긴다.
10. 닉네임을 바꿨으면 커밋한 뒤 이 계정이 맡아 둔 닉네임을 임시 저장소에서 지운다.
11. 캠퍼스-층을 옮겼으면 커밋한 뒤 떠난 들판과 옮겨 간 들판의 실시간 소식 `FIELD_ENTRANCES_CHANGED`를 한 건씩 보낸다([탐색 · 방문 API](05-explore-visit.md#실시간-소식)). 캠퍼스-층이 그대로면 보내지 않는다. 닉네임이나 관심사만 바꾼 것은 이 소식으로 알리지 않는다.

| 요청의 값 | 저장하는 곳 |
|---|---|
| `nickname` | `user_profile.nickname` |
| `campusFloorId` | `user_profile.campus_floor_id`와 이번 학기의 `burrow_entrance`. [캠퍼스-층을 저장할 때](#캠퍼스-층을-저장할-때)의 표를 따른다 |
| `interestIds` | `user_interest`. 빠진 관심사의 줄은 지우고, 새 관심사는 줄을 만들고, 모든 줄의 `sort_order`를 보낸 순서(1부터)로 맞춘다 |
| `answers`의 n번째 | `user_answer`에서 `slot`이 n인 줄의 `intro_question_id`와 `answer` |
| `intro` | `user_profile.intro`. `null`이나 빈 문자열이면 비운다 |
| `profileImageId` | `user_profile.profile_image_id`와 `profile_image_url`(그 사진의 주소). 사진을 바꾸거나 없애면 옛 사진의 `uploaded_image` 줄을 바로 지우고, 커밋한 뒤 파일을 지운다. 옛 사진이 글이나 채팅 메시지에도 붙어 있으면(같은 사진을 동시에 두 곳에 붙인 경우) 프로필에서만 떼고 줄과 파일은 남긴다. 지금 사진의 id를 그대로 보내면 아무것도 바꾸지 않는다 |
| `projects` | `user_project_link`. `id`가 있는 항목은 그 줄을 고치고(`id`와 `created_at`은 그대로), 없는 항목은 줄을 만들고, 목록에서 빠진 줄은 지운다. `sort_order`를 보낸 순서(1부터)로 맞춘다 |

관심사를 빼도 그 관심사의 분야에 딸린 질문과 답변은 그대로 둔다. 서버는 질문의 분야가 내 관심사의 분야인지 검사하지 않는다([온보딩 API](03-onboarding.md#명세에-없어-이-문서에서-정한-것)).

### 응답 `data`

바뀐 뒤의 내 땅굴이다. [`GET /api/v1/me/burrow`](#get-apiv1meburrow)의 응답과 이름, 타입, 값이 오는 곳이 모두 같다.

| 이름 | 타입 | 설명 | 값이 오는 곳 |
|---|---|---|---|
| `burrowId` | 숫자 | 내 땅굴의 id | `burrow.id` |
| `owner` | 객체 | 저장한 뒤의 내 [사용자 표시](00-common.md#사용자-표시) | |
| `campusFloorId` | 숫자 | 저장한 뒤의 캠퍼스-층 id | `user_profile.campus_floor_id` |
| `intro` | 문자열 | 저장한 뒤의 자기소개. 없으면 `null` | `user_profile.intro` |
| `profileImageId` | 숫자 | 저장한 뒤의 프로필 사진 id. 없으면 `null` | `user_profile.profile_image_id` |
| `wallpaper` | 문자열 | 내가 고른 [벽지 코드](#벽지-코드). 내 정보 저장으로는 바뀌지 않는다. 고르지 않았으면 `null` | `burrow.wallpaper` |
| `interests` | 목록 | 저장한 뒤의 내 [관심사 태그](00-common.md#관심사-태그) | |
| `answers` | 목록 | 저장한 뒤의 질문과 답변 3개. 안의 값은 내 땅굴 조회와 같다 | |
| `projects` | 목록 | 저장한 뒤의 관통 [프로젝트 링크](05-explore-visit.md#프로젝트-링크). 새로 만든 것의 `id`도 들어 있다. `projects`를 보내지 않았으면 지금 값 그대로다 | |
| `regularCount` | 숫자 | 단골 수 | 계산: 내 땅굴 조회와 같다 |
| `guestbookCount` | 숫자 | 방명록 글 수 | 계산: 내 땅굴 조회와 같다 |
| `entrance` | 객체 | 저장한 뒤의 내 땅굴 입구. 캠퍼스-층을 옮겼으면 새 들판과 새 자리 번호다. 안의 값은 내 땅굴 조회와 같다 | |

### 응답 예시

위의 내 정보 수정 요청을 저장한 뒤:

```json
{
  "success": true,
  "data": {
    "burrowId": 18,
    "owner": {
      "id": 31,
      "nickname": "두더지왕",
      "profileImageUrl": null,
      "mole": { "head": "CAP_RED", "face": null, "neck": "SCARF_GREEN", "hand": null },
      "campusName": "서울",
      "generation": 14,
      "floor": 5,
      "isWithdrawn": false
    },
    "campusFloorId": 15,
    "intro": "달리기와 음악을 좋아하는 14기입니다.",
    "profileImageId": 12,
    "wallpaper": null,
    "interests": [
      { "id": 47, "code": "indie_music", "name": "인디 음악", "interestCategoryId": 1, "isShared": false },
      { "id": 12, "code": "running", "name": "러닝", "interestCategoryId": 3, "isShared": false },
      { "id": 5, "code": "board_game", "name": "보드게임", "interestCategoryId": 4, "isShared": false },
      { "id": 30, "code": "hiking", "name": "등산", "interestCategoryId": 3, "isShared": false }
    ],
    "answers": [
      { "slot": 1, "introQuestionId": 5, "question": "운동하고 나서 꼭 먹는 것은?", "answer": "운동하고 나면 무조건 제로 콜라를 마셔요" },
      { "slot": 2, "introQuestionId": 8, "question": "가장 좋아하는 운동 코스는?", "answer": "주말마다 한강에서 십 킬로미터씩 달려요" },
      { "slot": 3, "introQuestionId": 21, "question": "최근에 산 것 중 가장 잘 산 것은?", "answer": "출퇴근용으로 산 접이식 자전거가 최고예요" }
    ],
    "projects": [
      { "id": 8, "title": "알고리즘 스터디 도우미", "summary": null, "url": "https://example.com/study" },
      { "id": 3, "title": "잇팅", "summary": "두더지로 만나는 SSAFY 친구 찾기", "url": "https://github.com/example/it-ting" }
    ],
    "regularCount": 7,
    "guestbookCount": 3,
    "entrance": { "termId": 4, "campusFloorId": 15, "slot": 9 }
  },
  "error": null
}
```

대표 관심사가 "러닝"에서 "인디 음악"으로 바뀌었으므로 프론트엔드는 땅굴 무드를 음악 분야의 것으로 바꾸고, "등산"의 가구를 새로 놓는다. `wallpaper`가 `null`이라 벽지도 음악 분야의 것으로 바뀐다. 벽지를 직접 골라 둔 계정이면 `wallpaper`가 그대로 오고 벽지는 바뀌지 않는다. 캠퍼스-층을 2층에서 5층으로 옮겨서 입구의 들판과 자리 번호도 바뀌었다.

프로젝트 주소의 모양이 틀렸을 때:

```json
{
  "success": false,
  "data": null,
  "error": {
    "code": "INVALID_INPUT",
    "message": "입력값이 올바르지 않습니다.",
    "fields": [{ "field": "projects[0].url", "message": "http:// 또는 https://로 시작하는 주소를 적어 주세요." }],
    "detail": null
  }
}
```

닉네임이 겹칠 때:

```json
{
  "success": false,
  "data": null,
  "error": {
    "code": "NICKNAME_DUPLICATED",
    "message": "이미 사용 중인 닉네임입니다.",
    "fields": null,
    "detail": null
  }
}
```

### 에러

| 상태 | `code` | 때 |
|---|---|---|
| `401` | `UNAUTHENTICATED` | 탈퇴하는 중에 같은 계정이 부름. 탈퇴가 끝난 뒤 답한다 |
| `404` | `CAMPUS_FLOOR_NOT_FOUND` | 없거나 지운 캠퍼스-층 |
| `404` | `INTEREST_NOT_FOUND` | 없거나 지운 세부 관심사가 `interestIds`에 있음 |
| `404` | `INTRO_QUESTION_NOT_FOUND` | 없는 질문이 `answers`에 있음 |
| `409` | `NICKNAME_DUPLICATED` | 다른 사람이 쓰고 있거나 맡아 둔 닉네임 |

## GET /api/v1/burrows/{burrowId}/guestbook-entries

땅굴에 달린 방명록 글을 최신순으로 준다. 내 땅굴의 방명록 전체 보기가 열릴 때와 페이지 번호를 누를 때 부른다. 방문자 뷰의 방명록도 같은 API를 쓴다.

- 로그인: 필요
- 명세: 방명록 전체 보기 1, 2, 4, 05 방문자 뷰 · 방명록 2

### 요청

| 위치 | 이름 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| 경로 | `burrowId` | 숫자 | ✓ | 땅굴의 id. 내 땅굴이면 [`GET /api/v1/me/burrow`](#get-apiv1meburrow)의 `burrowId` |
| 쿼리 | `page` | 숫자 | | 페이지 번호. 1부터 세고 보내지 않으면 1. 1보다 작으면 `400`과 `INVALID_INPUT` |
| 쿼리 | `size` | 숫자 | | 한 페이지의 글 수. 1 ~ 20이고 보내지 않으면 5. 벗어나면 `400`과 `INVALID_INPUT` |

```text
GET /api/v1/burrows/18/guestbook-entries
GET /api/v1/burrows/18/guestbook-entries?page=2&size=5
```

### 응답 `data`

| 이름 | 타입 | 설명 | 값이 오는 곳 |
|---|---|---|---|
| `items` | 목록 | 방명록 글 | |
| `items[].id` | 숫자 | 방명록 글의 id | `guestbook_entry.id` |
| `items[].author` | 객체 | 쓴 사람의 [사용자 표시](00-common.md#사용자-표시). 탈퇴한 사람이면 `isWithdrawn`이 `true`다 | |
| `items[].content` | 문자열 | 본문. 50자 이하 | `guestbook_entry.content` |
| `items[].createdAt` | 시각 | 쓴 시각 | `guestbook_entry.created_at` |
| `items[].canDelete` | 참/거짓 | 요청한 사람이 이 글을 지울 수 있는지 | 계산: 요청한 사람이 땅굴 주인이거나 이 글을 쓴 사람인지 |
| `items[].canReport` | 참/거짓 | 요청한 사람이 이 글을 신고할 수 있는지 | 계산: 요청한 사람이 이 글을 쓴 사람이 아닌지 |
| `page` | 숫자 | 지금 페이지 번호 | 요청의 `page` |
| `size` | 숫자 | 한 페이지의 글 수 | 요청의 `size` |
| `totalItems` | 숫자 | 글 수. 화면의 "방명록" 제목 옆에 보여 준다 | 계산: 아래 조건에 맞는 `guestbook_entry` 줄 수 |
| `totalPages` | 숫자 | 전체 페이지 수 | 계산: `totalItems`를 `size`로 나눠 올림 |

### 주는 방식

- 그 땅굴에 달린 글 가운데 가려지지 않은 글을 모두 준다. 오래된 글도 페이지를 넘기면 나온다([방명록 글이 보이는 동안](#방명록-글이-보이는-동안)).
- 최신순이다. `guestbook_entry.created_at`이 늦은 것부터, 같으면 id가 큰 것부터 준다. 정렬은 바꿀 수 없다.
- 페이지 방식으로 나눈다. 한 페이지에 5개가 기본이다.
- 글이 없으면 `items`는 `[]`, `totalItems`는 0, `totalPages`는 0이다.
- 글이 있는 페이지를 넘으면 오류가 아니라 `items`가 `[]`이고 `totalItems`와 `totalPages`는 실제 값이다. 마지막 페이지의 글을 지우고 같은 페이지를 다시 불러도 오류가 나지 않는다.
- 주인이 볼 때는 모든 글의 `canDelete`와 `canReport`가 `true`다. 주인은 자기 땅굴에 글을 쓸 수 없기 때문이다. 방문자가 볼 때는 자기가 쓴 글만 `canDelete`가 `true`이고 `canReport`가 `false`다.

### 응답 예시

주인이 볼 때:

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": 204,
        "author": {
          "id": 52,
          "nickname": "새벽산책",
          "profileImageUrl": null,
          "mole": { "head": null, "face": "GLASSES_ROUND", "neck": null, "hand": null },
          "campusName": "서울",
          "generation": 14,
          "floor": 3,
          "isWithdrawn": false
        },
        "content": "가구 구경 잘 하고 가요. 다음에 같이 달려요!",
        "createdAt": "2026-11-19T12:40:11Z",
        "canDelete": true,
        "canReport": true
      },
      {
        "id": 198,
        "author": {
          "id": 40,
          "nickname": null,
          "profileImageUrl": null,
          "mole": { "head": null, "face": null, "neck": null, "hand": null },
          "campusName": null,
          "generation": null,
          "floor": null,
          "isWithdrawn": true
        },
        "content": "인디 음악 좋아하시는군요. 반가워요.",
        "createdAt": "2026-11-17T03:05:48Z",
        "canDelete": true,
        "canReport": true
      }
    ],
    "page": 1,
    "size": 5,
    "totalItems": 2,
    "totalPages": 1
  },
  "error": null
}
```

### 에러

| 상태 | `code` | 때 |
|---|---|---|
| `404` | `BURROW_NOT_FOUND` | 없는 땅굴. 주인이 탈퇴해 지워진 땅굴도 여기에 든다 |

## DELETE /api/v1/guestbook-entries/{guestbookEntryId}

방명록 글을 지운다. 방명록 삭제 확인의 "삭제"를 누를 때 부른다. 땅굴 주인은 자기 땅굴에 달린 모든 글을, 방문자는 자기가 쓴 글을 지울 수 있다.

- 로그인: 필요
- 명세: 방명록 삭제 확인 2, 05 방문자 뷰 · 방명록 3

### 요청

| 위치 | 이름 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| 경로 | `guestbookEntryId` | 숫자 | ✓ | 지울 방명록 글의 id |

```text
DELETE /api/v1/guestbook-entries/204
```

### 서버가 하는 일

1. `guestbook_entry`에서 그 글을 찾는다. 없거나 신고로 가려진 글이면 `404`와 `GUESTBOOK_ENTRY_NOT_FOUND`.
2. 요청한 사람이 그 글이 달린 땅굴의 주인도, 그 글을 쓴 사람도 아니면 `403`과 `FORBIDDEN`.
3. `guestbook_entry`에서 그 줄을 지운다. 되돌릴 수 없다.

쓴 사람에게 알림을 보내지 않는다. 이 글에 접수된 신고의 처리는 [커뮤니티 · 신고의 DB 설계](../db/community.md)를 따른다.

### 응답 `data`

`null`이다. 프론트엔드는 방명록 목록을 다시 불러 글 수와 페이지를 맞춘다.

### 응답 예시

```json
{
  "success": true,
  "data": null,
  "error": null
}
```

### 에러

| 상태 | `code` | 때 |
|---|---|---|
| `404` | `GUESTBOOK_ENTRY_NOT_FOUND` | 없는 글이거나 이미 지워진 글, 신고로 가려진 글 |

## 명세에 없어 이 문서에서 정한 것

- **내 땅굴을 한 번에 주기**: 방, 내 정보 카드, 단골 수, 방명록 글 수를 `GET /api/v1/me/burrow` 하나로 준다. 내 땅굴은 계정마다 하나라 주소에 id를 받지 않는다.
- **저장 API를 화면마다 나누기**: 두더지는 `PATCH /api/v1/me/mole`, 내 정보는 `PATCH /api/v1/me/profile`로 따로 저장한다. 한 API는 한 화면의 값만 받는다. 내 정보 수정은 두더지를 받지 않는다. 명세의 내 정보 수정 화면에 두더지 항목이 없기 때문이다.
- **받는 값을 모두 필수로 받기**: 두더지는 네 부위를, 내 정보는 다섯 값(프로필 사진과 프로젝트 링크는 선택)을 모두 받고 하나라도 빠지면 `400`으로 답한다. 바꾸지 않은 값도 함께 보낸다. 화면이 값을 모두 갖고 있고, 빠뜨린 값이 바로 드러나게 하려는 것이다.
- **저장한 뒤의 응답**: 내 정보를 저장하면 바뀐 내 땅굴 전체를, 두더지를 저장하면 저장한 두더지 아이템을 준다. 프론트엔드가 다시 조회하지 않는다.
- **관심사의 순서**: 서버는 프론트엔드가 보낸 순서를 그대로 저장한다. 관심사를 넣고 뺄 때 순서를 어떻게 정할지는 화면이 정한다.
- **관심사를 뺐을 때의 질문**: 뺀 관심사의 분야에 딸린 질문과 답변은 그대로 둔다. 온보딩에서 질문을 내 관심사의 분야로 제한하지 않기로 한 것과 같다.
- **방명록 API를 주인과 방문자가 함께 쓰기**: 목록과 삭제를 한 API로 두고, 글마다 `canDelete`와 `canReport`로 지금 보는 사람이 할 수 있는 일을 알린다.
- **이번 학기의 입구**: 내 땅굴 조회가 `entrance`로 준다. "탐색"을 누르면 갈 들판을 프론트엔드가 이 값으로 안다.
- **벽지를 직접 고르기**(사용자 결정 2026-12-12, KAN-161): 벽지 8종을 누구나 고를 수 있다. 고르지 않은 계정은 지금처럼 대표 관심사를 따르고(`null`), 고른 뒤에는 대표 관심사를 바꿔도 그대로다. "자동"으로 되돌리면 `null`로 비운다. 고른 벽지는 견본 색 그대로 보이는데, 이 색은 프론트엔드가 정하고 서버는 벽지 코드만 준다.
- **벽지의 저장 위치와 주소**(KAN-161): 벽지는 방의 값이고 방은 땅굴에 딸려 있어 `burrow.wallpaper`에 둔다. 주소는 내 땅굴 조회와 같은 자원인 `PATCH /api/v1/me/burrow`다. `PATCH /api/v1/me/mole`에 더하지 않은 것은 두더지 저장의 요청 · 응답을 바꾸지 않기 위해서다. 그 대신 꾸미기 모드의 "저장하기"는 API를 둘까지 부른다([저장하는 단위](#저장하는-단위)).
- **벽지 코드의 검사**(KAN-161): 두더지 아이템처럼 모양만 본다. 서버에 벽지의 enum이나 테이블을 두지 않는다([벽지 코드](#벽지-코드)).
- **조회 응답의 벽지**(KAN-161): `wallpaper` 한 칸을 응답 맨 위 층에 둔다. 숫자 id가 아니라 코드라서 `wallpaperId`가 아니라 `wallpaper`다(`mole.head`와 같다). 내 땅굴 조회, 내 정보 저장의 응답, [남의 땅굴 조회](05-explore-visit.md#get-apiv1usersuseridburrow)에 같은 이름으로 넣는다.
- **오늘 방문자 수를 따로 주기**(사용자 결정 2026-12-11, KAN-141): 프론트엔드가 쓰는 `GET /api/v1/me/burrow` 응답을 바꾸지 않고 `GET /api/v1/me/burrow/today-visitors`로 따로 준다. 화면에 붙일지 정해지지 않았고, 내 땅굴을 열 때마다 세는 쿼리가 늘지 않는다.

## 구현 단계로 넘기는 것

없음.

## 구현하며 정한 것

- **방명록 목록의 `page` · `size`**(KAN-45): `page`는 1 이상, `size`는 1 ~ 20. 벗어나면 `400`. 글이 있는 페이지를 넘으면 빈 목록으로 `200`이다. 화면은 5개씩만 쓰고, 너무 큰 `size`로 한 번에 다 읽지 못하게 한다.
- **자기소개의 공백**(KAN-45): 앞뒤 공백을 지우고, 지운 뒤 비었으면 비운다. 공백뿐인 자기소개가 "아직 작성한 자기소개가 없어요" 대신 빈 칸으로 보이지 않게 한다. 150자는 답변처럼 문자 단위로 센다.
- **빠진 키와 `null`**(KAN-45): 두더지의 네 부위와 `intro`는 키가 빠지면 `400`, `null`이면 "없음" · "비움"이다. 서버는 둘을 구분해 읽는다. 벽지의 `wallpaper`도 같다(KAN-161).
- **벽지를 바꾼 시각**(KAN-161): `burrow`에 `updated_at`을 더했다. 벽지를 저장하면 바뀐다. 응답으로는 주지 않는다([DB 설계](../db/burrow.md#burrow)).
- **프로필 사진**(KAN-113): 사진 파일은 `POST /api/v1/images`로 올리고 내 정보 저장에 `profileImageId`로 붙인다. 따로 올리는 API를 두지 않았다. `profileImageId`는 키가 빠져도 `400`이 아니다(그대로 둠). 먼저 만든 화면이 사진을 지우지 않게 하려는 것이다. 쓸 수 없는 사진이면 `400 INVALID_INPUT`이고 `fields`에 `profileImageId`가 온다. 옛 사진은 24시간 정리를 기다리지 않고 바로 지운다. 고르기만 하고 저장하지 않은 사진은 24시간 정리가 지운다.
- **비게 된 입구 자리 번호**(KAN-44, KAN-45): 다음 번호는 그 들판의 가장 큰 번호 + 1이다. 가운데 빈 번호는 다시 쓰지 않는다([DB 설계](../db/burrow.md#burrow_entrance)).
- **답변을 저장하는 방법**(KAN-45): 지금 답변 3줄을 지우고 보낸 순서대로 다시 넣는다. 두 자리의 질문을 서로 바꿔도 `UNIQUE(user_id, intro_question_id)`에 걸리지 않는다.
- **프로젝트 링크를 저장하는 방법**(사용자 결정 2026-12-24, KAN-168): 추가 · 수정 · 삭제 · 순서의 API를 따로 두지 않고 내 정보 저장의 `projects`로 목록 전체를 받는다. 내 정보 수정의 "저장하기"에서 한 번에 저장하기 때문이다. `profileImageId`처럼 선택 키라 보내지 않으면 그대로 둔다. 먼저 만든 화면이 프로젝트를 지우지 않게 하려는 것이다. 모두 지우는 것은 빈 목록이고, 뜻이 헷갈리는 `null`은 `400`이다.
- **프로젝트 링크의 개수**(사용자 결정 2026-12-24, KAN-168): 서버의 안전 상한은 30개다. 넘으면 `400 INVALID_INPUT`이고 `fields`에 `projects`가 온다.
- **프로젝트 주소의 검사**(사용자 결정 2026-12-24, KAN-168): `http://`나 `https://`로 시작하고(대소문자는 가리지 않는다) 호스트가 있어야 하며, 공백과 제어 문자가 없어야 한다. `github.com/...`처럼 앞이 빠진 주소를 저절로 고치지 않는다. 같은 주소를 두 번 올리는 것은 막지 않는다. 주소가 실제로 열리는지는 보지 않는다.
- **프로젝트 주소의 호스트와 포트**(구현하며 정함, KAN-168): 브라우저가 읽지 못하는 호스트와 포트(`https://a<b`, `https://a:port`)도 `400`으로 막는다. 화면이 주소에서 도메인을 뽑을 수 있게 하려는 것이다.
- **조회 응답의 프로젝트 링크**(KAN-168): 내 땅굴, 남의 땅굴, 들판의 입구에 같은 이름(`projects`)과 모양으로 준다. 들판에 함께 주는 까닭은 [탐색 · 방문 API](05-explore-visit.md#명세에-없어-이-문서에서-정한-것)에 있다.
