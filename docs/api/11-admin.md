# 운영 · 관리자 API

관리자가 기수와 SSAFY 인증 웹후크를 관리하고, 신고를 처리하고, 사용자를 정지하고, 운영자를 지정하고 빼고, 공지를 올리고, 관심사와 자기소개 질문을 관리하고, 새 학기를 열고, 현황과 지표를 본다.

- 명세: [11 운영 · 관리자](../spec/11-admin.md)
- DB 설계: [계정 · 프로필 · 관심사 · 질문](../db/account.md)의 `generation`, `mattermost_webhook`, [커뮤니티 · 신고](../db/community.md)의 `report`, `report_action`, [계정 · 프로필 · 관심사 · 질문](../db/account.md)의 `admin_role_history`, [계정 · 프로필 · 관심사 · 질문](../db/account.md)의 `interest`, `intro_question`, `user_visit`, [땅굴 · 방명록 · 단골 · 추천](../db/burrow.md)의 `term`

## 목록

| 메서드 | 주소 | 하는 일 | 로그인 | 명세의 화면 · 항목 |
|---|---|---|---|---|
| `GET` | `/api/v1/admin/generations` | 기수와 그 기수의 웹후크 목록을 준다 | 관리자 | 관리자 – SSAFY 인증 1 · 3 |
| `POST` | `/api/v1/admin/generations` | 기수를 더한다 | 관리자 | 관리자 – SSAFY 인증 6 |
| `PUT` | `/api/v1/admin/generations/{generation}/verification` | 그 기수의 SSAFY 인증을 켠다 | 관리자 | 관리자 – SSAFY 인증 2 |
| `DELETE` | `/api/v1/admin/generations/{generation}/verification` | 그 기수의 SSAFY 인증을 끈다 | 관리자 | 관리자 – SSAFY 인증 2 |
| `POST` | `/api/v1/admin/generations/{generation}/webhooks` | 웹후크를 등록한다 | 관리자 | 관리자 – SSAFY 인증 4 |
| `DELETE` | `/api/v1/admin/generations/{generation}/webhooks/{webhookId}` | 웹후크를 지운다 | 관리자 | 관리자 – SSAFY 인증 3 |
| `POST` | `/api/v1/admin/generations/{generation}/webhooks/{webhookId}/test-messages` | 그 웹후크로 시험 메시지를 보낸다 | 관리자 | 관리자 – SSAFY 인증 5 |
| `GET` | `/api/v1/admin/report-targets` | 신고를 대상별로 묶어 준다 | 관리자 | 관리자 – 신고 처리 1 · 2 · 3 |
| `GET` | `/api/v1/admin/report-targets/{targetType}/{targetId}` | 신고 대상 하나를 자세히 준다 | 관리자 | 관리자 – 신고 처리 2 · 3 · 6 |
| `POST` | `/api/v1/admin/report-targets/{targetType}/{targetId}/actions` | 대상을 복구 · 삭제하거나 문제없음으로 닫는다 | 관리자 | 관리자 – 신고 처리 4 · 5 |
| `GET` | `/api/v1/admin/users/{userId}` | 한 사용자의 지금 정지와 정지 이력을 준다 | 관리자 | 관리자 – 사용자 조치 1 |
| `POST` | `/api/v1/admin/users/{userId}/suspensions` | 7일 동안 정지한다 | 관리자 | 관리자 – 사용자 조치 2 · 3 |
| `PUT` | `/api/v1/admin/users/{userId}/suspensions/{suspensionId}/lift` | 끝나기 전의 정지를 해제한다 | 관리자 | 관리자 – 사용자 조치 4 |
| `POST` | `/api/v1/admin/users/{userId}/profile-image-removals` | 프로필 사진을 지우고 사유를 남긴다 | 관리자 | 관리자 – 사용자 조치 5 |
| `GET` | `/api/v1/admin/operators` | 운영자 목록을 준다 | 관리자 | 관리자 – 운영자 1 |
| `POST` | `/api/v1/admin/operators/candidate` | 이메일로 계정 하나를 찾는다 | 관리자 | 관리자 – 운영자 2 |
| `POST` | `/api/v1/admin/operators` | 운영자로 지정한다 | 관리자 | 관리자 – 운영자 2 · 3 |
| `DELETE` | `/api/v1/admin/operators/{userId}` | 운영자에서 뺀다 | 관리자 | 관리자 – 운영자 4 |
| `POST` | `/api/v1/admin/notices` | 공지를 올리고 모든 사용자에게 알린다 | 관리자 | 관리자 – 공지 2 · 4 |
| `PUT` | `/api/v1/admin/notices/{noticeId}` | 공지를 고친다 | 관리자 | 관리자 – 공지 2 |
| `DELETE` | `/api/v1/admin/notices/{noticeId}` | 공지를 지운다 | 관리자 | 관리자 – 공지 3 |
| `POST` | `/api/v1/admin/interests` | 새 관심사를 더한다 | 관리자 | 관리자 – 관심사 3 |
| `PUT` | `/api/v1/admin/interests/{interestId}` | 관심사의 이름을 고친다 | 관리자 | 관리자 – 관심사 2 |
| `POST` | `/api/v1/admin/intro-questions` | 자기소개 질문을 더한다 | 관리자 | 관리자 – 기능 목록 2 |
| `PUT` | `/api/v1/admin/intro-questions/{introQuestionId}` | 자기소개 질문을 고친다 | 관리자 | 관리자 – 기능 목록 4 |
| `POST` | `/api/v1/admin/terms` | 다음 학기를 연다 | 관리자 | 관리자 – 새 학기 2 |
| `GET` | `/api/v1/admin/dashboard` | 현황 숫자를 준다 | 관리자 | 관리자 – 현황 1 ~ 4 |
| `GET` | `/api/v1/admin/weekly-metrics` | 집계해 둔 주간 지표를 준다 | 관리자 | 관리자 – 지표 1 ~ 4 |
| `POST` | `/api/v1/admin/weekly-metrics/refresh` | 주간 지표를 지금 다시 집계한다 | 관리자 | 관리자 – 지표 5 |

## 영역 규칙

### 관리자만 부를 수 있다

`/api/v1/admin/`으로 시작하는 주소는 모두 관리자 역할(`user.role`이 `ADMIN`)만 부를 수 있다.

| 부른 사람 | 응답 |
|---|---|
| 로그인하지 않음 | `401`과 `UNAUTHENTICATED` |
| 로그인했지만 관리자가 아님 | `403`과 `FORBIDDEN`. 주소나 대상이 있는지 보기 전에 답한다 |
| 관리자 | 아래 각 API |

- 역할은 로그인할 때 세션에 담는다. 역할을 받은 뒤에는 다시 로그인해야 적용된다.
- 역할을 빼는 것은 바로 적용된다. 관리자 API는 부를 때마다 그 계정이 지금도 관리자인지 DB에서 다시 본다. 세션에는 관리자 역할이 남아 있어도 DB에서 빠졌으면 `403`과 `FORBIDDEN`이다. [운영자에서 빼기](#delete-apiv1adminoperatorsuserid)는 그 계정의 세션도 지운다.
- 프론트엔드는 [`GET /api/v1/me`](02-auth.md#get-apiv1me)의 `role`을 보고 관리자가 아니면 관리자 화면 대신 없는 주소 화면을 보여 준다(명세 기능 목록 1).
- 관리자도 온보딩과 새 학기 선택을 마쳐야 부를 수 있다. 마치지 않았으면 `403`과 `ONBOARDING_INCOMPLETE` · `NEW_TERM_INCOMPLETE`다.

### 기수와 SSAFY 인증

- 기수는 `generation` 테이블에 있다. 기수마다 SSAFY 인증이 켜져 있거나 꺼져 있다. 새로 더한 기수는 꺼져 있다.
- 켜진 기수만 가입 화면에서 고를 수 있다([`GET /api/v1/generations`](00-common.md#get-apiv1generations)의 `canVerify`). 꺼진 기수로 [`POST /api/v1/ssafy-verifications`](02-auth.md#post-apiv1ssafy-verifications)를 부르면 `400`과 `INVALID_INPUT`이다.
- 끄는 것은 새 가입만 막는다. 이미 가입한 사람, 추천 친구 설정, 진행 중인 가입의 "땅굴 파기"(코드를 이미 받은 사람)에는 영향이 없다.
- **켜진 기수에는 웹후크가 하나 이상 있어야 한다.** 웹후크가 없는 기수는 켤 수 없고, 켜진 기수의 마지막 웹후크는 지울 수 없다. 둘 다 `409`와 `GENERATION_WEBHOOK_REQUIRED`다.
- 바꾼 것은 서버를 다시 띄우지 않아도 다음 요청부터 쓰인다.
- 기수는 지울 수 없다. 그 기수로 가입한 계정이 남기 때문이다.

### 웹후크 주소는 비밀값이다

웹후크 주소를 아는 사람은 그 웹후크를 만든 팀원 이름으로 Mattermost DM을 보낼 수 있다.

- 주소 전체는 등록할 때 한 번 받고, 어느 API도 다시 주지 않는다. 주소의 끝 4글자(`urlTail`)와 등록할 때 적은 메모로 알아본다.
- 주소를 고치는 API는 없다. 지우고 새로 등록한다.
- 서버는 주소를 로그에 남기지 않는다. 누가(관리자 id) 어느 기수에 무엇을 했는지만 남긴다.

### 신고 처리

- 신고 한 건이 아니라 **대상**(글 · 댓글 · 방명록 글 · 사용자)을 처리한다. 한 번 처리하면 그 대상의 닫지 않은 신고가 모두 닫힌다.
- 처리는 복구(`RESTORE`), 삭제(`DELETE`), 문제없음(`DISMISS`) 세 가지다. 대상의 상태에 따라 할 수 있는 것이 다르고, 서버가 `allowedActions`로 알려 준다([표](#처리할-수-있는-것)).
- 누가 언제 무엇을 왜 했는지는 `report_action`에 남고 지우지 않는다.
- 이 API는 커뮤니티의 글 · 댓글뿐 아니라 **방명록 글(들판 · 땅굴 영역)의 상태도 바꾼다.** 신고가 네 종류의 대상을 한 테이블로 받고 가리는 것도 신고 API가 하므로([신고](08-community.md#post-apiv1reports)), 되돌리거나 지우는 것도 한 곳에서 한다. 방명록 글은 그 영역의 코드(`GuestbookReportService`)를 거쳐서만 바꾼다.
- **신고한 사람**은 [상세](#get-apiv1adminreport-targetstargettypetargetid)의 `reports[].reporter`로만 준다(명세 신고 처리 6, KAN-160). 목록에는 담지 않는다. [사용자 표시](00-common.md#사용자-표시) 모양이라 닉네임과 소속까지이고, 이메일, Mattermost ID 같은 계정 정보는 담지 않는다.
- 신고당한 사람에게는 누가 신고했는지 알리지 않는다. 신고당한 사람이 관리자여도 같다. 부른 관리자가 그 대상의 신고당한 사람(`target.owner`)이면 `reports[].reporter`는 모두 `null`이다. 신고당한 사람을 알 수 없는 대상(`target.owner`가 `null`. 쓴 사람이나 땅굴 주인이 지운 방명록 글)은 부른 관리자가 그 글을 쓴 사람일 수 있으므로 어느 관리자에게나 `null`이다. 일반 사용자가 부르는 API, 알림, 실시간 소식에는 신고한 사람을 담지 않는다([신고](08-community.md#post-apiv1reports), [알림](09-notification.md)).

### 사용자 조치

- 사용자를 이름으로 찾는 API는 없다. 신고 처리의 `owner.id`(신고당한 사람)나 상세의 `reports[].reporter.id`(신고한 사람)로만 연다(명세 사용자 조치 1).
- 정지는 늘 **7일**이다. 사유는 목록에서 고르고 한 줄을 덧붙일 수 있다. 서버는 둘을 `고른 사유` 또는 `고른 사유: 덧붙인 글`로 합쳐 `user_suspension.reason`에 저장하고, 정지된 사람이 로그인할 때 그대로 보여 준다([로그인](02-auth.md)의 `ACCOUNT_SUSPENDED`).

  | `reason` | 저장하는 글 |
  |---|---|
  | `SPAM` | 스팸·홍보 |
  | `ABUSE` | 욕설·비하·괴롭힘 |
  | `OBSCENE` | 음란물 |
  | `SERVICE_ABUSE` | 서비스 악용 |
  | `PRIVACY_EXPOSURE` | 개인정보 노출 |
  | `ETC` | 기타 |

- 정지하면 그 사람의 세션을 모든 기기에서 지운다. 그래도 남은 세션(정지와 같은 순간에 로그인한 경우)은 다음 요청에서 지워지고 `401 UNAUTHENTICATED`가 된다([공통 규칙의 로그인](../api-convention.md#로그인)). 정지된 동안에는 로그인할 수 없고, 7일이 지나거나 관리자가 해제하면 다시 로그인할 수 있다.
- 자기 자신과 다른 관리자는 정지할 수 없다. 관리자를 정지하려면 먼저 [운영자에서 뺀다](#운영자).
- 정지 기록은 지우지 않는다. 해제하면 해제한 시각 · 관리자 · 사유가 같은 줄에 남는다.
- 이메일, Mattermost ID 같은 계정 정보는 담지 않는다.

### 운영자

- 운영자는 관리자 역할(`user.role`이 `ADMIN`)이 있는 활동 중인 계정이다. 운영자는 한 종류이고, 운영자 누구나 다른 운영자를 지정하고 뺄 수 있다.
- 첫 운영자는 DB에서 직접 지정한다([테스트 서버](../infra/test-server.md)). 그다음부터는 이 API로 한다.
- 지정할 계정은 이메일로 찾는다. 가입 이메일(`user.email`)이나 Google 이메일(`user.google_email`)이 **전체가 같은** 계정 하나만 준다(대소문자는 가리지 않는다). 일부만 적어 여러 명을 찾는 검색은 없다. 이메일이 주소나 서버 로그에 남지 않게 `POST`의 본문으로 받는다.
- 지정할 수 있는 계정은 온보딩을 마친 활동 중인 계정이다. 탈퇴한 계정, 정지 중인 계정, 온보딩을 마치지 않은 계정은 지정할 수 없다.
- 지정은 그 사람의 세션을 건드리지 않는다. 그 사람이 다시 로그인하면 관리자다. 빼기는 그 사람의 세션을 모든 기기에서 지운다(커밋한 뒤에 한 번 더). 다시 로그인하면 일반 계정이다.
- 자기 자신은 뺄 수 없다. 빼기는 활동 중인 관리자 계정을 모두 잠그고 하므로, 두 운영자가 동시에 서로를 빼도 하나만 성공하고 운영자가 0명이 되지 않는다.
- 지정과 빼기는 계정을 잠근 뒤 부른 사람이 지금도 관리자인지 한 번 더 본다. 아니면 `403 FORBIDDEN`이다(두 운영자가 동시에 서로를 뺀 경우의 나중 것).
- 지정과 빼기는 `admin_role_history`에 누가 누구를 언제 했는지 남기고 지우지 않는다. 사유는 받지 않는다. DB에서 직접 바꾼 것은 남지 않는다.
- 응답의 이메일은 운영자와, 이메일 전체를 정확히 적어 찾은 그 한 계정의 것만 나간다.

### 공지

- 공지의 목록과 한 건 읽기는 관리자도 사용자와 같은 [`GET /api/v1/notices`](10-settings.md#get-apiv1notices), [`GET /api/v1/notices/{noticeId}`](10-settings.md#get-apiv1noticesnoticeid)를 쓴다. 명세의 목록 항목(분류, 제목, 올린 날짜)이 같다.
- 분류는 `NOTICE`(공지), `UPDATE`(업데이트), `EVENT`(이벤트) 가운데 하나다. 본문은 줄바꿈만 있는 글이다.
- 공지를 **올릴 때만** 공지 알림(`NOTICE_PUBLISHED`)을 만든다. 받는 사람은 탈퇴하지 않은 모든 계정이고, [알림을 만들 때의 규칙](09-notification.md#알림을-만들-때의-규칙)대로 올린 관리자와 공지 알림을 끈 사람은 받지 않는다. 고칠 때는 알림을 다시 만들지 않는다.
- 고치기와 지우기는 그 공지의 줄을 잠그고 한다. 같은 공지에 둘이 동시에 오면 차례로 처리되어, 지운 뒤에 온 고치기는 `404 NOTICE_NOT_FOUND`다.
- 지운 공지는 줄을 남기고 `deleted_at`을 채운다. 이미 간 공지 알림은 그대로 두고, 그 알림의 `target.title`은 `null`이 된다.

### 관심사

- 목록은 관리자도 사용자와 같은 [`GET /api/v1/interest-categories`](00-common.md#get-apiv1interest-categories)를 쓴다. 대분류별 세부 관심사의 id, 코드, 이름, 고른 사람 수가 있다.
- 세부 관심사마다 바뀌지 않는 코드(`interest.code`)가 있다. 앱은 이 코드로 가구 · 무드를 고른다. 이름을 고쳐도 코드는 그대로라 그 관심사를 고른 사람의 관심사 · 가구 · 땅굴 무드가 변하지 않는다.
- 새 관심사의 가구는 코드로 정한다. 관리자 화면이 앱에 들어 있는 가구 가운데 아직 관심사에 붙지 않은 것을 보여 주고, 고른 가구의 코드를 `code`로 보낸다. 서버는 그 코드의 가구가 앱에 있는지 모른다. 앱에 가구가 없는 코드의 관심사는 이름만 보인다.
- 이름과 코드는 다른 관심사와 겹칠 수 없다. 대분류가 달라도, 숨긴 관심사(기타언어)와도 겹칠 수 없다.
- 이름과 코드는 서로도 겹칠 수 없다. 이름이 어느 관심사의 코드와 같은 글자(`coffee` …)이면 `409 INTEREST_NAME_DUPLICATED`, 새 코드가 어느 관심사의 이름과 같은 글자이면 `409 INTEREST_CODE_DUPLICATED`다. 앱이 관심사를 코드로도 이름으로도 찾기 때문에, 같은 글자가 둘을 가리키면 다른 관심사의 가구가 놓인다.
- 새 관심사는 그 대분류의 맨 뒤에 붙는다(`display_order`가 그 대분류에서 가장 큰 값 + 1. 숨긴 관심사의 `999`는 세지 않는다).
- 숨기기, 지우기, 순서 바꾸기, 대분류 이름 고치기는 없다.

### 자기소개 질문

- 목록은 관리자도 사용자와 같은 [`GET /api/v1/intro-questions`](00-common.md#get-apiv1intro-questions)를 쓴다. 필터(전체 / TMI / 관심사)는 `type`으로 하거나 받은 목록에서 한다.
- 관심사 질문(`INTEREST`)은 대분류가 꼭 있고, TMI 질문(`TMI`)은 대분류가 없다.
- 고치면 문구, 종류, 대분류가 보낸 값으로 바뀐다. 이미 그 질문에 답한 사람의 답(`user_answer`)은 그대로 두고, 그 답에는 고친 문구가 보인다.
- 숨기기와 지우기는 없다. 관심사 질문 60%, TMI 질문 40%의 비율은 서버가 강제하지 않는다. 관리자 화면이 지금 비율을 보여 준다.

### 새 학기

- 학기는 연도와 반기(`half`. 1은 상반기, 2는 하반기)다. 지금 학기와 지난 학기는 사용자와 같은 [`GET /api/v1/terms`](00-common.md#get-apiv1terms)로 읽는다. 첫 번째가 지금 학기다.
- 열 수 있는 것은 지금 학기의 **다음 학기** 하나다. 2026 하반기 다음은 2027 상반기, 그다음은 2027 하반기다.
- 열면 그 순간부터 그 학기가 지금 학기다. 캠퍼스-층마다 새 들판이 생기고(들판은 학기와 캠퍼스-층의 짝이라 따로 만드는 것이 없다), 땅굴이 있는 사용자는 다음 요청부터 `403 NEW_TERM_INCOMPLETE`를 받아 캠퍼스 · 층을 다시 고른다([05 탐색 · 방문](05-explore-visit.md#post-apiv1meburrowmove)).
- 땅굴이 있는 관리자도 같다. 학기를 연 뒤에는 캠퍼스 · 층을 고르기 전까지 관리자 API가 `403 NEW_TERM_INCOMPLETE`다.
- 연 학기는 닫거나 되돌릴 수 없다. 정해 둔 날짜에 저절로 열리지 않는다.
- 누가 열었는지는 서버 로그에만 남긴다(명세: 새 학기는 처리 기록을 따로 남기지 않는다).

### 현황

- 날짜는 한국 시간으로 자른다. "오늘"은 한국 시간 0시부터, "이번 주"는 월요일 0시부터다.
- **가입자**는 탈퇴하지 않은 계정이다. 온보딩 중인 계정도 센다. 관리자 계정은 뺀다.
- **방문자**는 그 기간에 하루라도 접속한 계정 수다. 로그인한 채로 API를 한 번이라도 부르면(정지 · 온보딩 · 새 학기 검사에 막히지 않은 요청) 그 날 접속한 것이다. 관리자 계정은 뺀다. 접속한 뒤 탈퇴한 계정은 그대로 센다.
- 접속 기록은 KAN-100을 배포한 날부터 쌓인다. 그 전의 날은 0이다.
- **처리 안 된 신고 대상 수**는 [`GET /api/v1/admin/report-targets?status=OPEN`](#get-apiv1adminreport-targets)의 `totalItems`와 같다.
- **캠퍼스 · 기수별**은 가입자를 프로필의 캠퍼스 · 기수로 묶은 것이다. 사람이 없는 캠퍼스 · 기수도 0으로 준다.

### 지표

- 한 주는 한국 시간 월요일 0시부터 다음 월요일 0시 전까지다. 주는 그 주의 월요일 날짜(`weekStart`)로 가리킨다.
- 숫자는 미리 세어 [`weekly_metric`](../db/metrics.md)에 둔 것을 준다. 조회할 때 세지 않는다. 서버가 매일 05:10(한국 시간)에 이번 주를 포함한 최근 6주를 다시 세어 그 주의 줄을 통째로 바꾼다. 그보다 오래된 주는 건드리지 않으므로 원본(행동 기록 1년, 알림 30일)이 지워져도 숫자가 남는다.
- 지표의 이름(`metric`)과 세는 법은 [주간 지표 DB](../db/metrics.md#지표)에 있다. 어떤 줄을 어떤 말로 보일지는 화면이 정한다.
- `complete`가 `false`면 관찰 기간이 끝나지 않아 다음 집계에서 바뀔 수 있는 숫자다. 이번 주의 숫자, 7일 안의 재방문(그 주가 끝나고 7일 뒤), 대화 요청 수락(5일 뒤), 가입 뒤 4주차 잔존(4주 뒤) 같은 것이다.
- 관리자 계정이 한 일은 세지 않는다. 방문 흐름으로 세는 지표(로그인 · 가입 단계, 버튼)도 계정이 붙은 줄이 관리자의 것이면 뺀다. 로그인하기 전의 줄은 누구인지 몰라 빼지 못한다. 자세한 기준은 [주간 지표 DB](../db/metrics.md#세는-기준)에 있다.

## GET /api/v1/admin/generations

기수와 기수마다의 웹후크를 준다. 관리자 화면의 "SSAFY 인증"을 열 때와, 아래 API로 바꾼 뒤에 부른다.

- 로그인: 관리자
- 명세: 관리자 – SSAFY 인증 1 · 3

### 요청

없다.

```text
GET /api/v1/admin/generations
```

### 응답 `data`

| 이름 | 타입 | 설명 | 값이 오는 곳 |
|---|---|---|---|
| `items` | 목록 | 기수 목록 | |
| `items[].generation` | 숫자 | 기수 | `generation.number` |
| `items[].isVerificationEnabled` | 참/거짓 | SSAFY 인증이 켜져 있는지 | 계산: `generation.verification_enabled_at`에 값이 있으면 참 |
| `items[].webhooks` | 목록 | 그 기수의 웹후크. 없으면 `[]` | |
| `items[].webhooks[].id` | 숫자 | 웹후크 id | `mattermost_webhook.id` |
| `items[].webhooks[].memo` | 문자열 | 등록할 때 적은 메모 | `mattermost_webhook.memo` |
| `items[].webhooks[].urlTail` | 문자열 | 주소의 끝 4글자 | 계산: `mattermost_webhook.url`의 끝 4글자 |
| `items[].webhooks[].createdAt` | 시각 | 등록한 시각 | `mattermost_webhook.created_at` |

### 주는 방식

- 등록된 기수를 모두 준다. 큰 기수부터다.
- 웹후크는 등록한 순서다. 코드를 보낼 때 돌아가며 쓰는 순서와 같다.
- 나누지 않고 한 번에 모두 준다.

### 응답 예시

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "generation": 16,
        "isVerificationEnabled": true,
        "webhooks": [
          { "id": 3, "memo": "준환 계정", "urlTail": "x7kq", "createdAt": "2026-12-08T01:20:05Z" },
          { "id": 5, "memo": "예은 계정", "urlTail": "m2pd", "createdAt": "2026-12-08T01:24:41Z" }
        ]
      },
      { "generation": 15, "isVerificationEnabled": false, "webhooks": [] }
    ]
  },
  "error": null
}
```

### 에러

공통 에러 코드만 쓴다.

## POST /api/v1/admin/generations

새 기수를 더한다. 관리자 화면의 "기수 추가"를 누를 때 부른다.

- 로그인: 관리자
- 명세: 관리자 – SSAFY 인증 6

### 요청

| 위치 | 이름 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| 본문 | `generation` | 숫자 | ✓ | 기수. 1 ~ 99 |

```text
POST /api/v1/admin/generations
```

```json
{ "generation": 17 }
```

### 서버가 하는 일

1. 입력값의 모양을 본다. 어긋나면 `400`과 `INVALID_INPUT`.
2. 같은 기수가 이미 있으면 `409`와 `GENERATION_DUPLICATED`.
3. `generation`에 한 줄을 넣는다. `number`는 받은 기수, `verification_enabled_at`은 비워 둔다(꺼진 상태).

### 응답 `data`

성공하면 `201`이다. [`GET /api/v1/admin/generations`](#get-apiv1admingenerations)의 `items[]` 하나와 같은 모양이다.

### 응답 예시

```json
{
  "success": true,
  "data": { "generation": 17, "isVerificationEnabled": false, "webhooks": [] },
  "error": null
}
```

### 에러

| 상태 | `code` | 때 |
|---|---|---|
| `409` | `GENERATION_DUPLICATED` | 이미 있는 기수 |

## PUT /api/v1/admin/generations/{generation}/verification

그 기수의 SSAFY 인증을 켠다. 켜면 가입 화면의 기수 목록에 나온다. 관리자 화면에서 기수의 스위치를 켤 때 부른다.

- 로그인: 관리자
- 명세: 관리자 – SSAFY 인증 2

### 요청

| 위치 | 이름 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| 경로 | `generation` | 숫자 | ✓ | 기수(15). id가 아니다 |

```text
PUT /api/v1/admin/generations/15/verification
```

### 서버가 하는 일

1. 그 기수가 없으면 `404`와 `GENERATION_NOT_FOUND`.
2. 그 기수에 웹후크가 하나도 없으면 `409`와 `GENERATION_WEBHOOK_REQUIRED`.
3. `generation.verification_enabled_at`에 지금 시각을 넣는다. 이미 켜져 있으면 그대로 두고 성공으로 답한다.

같은 기수의 켜기 · 끄기와 웹후크 등록 · 삭제가 겹치면 하나씩 차례로 처리한다.

### 응답 `data`

`null`이다.

### 응답 예시

```json
{ "success": true, "data": null, "error": null }
```

### 에러

| 상태 | `code` | 때 |
|---|---|---|
| `404` | `GENERATION_NOT_FOUND` | 없는 기수 |
| `409` | `GENERATION_WEBHOOK_REQUIRED` | 그 기수에 웹후크가 없음 |

## DELETE /api/v1/admin/generations/{generation}/verification

그 기수의 SSAFY 인증을 끈다. 끄면 가입 화면의 기수 목록에서 빠진다. 관리자 화면에서 기수의 스위치를 끌 때 부른다.

- 로그인: 관리자
- 명세: 관리자 – SSAFY 인증 2

### 요청

| 위치 | 이름 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| 경로 | `generation` | 숫자 | ✓ | 기수 |

```text
DELETE /api/v1/admin/generations/15/verification
```

### 서버가 하는 일

1. 그 기수가 없으면 `404`와 `GENERATION_NOT_FOUND`.
2. `generation.verification_enabled_at`을 비운다. 이미 꺼져 있어도 성공으로 답한다. 웹후크는 그대로 둔다.

### 응답 `data`

`null`이다.

### 응답 예시

```json
{ "success": true, "data": null, "error": null }
```

### 에러

| 상태 | `code` | 때 |
|---|---|---|
| `404` | `GENERATION_NOT_FOUND` | 없는 기수 |

## POST /api/v1/admin/generations/{generation}/webhooks

그 기수 Mattermost의 Incoming Webhook을 등록한다. 등록하면 다음 인증 코드부터 이 웹후크도 돌아가며 쓴다. 관리자 화면의 "웹후크 등록"을 누를 때 부른다.

- 로그인: 관리자
- 명세: 관리자 – SSAFY 인증 4

### 요청

| 위치 | 이름 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| 경로 | `generation` | 숫자 | ✓ | 기수 |
| 본문 | `url` | 문자열 | ✓ | Incoming Webhook 주소. `https://`로 시작하고 공백이 없어야 한다. 500자까지. 앞뒤 공백은 뗀다 |
| 본문 | `memo` | 문자열 | ✓ | 누구 계정에서 만든 웹후크인지 알아보는 메모. 1 ~ 20자. 앞뒤 공백은 뗀다 |

```text
POST /api/v1/admin/generations/16/webhooks
```

```json
{ "url": "https://<그 기수 Mattermost 주소>/hooks/<웹후크 키>", "memo": "준환 계정" }
```

### 서버가 하는 일

1. 입력값의 모양을 본다. 어긋나면 `400`과 `INVALID_INPUT`.
2. 그 기수가 없으면 `404`와 `GENERATION_NOT_FOUND`.
3. 그 기수에 같은 주소가 이미 있으면 `409`와 `MATTERMOST_WEBHOOK_DUPLICATED`.
4. `mattermost_webhook`에 한 줄을 넣는다(`generation_id`, `url`, `memo`).

주소가 실제로 되는 웹후크인지는 보지 않는다. 등록한 뒤 [시험 발송](#post-apiv1admingenerationsgenerationwebhookswebhookidtest-messages)으로 확인한다. 등록해도 기수가 켜지지는 않는다.

### 응답 `data`

성공하면 `201`이다. [`GET /api/v1/admin/generations`](#get-apiv1admingenerations)의 `items[].webhooks[]` 하나와 같은 모양이다. 주소 전체는 주지 않는다.

### 응답 예시

```json
{
  "success": true,
  "data": { "id": 3, "memo": "준환 계정", "urlTail": "x7kq", "createdAt": "2026-12-08T01:20:05Z" },
  "error": null
}
```

### 에러

| 상태 | `code` | 때 |
|---|---|---|
| `404` | `GENERATION_NOT_FOUND` | 없는 기수 |
| `409` | `MATTERMOST_WEBHOOK_DUPLICATED` | 그 기수에 이미 등록한 주소 |

## DELETE /api/v1/admin/generations/{generation}/webhooks/{webhookId}

웹후크를 지운다. 지우면 다음 인증 코드부터 쓰지 않는다. 관리자 화면에서 웹후크의 "삭제"를 누를 때 부른다.

- 로그인: 관리자
- 명세: 관리자 – SSAFY 인증 3

### 요청

| 위치 | 이름 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| 경로 | `generation` | 숫자 | ✓ | 기수 |
| 경로 | `webhookId` | 숫자 | ✓ | 웹후크 id |

```text
DELETE /api/v1/admin/generations/16/webhooks/3
```

### 서버가 하는 일

1. 그 기수가 없으면 `404`와 `GENERATION_NOT_FOUND`.
2. 그 기수에 그 웹후크가 없으면 `404`와 `MATTERMOST_WEBHOOK_NOT_FOUND`. 다른 기수의 웹후크 id를 보내도 같다.
3. 그 기수의 SSAFY 인증이 켜져 있고 이것이 마지막 웹후크면 `409`와 `GENERATION_WEBHOOK_REQUIRED`. 먼저 끈 뒤에 지운다.
4. `mattermost_webhook`의 그 줄을 지운다.

### 응답 `data`

`null`이다.

### 응답 예시

```json
{ "success": true, "data": null, "error": null }
```

### 에러

| 상태 | `code` | 때 |
|---|---|---|
| `404` | `GENERATION_NOT_FOUND` | 없는 기수 |
| `404` | `MATTERMOST_WEBHOOK_NOT_FOUND` | 그 기수에 없는 웹후크 |
| `409` | `GENERATION_WEBHOOK_REQUIRED` | SSAFY 인증이 켜진 기수의 마지막 웹후크 |

## POST /api/v1/admin/generations/{generation}/webhooks/{webhookId}/test-messages

그 웹후크로 부른 관리자 자신의 Mattermost에 시험 메시지를 보낸다. 웹후크가 되는지 확인하는 데 쓴다. 관리자 화면에서 웹후크의 "시험 보내기"를 누를 때 부른다.

- 로그인: 관리자
- 명세: 관리자 – SSAFY 인증 5

### 요청

| 위치 | 이름 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| 경로 | `generation` | 숫자 | ✓ | 기수 |
| 경로 | `webhookId` | 숫자 | ✓ | 웹후크 id |

```text
POST /api/v1/admin/generations/16/webhooks/3/test-messages
```

### 서버가 하는 일

1. 그 기수가 없으면 `404`와 `GENERATION_NOT_FOUND`. 그 기수에 그 웹후크가 없으면 `404`와 `MATTERMOST_WEBHOOK_NOT_FOUND`.
2. 그 웹후크 하나로 관리자의 Mattermost ID(`user.mattermost_id`)에게 "[디굴디굴] 16기 웹후크(준환 계정) 시험 메시지입니다."를 보낸다. 다른 웹후크로 넘기지 않는다.
3. 보내지 못하면 `503`과 `VERIFICATION_SEND_FAILED`. Mattermost가 `400`으로 답한 경우도 실패다.

저장하는 것은 없다.

- 가입자에게 코드를 보낼 때는 `400`을 "아이디가 틀림"으로 보고 성공으로 답하지만([Mattermost로 보내는 방법](02-auth.md#mattermost로-보내는-방법)), 여기서는 받는 아이디가 가입할 때 인증한 값이라 `400`이면 웹후크가 지워진 것이다.
- 관리자가 가입한 기수의 웹후크만 이렇게 확인할 수 있다. 다른 기수의 Mattermost 서버에는 관리자의 아이디가 없어, 웹후크가 멀쩡해도 `503`이 난다.

### 응답 `data`

`null`이다. 새로 만든 자원이 없어 `200`이다.

### 응답 예시

```json
{ "success": true, "data": null, "error": null }
```

### 에러

| 상태 | `code` | 때 |
|---|---|---|
| `404` | `GENERATION_NOT_FOUND` | 없는 기수 |
| `404` | `MATTERMOST_WEBHOOK_NOT_FOUND` | 그 기수에 없는 웹후크 |
| `503` | `VERIFICATION_SEND_FAILED` | 그 웹후크로 보내지 못함(지워진 웹후크, 연결 오류, 다른 기수의 웹후크) |

## GET /api/v1/admin/report-targets

신고를 대상별로 묶어 준다.

- 로그인: 관리자
- 명세: 관리자 – 신고 처리 1 · 2 · 3

### 요청

| 이름 | 위치 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| `status` | 쿼리 | 문자열 | 선택 | `OPEN`(닫지 않은 신고가 있는 대상, 기본값), `CLOSED`(신고를 모두 닫은 대상) |
| `ownerId` | 쿼리 | 정수 | 선택 | 주면 이 사람이 쓴 대상과 이 사람을 신고한 것만 준다. 사용자 조치 화면의 "받은 신고"가 쓴다. 없는 사람이면 빈 목록이다 |
| `page` | 쿼리 | 정수 | 선택 | 1부터. 기본값 1 |
| `size` | 쿼리 | 정수 | 선택 | 1 ~ 50. 기본값 20 |

### 응답 `data`

페이지 방식이다(`items`, `page`, `size`, `totalItems`, `totalPages`). `items`의 한 줄은 신고 대상 하나다.

| 이름 | 타입 | 설명 | 출처 |
|---|---|---|---|
| `targetType` | 문자열 | `POST`(글), `COMMENT`(댓글 · 답글), `MEMBER`(사용자), `GUESTBOOK`(방명록 글) | 저장: `report.target_type` |
| `targetId` | 정수 | 대상의 id | 저장: `report.target_id` |
| `targetState` | 문자열 | 대상의 지금 상태. `PUBLIC`(보임), `HIDDEN`(신고로 가려짐), `DELETED`(지워짐. 지운 방명록 글처럼 줄이 없는 것도). 사용자는 늘 `PUBLIC` | 계산: 대상의 `status` |
| `postId` | 정수 또는 null | 글이면 그 글, 댓글이면 달린 글의 id | 저장: `comment.post_id` |
| `title` | 문자열 또는 null | 글의 지금 제목. 글이 아니면 null | 저장: 가장 큰 버전의 `post_version.title` |
| `content` | 문자열 또는 null | 글 · 댓글 · 방명록 글의 지금 본문. 사용자와 지운 방명록 글은 null | 저장: 가장 큰 버전의 `content`, `guestbook_entry.content` |
| `owner` | [사용자 표시](00-common.md) 또는 null | 신고당한 사람(화면의 "신고당한 사람"). 대상을 쓴 사람이고, 사용자 신고면 그 사용자다. 알 수 없으면 null | 저장: 대상의 `author_id`. 지운 방명록 글은 `report_action.target_owner_id` |
| `ownerHistory` | 객체 또는 null | 그 사람의 이전 이력. `owner`가 null이면 null | 아래 |
| `ownerHistory.actionedCount` | 정수 | 이 사람의 글 · 댓글 · 방명록 글이 신고로 삭제된 횟수(대상 수) | 계산: `report_action`의 `REPORT_ACTIONED` 줄 |
| `ownerHistory.suspensionCount` | 정수 | 이 사람이 정지된 횟수. 해제한 정지도 센다 | 계산: `user_suspension`의 줄 수 |
| `reasons` | 문자열 배열 | 신고 사유(`SPAM`, `ABUSE`, `OBSCENE`, `ETC`). 겹치는 것은 한 번만 | 저장: `report.reason` |
| `reportCount` | 정수 | `OPEN`이면 닫지 않은 신고 수, `CLOSED`면 지금까지 받은 신고 수 | 계산 |
| `lastReportedAt` | 시각 | 가장 최근에 신고받은 시각 | 저장: `report.created_at` |
| `status` | 문자열 | `OPEN`, `CLOSED` | 계산: `RECEIVED`인 신고가 있는지 |
| `allowedActions` | 문자열 배열 | 지금 할 수 있는 처리(`RESTORE`, `DELETE`, `DISMISS`). `CLOSED`면 비어 있다 | 계산: [처리할 수 있는 것](#신고-처리) |
| `lastAction` | 객체 또는 null | 가장 최근 처리. 없으면 null | 저장: `report_action` |
| `lastAction.action` | 문자열 | `RESTORE`(복구), `DELETE`(삭제), `DISMISS`(문제없음) | 계산 |
| `lastAction.reason` | 문자열 | 처리 사유 | 저장: `report_action.reason` |
| `lastAction.admin` | 객체 | 처리한 관리자의 `id`와 `nickname`(탈퇴했으면 null) | 저장: `report_action.admin_id` |
| `lastAction.createdAt` | 시각 | 처리한 시각 | 저장: `report_action.created_at` |

### 주는 방식

- `OPEN`은 최근에 신고받은 대상부터, `CLOSED`는 최근에 닫은 대상부터 준다.
- 신고한 사람은 목록에 담지 않는다. [상세](#get-apiv1adminreport-targetstargettypetargetid)의 `reports[].reporter`로 준다(명세 신고 처리 6).
- 이메일, Mattermost ID는 담지 않는다. 채팅 대화도 볼 수 없다(명세 신고 처리 2).
- 지워진 글 · 댓글은 본문을 그대로 준다(줄이 남아 있다). 지운 방명록 글은 줄이 없어 본문이 null이다.

### 응답 예시

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "targetType": "POST",
        "targetId": 903,
        "targetState": "HIDDEN",
        "postId": 903,
        "title": "주말 러닝 모임 후기",
        "content": "지난 주말에 다녀왔어요.",
        "owner": { "id": 31, "nickname": "두더지왕", "profileImageUrl": null, "mole": { "head": "CAP_RED", "face": null, "neck": null, "hand": null }, "campusName": "서울", "generation": 14, "floor": 2, "isWithdrawn": false },
        "ownerHistory": { "actionedCount": 0, "suspensionCount": 0 },
        "reasons": ["SPAM", "ETC"],
        "reportCount": 3,
        "lastReportedAt": "2026-12-08T02:10:11Z",
        "status": "OPEN",
        "allowedActions": ["RESTORE", "DELETE"],
        "lastAction": null
      }
    ],
    "page": 1,
    "size": 20,
    "totalItems": 1,
    "totalPages": 1
  },
  "error": null
}
```

### 에러

| 상태 | `code` | 언제 |
|---|---|---|
| `400` | `INVALID_INPUT` | `status`가 목록에 없음, `page`가 1보다 작음, `size`가 1 ~ 50이 아님 |

## GET /api/v1/admin/report-targets/{targetType}/{targetId}

신고 대상 하나를 자세히 준다. 고치기 전 버전, 받은 신고 하나하나와 신고한 사람, 처리 기록이 더해진다.

- 로그인: 관리자
- 명세: 관리자 – 신고 처리 2 · 3 · 6

### 요청

| 이름 | 위치 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| `targetType` | 경로 | 문자열 | 필수 | `POST`, `COMMENT`, `MEMBER`, `GUESTBOOK` |
| `targetId` | 경로 | 정수 | 필수 | 대상의 id |

### 응답 `data`

| 이름 | 타입 | 설명 | 출처 |
|---|---|---|---|
| `target` | 객체 | 목록의 한 줄과 같은 모양 | 위 |
| `versions[]` | 배열 | 글 · 댓글의 버전. 번호 순(1이 처음 쓴 것). 그 밖의 대상은 비어 있다 | 저장: `post_version`, `comment_version` |
| `versions[].version` | 정수 | 버전 번호 | 저장 |
| `versions[].title` | 문자열 또는 null | 그 버전의 제목. 댓글이면 null | 저장 |
| `versions[].content` | 문자열 | 그 버전의 본문 | 저장 |
| `versions[].createdAt` | 시각 | 그 버전을 쓴 시각 | 저장 |
| `reports[]` | 배열 | 이 대상이 받은 신고. 접수한 순서 | 저장: `report` |
| `reports[].id` | 정수 | 신고의 id | 저장 |
| `reports[].reporter` | [사용자 표시](00-common.md#사용자-표시) 또는 null | 신고한 사람. 탈퇴했으면 `id`와 `isWithdrawn`만 값이 있다. 부른 관리자가 이 대상의 신고당한 사람이거나, 신고당한 사람을 알 수 없는 대상(`target.owner`가 null)이면 null | 저장: `report.reporter_id` |
| `reports[].reason` | 문자열 | `SPAM`, `ABUSE`, `OBSCENE`, `ETC` | 저장 |
| `reports[].detail` | 문자열 또는 null | 기타 사유. `ETC`일 때만 | 저장 |
| `reports[].targetVersion` | 정수 또는 null | 신고 당시 보이던 버전의 번호. 글 · 댓글에만 | 저장 |
| `reports[].createdAt` | 시각 | 접수한 시각 | 저장 |
| `reports[].closing` | 객체 또는 null | 이 신고를 닫은 처리. 아직 닫지 않았으면 null | 저장: `report_action` |
| `reports[].closing.result` | 문자열 | `ACTIONED`(대상을 지우고 닫음), `DISMISSED`(대상을 두거나 복구하고 닫음) | 저장: `report_action.action_type` |
| `reports[].closing.reason` | 문자열 | 처리 사유 | 저장 |
| `reports[].closing.admin` | 객체 | 처리한 관리자의 `id`와 `nickname` | 저장 |
| `reports[].closing.createdAt` | 시각 | 처리한 시각 | 저장 |
| `restores[]` | 배열 | 이 대상을 복구한 기록. 오래된 것부터 | 저장: `report_action`의 `TARGET_RESTORED` |
| `restores[].reason` | 문자열 | 복구 사유 | 저장 |
| `restores[].admin` | 객체 | 복구한 관리자의 `id`와 `nickname` | 저장 |
| `restores[].createdAt` | 시각 | 복구한 시각 | 저장 |

### 주는 방식

- `reports[].reporter`는 닫은 신고에도 준다. 이메일, Mattermost ID는 담지 않는다.
- 부른 관리자가 이 대상의 신고당한 사람(`target.owner`)이면 `reports[].reporter`는 모두 `null`이다. 신고당한 사람에게는 누가 신고했는지 알리지 않기 때문이다(명세 신고 처리 6). 다른 관리자에게는 준다.
- 신고당한 사람을 알 수 없는 대상(`target.owner`가 `null`)은 `reports[].reporter`가 어느 관리자에게나 `null`이다. 쓴 사람이나 땅굴 주인이 지운 방명록 글이 그렇다. 줄이 없어 누가 쓴 글인지 알 수 없고, 부른 관리자가 그 글을 쓴 사람일 수 있기 때문이다. 관리자가 신고를 처리한 적이 있는 방명록 글은 지워져도 쓴 사람이 `report_action.target_owner_id`에 남아 있으므로 위 규칙대로 준다.
- 신고한 사람이 탈퇴해도 신고는 남는다([탈퇴할 때 하는 일](10-settings.md#탈퇴할-때-하는-일)). 프로필을 지웠으므로 닉네임과 소속은 `null`이다.

### 응답 예시

```json
{
  "success": true,
  "data": {
    "target": { "targetType": "COMMENT", "targetId": 77, "targetState": "PUBLIC", "postId": 903, "title": null, "content": "고친 댓글", "owner": { "id": 31, "nickname": "두더지왕", "profileImageUrl": null, "mole": { "head": null, "face": null, "neck": null, "hand": null }, "campusName": "서울", "generation": 14, "floor": 2, "isWithdrawn": false }, "ownerHistory": { "actionedCount": 1, "suspensionCount": 0 }, "reasons": ["ABUSE"], "reportCount": 1, "lastReportedAt": "2026-12-08T02:10:11Z", "status": "CLOSED", "allowedActions": [], "lastAction": { "action": "DISMISS", "reason": "문제없는 댓글", "admin": { "id": 1, "nickname": "운영두더지" }, "createdAt": "2026-12-08T03:00:00Z" } },
    "versions": [
      { "version": 1, "title": null, "content": "처음 댓글", "createdAt": "2026-12-07T11:00:00Z" },
      { "version": 2, "title": null, "content": "고친 댓글", "createdAt": "2026-12-07T11:05:00Z" }
    ],
    "reports": [
      {
        "id": 17,
        "reporter": { "id": 44, "nickname": "새벽산책", "profileImageUrl": null, "mole": { "head": null, "face": null, "neck": null, "hand": null }, "campusName": "서울", "generation": 14, "floor": 3, "isWithdrawn": false },
        "reason": "ABUSE", "detail": null, "targetVersion": 1, "createdAt": "2026-12-08T02:10:11Z",
        "closing": { "result": "DISMISSED", "reason": "문제없는 댓글", "admin": { "id": 1, "nickname": "운영두더지" }, "createdAt": "2026-12-08T03:00:00Z" }
      }
    ],
    "restores": []
  },
  "error": null
}
```

### 에러

| 상태 | `code` | 언제 |
|---|---|---|
| `400` | `INVALID_INPUT` | `targetType`이 목록에 없음 |
| `404` | `REPORT_TARGET_NOT_FOUND` | 신고받은 적이 없는 대상 |

## POST /api/v1/admin/report-targets/{targetType}/{targetId}/actions

신고된 대상을 처리하고, 그 대상의 닫지 않은 신고를 모두 닫는다.

- 로그인: 관리자
- 명세: 관리자 – 신고 처리 4 · 5

### 요청

| 이름 | 위치 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| `targetType` | 경로 | 문자열 | 필수 | `POST`, `COMMENT`, `MEMBER`, `GUESTBOOK` |
| `targetId` | 경로 | 정수 | 필수 | 대상의 id |
| `action` | 본문 | 문자열 | 필수 | `RESTORE`(복구), `DELETE`(삭제), `DISMISS`(문제없음) |
| `reason` | 본문 | 문자열 | 필수 | 처리 사유. 앞뒤 공백을 빼고 1 ~ 200자 |

```json
{ "action": "RESTORE", "reason": "문제없는 글" }
```

### 서버가 하는 일

1. 대상을 잠근다(글 · 댓글 · 방명록 글). 신고를 받는 쪽과 같은 순서라, 처리하는 동안 들어온 신고는 처리 뒤에 새로 세어진다.
2. 그 대상의 닫지 않은 신고(`RECEIVED`)를 잠근다. 없으면 `409`와 `REPORT_ALREADY_HANDLED`다(다른 관리자가 먼저 처리함).
3. 대상의 지금 상태에서 할 수 있는 처리인지 본다. 아니면 `409`와 `REPORT_ACTION_NOT_ALLOWED`다.
4. 처리한다.

   | `action` | 대상 | 신고 |
   |---|---|---|
   | `RESTORE` | `PUBLIC`으로 바꾼다. `report_action`에 `TARGET_RESTORED` 줄을 남긴다 | `REPORT_DISMISSED`로 닫는다 |
   | `DELETE` | 작성자가 지울 때와 같게 지운다. 글은 달린 댓글 · 답글까지, 댓글은 답글까지 `DELETED`로 바꾸고, 방명록 글은 줄을 지운다 | `REPORT_ACTIONED`로 닫는다 |
   | `DISMISS` | 그대로 둔다 | `REPORT_DISMISSED`로 닫는다 |

5. 닫은 신고마다 `report.status`를 `RESOLVED`로 바꾸고 `report_action`에 한 줄을 남긴다(누가, 무엇을, 왜, 대상을 쓴 사람).
6. `DELETE`로 글을 지웠으면 **함께 지워진 댓글 · 답글에 열려 있던 신고도 닫는다.** 댓글을 지웠으면 함께 지워진 답글의 신고를 닫는다(KAN-109).
   - `REPORT_DISMISSED`로 닫고, 사유는 글 · 댓글을 지운 사유를 그대로 적는다. 관리자가 그 댓글을 판단해 지운 것이 아니므로 댓글을 쓴 사람의 `ownerHistory.actionedCount`는 늘지 않는다.
   - 이번 처리로 지워진 것만이다. 그 전에 작성자가 스스로 지운 댓글의 신고와, 작성자가 스스로 지운 글에 달린 댓글의 신고는 열린 채 남고 관리자가 `DISMISS`로 닫는다.

1 ~ 6은 한 트랜잭션이다.

- 복구나 문제없음으로 닫은 뒤에는 신고 수를 0부터 다시 센다. 닫은 신고는 가리는 기준(3명)에 세지 않는다([신고](08-community.md#post-apiv1reports)).
- 같은 사람은 닫힌 뒤에도 그 대상을 다시 신고할 수 없다.
- 작성자에게 알리지 않는다. 명세의 알림 목록에 복구 · 삭제 알림이 없다.
- 글을 지워도 그 글의 댓글에 들어온 신고는 닫지 않는다. 그 댓글은 `DELETED` 대상으로 목록에 남고 `DISMISS`로 닫는다.

### 처리할 수 있는 것

| 대상 | 할 수 있는 처리 |
|---|---|
| 가려진(`HIDDEN`) 글 · 댓글 · 방명록 글 | `RESTORE`, `DELETE` |
| 가려지지 않은(`PUBLIC`) 글 · 댓글 · 방명록 글 | `DISMISS`, `DELETE` |
| 사용자 | `DISMISS`. 정지는 사용자 조치 화면에서 따로 한다 |
| 이미 지워진 대상 | `DISMISS` |

### 응답 `data`

`null`이다.

### 응답 예시

```json
{ "success": true, "data": null, "error": null }
```

### 에러

| 상태 | `code` | 언제 |
|---|---|---|
| `400` | `INVALID_INPUT` | `targetType` · `action`이 목록에 없음, `reason`이 비었거나 200자를 넘음 |
| `404` | `REPORT_TARGET_NOT_FOUND` | 신고받은 적이 없는 대상 |
| `409` | `REPORT_ALREADY_HANDLED` | 닫을 신고가 없음 |
| `409` | `REPORT_ACTION_NOT_ALLOWED` | 지금 상태에서 할 수 없는 처리(가려지지 않은 대상의 복구, 가려진 대상의 문제없음, 사용자 · 지워진 대상의 삭제) |

## GET /api/v1/admin/users/{userId}

한 사용자의 지금 정지와 정지 이력을 준다. 그 사람이 받은 신고는 [신고 대상 목록](#get-apiv1adminreport-targets)의 `ownerId`로 읽는다.

- 로그인: 관리자
- 명세: 관리자 – 사용자 조치 1

### 요청

| 이름 | 위치 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| `userId` | 경로 | 정수 | 필수 | 사용자의 id |

### 응답 `data`

| 이름 | 타입 | 설명 | 출처 |
|---|---|---|---|
| `user` | [사용자 표시](00-common.md) | 그 사람. 탈퇴했으면 `id`와 `isWithdrawn`만 값이 있다 | 저장: `user`, `user_profile` |
| `isAdmin` | 불리언 | 관리자인지. 관리자는 정지할 수 없다 | 저장: `user.role` |
| `currentSuspension` | 객체 또는 null | 지금 정지 중이면 그 기록. 아니면 null | 계산: 시작과 끝 사이이고 해제하지 않은 것 |
| `suspensions` | 배열 | 정지 기록. 최근 것부터. 지금 정지 중인 것도 들어 있다 | 저장: `user_suspension` |
| `suspensions[].id` | 정수 | 정지 기록의 id | 저장 |
| `suspensions[].reason` | 문자열 | 정지 사유(고른 사유와 덧붙인 글) | 저장: `reason` |
| `suspensions[].startsAt` | 시각 | 시작한 시각 | 저장: `starts_at` |
| `suspensions[].endsAt` | 시각 | 끝나는 시각 | 저장: `ends_at` |
| `suspensions[].imposedBy` | 객체 | 정지한 관리자의 `id`와 `nickname`(탈퇴했으면 null) | 저장: `imposed_by` |
| `suspensions[].isActive` | 불리언 | 지금 정지 중인지 | 계산 |
| `suspensions[].liftedAt` | 시각 또는 null | 관리자가 해제한 시각. 해제하지 않았으면 null | 저장: `lifted_at` |
| `suspensions[].liftedBy` | 객체 또는 null | 해제한 관리자의 `id`와 `nickname` | 저장: `lifted_by` |
| `suspensions[].liftReason` | 문자열 또는 null | 해제 사유 | 저장: `lift_reason` |
| `profileImageRemovals` | 배열 | 관리자가 이 사람의 프로필 사진을 지운 기록. 최근 것부터 | 저장: `profile_image_removal` |
| `profileImageRemovals[].id` | 정수 | 기록의 id | 저장 |
| `profileImageRemovals[].reason` | 문자열 | 지운 사유 | 저장: `reason` |
| `profileImageRemovals[].removedBy` | 객체 | 지운 관리자의 `id`와 `nickname`(탈퇴했으면 null) | 저장: `removed_by` |
| `profileImageRemovals[].removedAt` | 시각 | 지운 시각 | 저장: `created_at` |

`currentSuspension`의 모양은 `suspensions`의 한 줄과 같다. 지금 프로필 사진은 `user.profileImageUrl`이다.

### 응답 예시

```json
{
  "success": true,
  "data": {
    "user": {
      "id": 12, "nickname": "두더지왕", "profileImageUrl": null,
      "mole": { "head": null, "face": null, "neck": null, "hand": null },
      "campusName": "서울", "generation": 14, "floor": 2, "isWithdrawn": false
    },
    "isAdmin": false,
    "currentSuspension": {
      "id": 5, "reason": "스팸·홍보: 외부 판매 링크 반복",
      "startsAt": "2026-12-08T03:00:00Z", "endsAt": "2026-12-15T03:00:00Z",
      "imposedBy": { "id": 1, "nickname": "운영두더지" },
      "isActive": true, "liftedAt": null, "liftedBy": null, "liftReason": null
    },
    "suspensions": [
      {
        "id": 5, "reason": "스팸·홍보: 외부 판매 링크 반복",
        "startsAt": "2026-12-08T03:00:00Z", "endsAt": "2026-12-15T03:00:00Z",
        "imposedBy": { "id": 1, "nickname": "운영두더지" },
        "isActive": true, "liftedAt": null, "liftedBy": null, "liftReason": null
      }
    ],
    "profileImageRemovals": [
      { "id": 3, "reason": "다른 사람의 사진을 올림", "removedBy": { "id": 1, "nickname": "운영두더지" }, "removedAt": "2026-12-09T03:00:00Z" }
    ]
  },
  "error": null
}
```

### 에러

| 상태 | `code` | 언제 |
|---|---|---|
| `404` | `USER_NOT_FOUND` | 없는 사용자. 탈퇴한 사용자는 준다 |

## POST /api/v1/admin/users/{userId}/suspensions

지금부터 7일 동안 정지한다.

- 로그인: 관리자
- 명세: 관리자 – 사용자 조치 2 · 3

### 요청

| 이름 | 위치 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| `userId` | 경로 | 정수 | 필수 | 정지할 사용자의 id |
| `reason` | 본문 | 문자열 | 필수 | `SPAM`, `ABUSE`, `OBSCENE`, `SERVICE_ABUSE`, `PRIVACY_EXPOSURE`, `ETC` 가운데 하나([표](#사용자-조치)) |
| `note` | 본문 | 문자열 또는 null | 선택 | 덧붙이는 글. 앞뒤 공백을 빼고 100자까지. 빈 글은 없는 것으로 본다 |

```json
{ "reason": "SPAM", "note": "외부 판매 링크 반복" }
```

### 서버가 하는 일

한 트랜잭션에서 한다.

1. 그 사람의 계정 줄을 잠근다. 같은 사람을 동시에 정지해도 기록은 하나만 생긴다.
2. 정지할 수 있는 사람인지 본다(아래 에러).
3. 지금부터 7일의 정지 기록을 만든다.
4. 그 사람의 세션을 모든 기기에서 지운다.

알림은 보내지 않는다. 정지된 사람은 로그인할 때 사유와 끝나는 시각을 본다.

### 응답 `data`

`201`. [사용자 조치 정보](#get-apiv1adminusersuserid)와 같은 모양으로, 정지한 뒤의 값이다.

### 에러

| 상태 | `code` | 언제 |
|---|---|---|
| `400` | `INVALID_INPUT` | `reason`이 없거나 목록에 없음, `note`가 100자를 넘음 |
| `404` | `USER_NOT_FOUND` | 없거나 탈퇴한 사용자 |
| `409` | `SUSPENSION_NOT_ALLOWED` | 자기 자신이나 다른 관리자 |
| `409` | `USER_ALREADY_SUSPENDED` | 이미 정지 중 |

## PUT /api/v1/admin/users/{userId}/suspensions/{suspensionId}/lift

끝나기 전의 정지를 해제한다. 해제하면 바로 로그인할 수 있다.

- 로그인: 관리자
- 명세: 관리자 – 사용자 조치 4

### 요청

| 이름 | 위치 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| `userId` | 경로 | 정수 | 필수 | 사용자의 id |
| `suspensionId` | 경로 | 정수 | 필수 | 해제할 정지 기록의 id |
| `reason` | 본문 | 문자열 | 필수 | 해제 사유. 앞뒤 공백을 빼고 1 ~ 200자 |

```json
{ "reason": "신고 내용을 다시 확인함" }
```

### 응답 `data`

[사용자 조치 정보](#get-apiv1adminusersuserid)와 같은 모양으로, 해제한 뒤의 값이다.

### 에러

| 상태 | `code` | 언제 |
|---|---|---|
| `400` | `INVALID_INPUT` | `reason`이 비었거나 200자를 넘음 |
| `404` | `USER_NOT_FOUND` | 없는 사용자 |
| `404` | `SUSPENSION_NOT_FOUND` | 그 사람에게 없는 정지 기록 |
| `409` | `SUSPENSION_NOT_ACTIVE` | 이미 끝났거나 해제한 정지 |

## POST /api/v1/admin/users/{userId}/profile-image-removals

그 사람의 프로필 사진을 지우고 사유를 남긴다. 그 사람은 두더지로만 보인다. 정지와는 따로이고, 그 사람은 사진을 다시 올릴 수 있다.

- 로그인: 관리자
- 명세: 관리자 – 사용자 조치 5

### 요청

| 이름 | 위치 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| `userId` | 경로 | 정수 | 필수 | 사용자의 id |
| `reason` | 본문 | 문자열 | 필수 | 지우는 사유. 앞뒤 공백을 빼고 1 ~ 200자 |

```json
{ "reason": "다른 사람의 사진을 올림" }
```

### 서버가 하는 일

한 트랜잭션에서 한다.

1. 그 사람의 계정 줄과 프로필 줄을 잠근다. 그 사람의 내 정보 저장과 겹치면 차례로 처리한다.
2. 프로필의 `profile_image_id`와 `profile_image_url`을 비우고, 그 사진의 `uploaded_image` 줄을 지운다.
3. 지운 기록(`profile_image_removal`)을 남긴다. 사진 파일과 주소는 기록에 남기지 않는다.
4. 커밋한 뒤 사진 파일을 지운다.

알림은 보내지 않는다.

### 응답 `data`

`201`. [사용자 조치 정보](#get-apiv1adminusersuserid)와 같은 모양으로, 지운 뒤의 값이다.

### 에러

| 상태 | `code` | 언제 |
|---|---|---|
| `400` | `INVALID_INPUT` | `reason`이 비었거나 200자를 넘음 |
| `404` | `USER_NOT_FOUND` | 없거나 탈퇴한 사용자 |
| `409` | `PROFILE_IMAGE_NOT_SET` | 프로필 사진이 없는 사용자 |

## GET /api/v1/admin/operators

운영자 목록을 준다.

- 로그인: 관리자
- 명세: 관리자 – 운영자 1

### 요청

없음.

### 응답 `data`

| 필드 | 타입 | 설명 |
|---|---|---|
| `operators` | 배열 | 운영자. 계정을 만든 순서 |
| `operators[].user` | 객체 | [사용자 표시](00-common.md#사용자-표시) |
| `operators[].email` | 문자열 또는 `null` | 그 계정의 이메일. 가입 이메일, 없으면 Google 이메일 |
| `operators[].isMe` | 불리언 | 부른 사람 자신인지. 자기 자신은 뺄 수 없다 |
| `operators[].grantedBy` | 객체 또는 `null` | 지정한 운영자(`id`, `nickname`). DB에서 직접 지정한 운영자는 `null` |
| `operators[].grantedAt` | 문자열 또는 `null` | 지정한 시각. DB에서 직접 지정한 운영자는 `null` |

### 주는 방식

- 탈퇴한 계정은 빠진다.
- `grantedBy`, `grantedAt`은 그 계정의 가장 최근 기록이 "지정"일 때만 있다. 화면에서 뺀 뒤 DB에서 다시 켠 운영자는 `null`이다.

### 응답 예시

```json
{
  "success": true,
  "data": {
    "operators": [
      {
        "user": { "id": 1, "nickname": "운영두더지", "profileImageUrl": null, "mole": { "head": "CAP_RED", "face": null, "neck": null, "hand": null }, "campusName": "서울", "generation": 15, "floor": 2, "isWithdrawn": false },
        "email": "admin@example.com",
        "isMe": true,
        "grantedBy": null,
        "grantedAt": null
      },
      {
        "user": { "id": 31, "nickname": "두더지왕", "profileImageUrl": null, "mole": { "head": null, "face": null, "neck": null, "hand": null }, "campusName": "서울", "generation": 15, "floor": 2, "isWithdrawn": false },
        "email": "mole@example.com",
        "isMe": false,
        "grantedBy": { "id": 1, "nickname": "운영두더지" },
        "grantedAt": "2026-12-09T01:00:00Z"
      }
    ]
  },
  "error": null
}
```

### 에러

공통 에러(`401`, `403`)뿐이다.

## POST /api/v1/admin/operators/candidate

운영자로 지정할 계정을 이메일로 찾는다. 바꾸는 것은 없다.

- 로그인: 관리자
- 명세: 관리자 – 운영자 2

### 요청

| 이름 | 위치 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| `email` | 본문 | 문자열 | 필수 | 찾을 계정의 가입 이메일 또는 Google 이메일. 앞뒤 공백을 빼고 이메일 모양, 254자까지 |

```json
{ "email": "mole@example.com" }
```

### 응답 `data`

| 필드 | 타입 | 설명 |
|---|---|---|
| `userId` | 정수 | 계정의 id. 지정할 때 보낸다 |
| `user` | 객체 또는 `null` | [사용자 표시](00-common.md#사용자-표시). 온보딩을 마치지 않은 계정도 프로필이 있으면 준다 |
| `email` | 문자열 | 그 계정의 이메일. 가입 이메일, 없으면 Google 이메일 |
| `isOperator` | 불리언 | 이미 운영자인지 |
| `canGrant` | 불리언 | 지정할 수 있는지. 이미 운영자이거나, 온보딩을 마치지 않았거나, 정지 중이면 `false` |

### 응답 예시

```json
{
  "success": true,
  "data": {
    "userId": 31,
    "user": { "id": 31, "nickname": "두더지왕", "profileImageUrl": null, "mole": { "head": null, "face": null, "neck": null, "hand": null }, "campusName": "서울", "generation": 15, "floor": 2, "isWithdrawn": false },
    "email": "mole@example.com",
    "isOperator": false,
    "canGrant": true
  },
  "error": null
}
```

### 에러

| 상태 | `code` | 언제 |
|---|---|---|
| `400` | `INVALID_INPUT` | `email`이 비었거나 이메일 모양이 아님 |
| `404` | `OPERATOR_CANDIDATE_NOT_FOUND` | 그 이메일로 가입한 활동 중인 계정이 없음. 일부만 적은 이메일, 탈퇴한 계정도 이 답이다 |

## POST /api/v1/admin/operators

계정을 운영자로 지정한다.

- 로그인: 관리자
- 명세: 관리자 – 운영자 2 · 3

### 요청

| 이름 | 위치 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| `userId` | 본문 | 정수 | 필수 | 지정할 계정의 id. [계정 찾기](#post-apiv1adminoperatorscandidate)가 준 `userId` |

```json
{ "userId": 31 }
```

### 서버가 하는 일

1. 부른 사람과 대상 계정을 잠근다.
2. 부른 사람이 지금도 관리자인지 본다.
3. 대상이 지정할 수 있는 계정인지 본다.
4. `user.role`을 `ADMIN`으로 바꾸고 `admin_role_history`에 `GRANTED` 한 줄을 남긴다.

1 ~ 4는 한 트랜잭션이다. 그 사람의 세션은 건드리지 않는다.

### 응답 `data`

`201`. [운영자 목록](#get-apiv1adminoperators)의 `operators[]` 하나와 같은 모양으로, 방금 지정한 운영자다.

### 에러

| 상태 | `code` | 언제 |
|---|---|---|
| `400` | `INVALID_INPUT` | `userId`가 없음 |
| `403` | `FORBIDDEN` | 부른 사람이 더는 관리자가 아님(세션만 남음) |
| `404` | `USER_NOT_FOUND` | 없거나 탈퇴한 계정 |
| `409` | `OPERATOR_ALREADY` | 이미 운영자 |
| `409` | `OPERATOR_NOT_ALLOWED` | 온보딩을 마치지 않았거나 정지 중인 계정 |

## DELETE /api/v1/admin/operators/{userId}

운영자에서 뺀다. 그 사람은 모든 기기에서 로그아웃된다.

- 로그인: 관리자
- 명세: 관리자 – 운영자 4

### 요청

| 이름 | 위치 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| `userId` | 경로 | 정수 | 필수 | 뺄 운영자의 계정 id |

### 서버가 하는 일

1. 활동 중인 관리자 계정을 모두 잠근다.
2. 부른 사람이 지금도 관리자인지, 대상이 자기 자신이 아닌지, 대상이 운영자인지 본다.
3. `user.role`을 `USER`로 바꾸고 `admin_role_history`에 `REVOKED` 한 줄을 남긴다.
4. 그 사람의 세션을 모든 기기에서 지운다. 커밋한 뒤에 한 번 더 지운다.

1 ~ 3은 한 트랜잭션이다.

### 응답 `data`

`null`.

### 에러

| 상태 | `code` | 언제 |
|---|---|---|
| `403` | `FORBIDDEN` | 부른 사람이 더는 관리자가 아님(세션만 남음. 두 운영자가 동시에 서로를 뺀 경우의 나중 것) |
| `404` | `OPERATOR_NOT_FOUND` | 운영자가 아니거나 없는 계정 |
| `409` | `OPERATOR_SELF_REMOVE` | 자기 자신 |

## POST /api/v1/admin/notices

공지를 올리고 모든 사용자에게 공지 알림을 보낸다.

- 로그인: 관리자
- 명세: 관리자 – 공지 2 · 4

### 요청

| 이름 | 위치 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| `category` | 본문 | 문자열 | 필수 | `NOTICE`, `UPDATE`, `EVENT` 가운데 하나 |
| `title` | 본문 | 문자열 | 필수 | 제목. 앞뒤 공백을 빼고 1 ~ 100자 |
| `content` | 본문 | 문자열 | 필수 | 본문. 줄바꿈만 있는 글. 앞뒤 공백을 빼고 1 ~ 5000자 |

```json
{ "category": "UPDATE", "title": "모임 캘린더가 새로 생겼어요", "content": "내 모임에서 캘린더를 열 수 있어요." }
```

### 서버가 하는 일

한 트랜잭션에서 한다.

1. `notice`에 한 줄을 만든다.
2. 탈퇴하지 않은 모든 계정에 `NOTICE_PUBLISHED` 알림을 만든다. 올린 관리자와 공지 알림을 끈 사람은 뺀다.

알림의 실시간 소식과 브라우저 푸시는 커밋한 뒤에 나간다([알림 API](09-notification.md#알림을-만들-때의-규칙)).

### 응답 `data`

`201`. [공지 상세](10-settings.md#get-apiv1noticesnoticeid)와 같은 모양이다(`id`, `category`, `title`, `content`, `createdAt`).

### 응답 예시

```json
{
  "success": true,
  "data": {
    "id": 12, "category": "UPDATE", "title": "모임 캘린더가 새로 생겼어요",
    "content": "내 모임에서 캘린더를 열 수 있어요.", "createdAt": "2026-12-08T06:00:00Z"
  },
  "error": null
}
```

### 에러

| 상태 | `code` | 언제 |
|---|---|---|
| `400` | `INVALID_INPUT` | `category`가 없거나 목록에 없음, `title`이 비었거나 100자를 넘음, `content`가 비었거나 5000자를 넘음 |

## PUT /api/v1/admin/notices/{noticeId}

공지의 분류, 제목, 본문을 보낸 값으로 바꾼다. 올린 시각은 그대로이고 알림을 다시 보내지 않는다.

- 로그인: 관리자
- 명세: 관리자 – 공지 2

### 요청

| 이름 | 위치 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| `noticeId` | 경로 | 정수 | 필수 | 공지의 id |
| `category` | 본문 | 문자열 | 필수 | `NOTICE`, `UPDATE`, `EVENT` 가운데 하나 |
| `title` | 본문 | 문자열 | 필수 | 제목. 앞뒤 공백을 빼고 1 ~ 100자 |
| `content` | 본문 | 문자열 | 필수 | 본문. 앞뒤 공백을 빼고 1 ~ 5000자 |

세 값을 모두 보낸다. 보내지 않은 값을 그대로 두는 방식이 아니다.

### 응답 `data`

[공지 상세](10-settings.md#get-apiv1noticesnoticeid)와 같은 모양으로, 고친 뒤의 값이다.

### 에러

| 상태 | `code` | 언제 |
|---|---|---|
| `400` | `INVALID_INPUT` | 올릴 때와 같다 |
| `404` | `NOTICE_NOT_FOUND` | 없거나 지운 공지 |

## DELETE /api/v1/admin/notices/{noticeId}

공지를 지운다. 사용자의 목록에서 빠지고 상세는 `404 NOTICE_NOT_FOUND`가 된다.

- 로그인: 관리자
- 명세: 관리자 – 공지 3

### 요청

| 이름 | 위치 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| `noticeId` | 경로 | 정수 | 필수 | 공지의 id |

### 응답 `data`

`null`이다.

### 에러

| 상태 | `code` | 언제 |
|---|---|---|
| `404` | `NOTICE_NOT_FOUND` | 없거나 이미 지운 공지 |

## POST /api/v1/admin/interests

새 세부 관심사를 더한다. 그 대분류의 맨 뒤에 붙고, 바로 [관심사 목록](00-common.md#get-apiv1interest-categories)에 보인다.

- 로그인: 관리자
- 명세: 관리자 – 관심사 3

### 요청

| 이름 | 위치 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| `interestCategoryId` | 본문 | 정수 | 필수 | 붙일 대분류의 id |
| `code` | 본문 | 문자열 | 필수 | 코드. 앱에 들어 있는 가구의 코드다. 영어 소문자 · 숫자 · 밑줄 1 ~ 40자 |
| `name` | 본문 | 문자열 | 필수 | 이름. 앞뒤 공백을 빼고 1 ~ 30자 |

```json
{ "interestCategoryId": 1, "code": "bubble_tea", "name": "버블티" }
```

### 서버가 하는 일

1. 대분류의 줄을 잠근다. 같은 대분류에 동시에 더해도 순서가 겹치지 않는다.
2. 코드와 이름이 다른 관심사와 겹치는지 본다.
3. 그 대분류에서 가장 큰 순서 + 1로 저장한다.

### 응답 `data`

상태 코드는 `201`이다.

| 이름 | 타입 | 설명 | 값이 오는 곳 |
|---|---|---|---|
| `id` | 숫자 | 세부 관심사의 id | `interest.id` |
| `interestCategoryId` | 숫자 | 속한 대분류의 id | `interest.interest_category_id` |
| `code` | 문자열 | 코드 | `interest.code` |
| `name` | 문자열 | 이름 | `interest.name` |
| `displayOrder` | 숫자 | 대분류 안에서 보여 주는 순서 | `interest.display_order` |

### 응답 예시

```json
{
  "success": true,
  "data": { "id": 201, "interestCategoryId": 1, "code": "bubble_tea", "name": "버블티", "displayOrder": 23 },
  "error": null
}
```

### 에러

| 상태 | `code` | 언제 |
|---|---|---|
| `400` | `INVALID_INPUT` | `interestCategoryId`가 없음, `code`가 비었거나 40자를 넘거나 영어 소문자 · 숫자 · 밑줄이 아닌 글자가 있음, `name`이 비었거나 30자를 넘음 |
| `404` | `INTEREST_CATEGORY_NOT_FOUND` | 없거나 지운 대분류 |
| `409` | `INTEREST_CODE_DUPLICATED` | 이미 있는 코드, 또는 어느 관심사의 이름과 같은 글자 |
| `409` | `INTEREST_NAME_DUPLICATED` | 이미 있는 이름, 또는 어느 관심사의 코드와 같은 글자 |

## PUT /api/v1/admin/interests/{interestId}

세부 관심사의 이름을 고친다. 코드, 대분류, 순서는 그대로다.

- 로그인: 관리자
- 명세: 관리자 – 관심사 2

### 요청

| 이름 | 위치 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| `interestId` | 경로 | 정수 | 필수 | 세부 관심사의 id |
| `name` | 본문 | 문자열 | 필수 | 새 이름. 앞뒤 공백을 빼고 1 ~ 30자 |

지금 이름과 같은 이름을 보내면 그대로 `200`이다.

### 응답 `data`

[새 관심사를 더할 때](#post-apiv1admininterests)와 같은 모양으로, 고친 뒤의 값이다.

### 응답 예시

```json
{
  "success": true,
  "data": { "id": 2, "interestCategoryId": 1, "code": "cafe_coffee", "name": "카페 투어", "displayOrder": 2 },
  "error": null
}
```

### 에러

| 상태 | `code` | 언제 |
|---|---|---|
| `400` | `INVALID_INPUT` | `name`이 비었거나 30자를 넘음 |
| `404` | `INTEREST_NOT_FOUND` | 없거나 지운 관심사 |
| `409` | `INTEREST_NAME_DUPLICATED` | 다른 관심사가 쓰는 이름, 또는 어느 관심사의 코드와 같은 글자 |

## POST /api/v1/admin/intro-questions

자기소개 질문을 더한다. 바로 [질문 목록](00-common.md#get-apiv1intro-questions)의 맨 뒤에 보인다.

- 로그인: 관리자
- 명세: 관리자 – 기능 목록 2

### 요청

| 이름 | 위치 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| `type` | 본문 | 문자열 | 필수 | `INTEREST`(관심사 질문), `TMI` 가운데 하나 |
| `interestCategoryId` | 본문 | 정수 | 조건 | 관심사 질문이 딸릴 대분류의 id. 관심사 질문이면 꼭 보내고, TMI 질문이면 `null` |
| `content` | 본문 | 문자열 | 필수 | 질문 문구. 앞뒤 공백을 빼고 1 ~ 100자 |

```json
{ "type": "INTEREST", "interestCategoryId": 2, "content": "가장 좋아하는 운동 코스는?" }
```

### 응답 `data`

상태 코드는 `201`이다. [질문 목록](00-common.md#get-apiv1intro-questions)의 항목과 같은 모양(`id`, `type`, `interestCategoryId`, `content`)이다.

### 응답 예시

```json
{
  "success": true,
  "data": { "id": 41, "type": "INTEREST", "interestCategoryId": 2, "content": "가장 좋아하는 운동 코스는?" },
  "error": null
}
```

### 에러

| 상태 | `code` | 언제 |
|---|---|---|
| `400` | `INVALID_INPUT` | `type`이 없거나 목록에 없음, `content`가 비었거나 100자를 넘음, 관심사 질문인데 `interestCategoryId`가 없음, TMI 질문인데 `interestCategoryId`가 있음 |
| `404` | `INTEREST_CATEGORY_NOT_FOUND` | 없거나 지운 대분류 |

## PUT /api/v1/admin/intro-questions/{introQuestionId}

자기소개 질문의 종류, 대분류, 문구를 보낸 값으로 바꾼다. 이미 그 질문에 답한 사람의 답은 그대로다.

- 로그인: 관리자
- 명세: 관리자 – 기능 목록 4

### 요청

| 이름 | 위치 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| `introQuestionId` | 경로 | 정수 | 필수 | 질문의 id |
| `type` | 본문 | 문자열 | 필수 | `INTEREST`, `TMI` 가운데 하나 |
| `interestCategoryId` | 본문 | 정수 | 조건 | 관심사 질문이면 꼭 보내고, TMI 질문이면 `null` |
| `content` | 본문 | 문자열 | 필수 | 질문 문구. 앞뒤 공백을 빼고 1 ~ 100자 |

세 값을 모두 보낸다. 보내지 않은 값을 그대로 두는 방식이 아니다.

### 응답 `data`

[질문을 더할 때](#post-apiv1adminintro-questions)와 같은 모양으로, 고친 뒤의 값이다.

### 에러

| 상태 | `code` | 언제 |
|---|---|---|
| `400` | `INVALID_INPUT` | 더할 때와 같다 |
| `404` | `INTRO_QUESTION_NOT_FOUND` | 없는 질문 |
| `404` | `INTEREST_CATEGORY_NOT_FOUND` | 없거나 지운 대분류 |

## POST /api/v1/admin/terms

지금 학기의 다음 학기를 연다. 규칙은 [새 학기](#새-학기)에 있다.

- 로그인: 관리자
- 명세: 관리자 – 새 학기 2

### 요청

| 이름 | 위치 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| `year` | 본문 | 정수 | 필수 | 열려는 학기의 연도. 2026 ~ 2100 |
| `half` | 본문 | 정수 | 필수 | 1(상반기) 또는 2(하반기) |

열려는 학기를 보내는 까닭: 두 번 누르거나 두 관리자가 함께 눌러도 한 학기만 열리게 하려는 것이다. 서버가 계산한 다음 학기와 다르면 열지 않는다.

```json
{ "year": 2027, "half": 1 }
```

### 응답 `data`

상태 코드는 `201`이다. [학기 목록](00-common.md#get-apiv1terms)의 항목과 같은 모양이고 `isCurrent`는 `true`다.

### 응답 예시

```json
{
  "success": true,
  "data": { "id": 2, "year": 2027, "half": 1, "isCurrent": true },
  "error": null
}
```

### 에러

| 상태 | `code` | 언제 |
|---|---|---|
| `400` | `INVALID_INPUT` | `year`, `half`가 없거나 범위 밖 |
| `409` | `TERM_NOT_NEXT` | 지금 학기의 다음 학기가 아님. 같은 학기가 이미 열렸을 때(두 번 누름, 다른 관리자가 먼저 엶)도 이 코드다 |
## GET /api/v1/admin/dashboard

현황 숫자를 준다. 세는 법은 [현황](#현황)에 있다.

- 로그인: 관리자
- 명세: 관리자 – 현황 1 ~ 4

### 요청

없음.

### 응답 `data`

| 이름 | 타입 | 설명 |
|---|---|---|
| `totalUsers` | 정수 | 가입자 수 |
| `newUsersToday` | 정수 | 오늘 가입한 수 |
| `visitorsToday` | 정수 | 오늘 접속한 계정 수 |
| `visitorsThisWeek` | 정수 | 이번 주 월요일부터 오늘까지 하루라도 접속한 계정 수 |
| `openReportTargets` | 정수 | 아직 처리하지 않은 신고 대상의 수 |
| `campuses` | 배열 | 캠퍼스별 가입자. 캠퍼스 순서대로 |
| `campuses[].campusId` | 정수 | 캠퍼스 id |
| `campuses[].name` | 문자열 | 캠퍼스 이름 |
| `campuses[].userCount` | 정수 | 그 캠퍼스의 가입자 수 |
| `generations` | 배열 | 기수별 가입자. 기수가 큰 것부터 |
| `generations[].generation` | 정수 | 기수 |
| `generations[].userCount` | 정수 | 그 기수의 가입자 수 |

### 응답 예시

```json
{
  "success": true,
  "data": {
    "totalUsers": 128,
    "newUsersToday": 3,
    "visitorsToday": 41,
    "visitorsThisWeek": 97,
    "openReportTargets": 2,
    "campuses": [
      { "campusId": 1, "name": "서울", "userCount": 60 },
      { "campusId": 2, "name": "대전", "userCount": 21 }
    ],
    "generations": [
      { "generation": 16, "userCount": 58 },
      { "generation": 15, "userCount": 70 }
    ]
  },
  "error": null
}
```

### 에러

공통 에러(`401`, `403`)만 있다.

## GET /api/v1/admin/weekly-metrics

집계해 둔 주간 지표를 준다. 세는 법은 [지표](#지표)에 있다.

- 로그인: 관리자
- 명세: 관리자 – 지표 1 ~ 4

### 요청

| 위치 | 이름 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| 쿼리 | `weeks` | 정수 | | 이번 주부터 거슬러 몇 주를 볼지. 1 ~ 26, 기본 8 |

```text
GET /api/v1/admin/weekly-metrics?weeks=8
```

### 응답 `data`

| 이름 | 타입 | 설명 |
|---|---|---|
| `weeks` | 날짜 배열 | 보여 줄 주의 월요일. 이번 주부터 지난 주 순서로 `weeks`개 |
| `computedAt` | 시각 \| null | 이 응답의 줄 가운데 가장 늦게 집계한 시각. 줄이 없으면 `null` |
| `items` | 배열 | 지표. 최근 주부터, 한 주 안에서는 `metric` · `dimension` 순서. 집계한 적 없는 주의 줄은 없다 |
| `items[].weekStart` | 날짜 | 그 주의 월요일 |
| `items[].metric` | 문자열 | 지표의 이름. 예: `active_users` |
| `items[].dimension` | 문자열 | 같은 지표를 나누는 값. `button`은 버튼 · 카드의 이름이다. 없으면 빈 글 |
| `items[].numerator` | 정수 \| null | 수, 또는 비율의 분자 |
| `items[].denominator` | 정수 \| null | 비율의 분모. 비율이 아니면 `null` |
| `items[].value` | 소수 \| null | 평균 · 중앙값 · 횟수처럼 곁들이는 숫자. 소수 둘째 자리까지 |
| `items[].complete` | 불리언 | 관찰 기간이 끝났으면 `true` |

### 응답 예시

```json
{
  "success": true,
  "data": {
    "weeks": ["2026-12-07", "2026-11-30"],
    "computedAt": "2026-12-08T20:10:03.120Z",
    "items": [
      { "weekStart": "2026-12-07", "metric": "active_users", "dimension": "", "numerator": 41, "denominator": null, "value": null, "complete": false },
      { "weekStart": "2026-12-07", "metric": "button", "dimension": "landing.signup", "numerator": 9, "denominator": 52, "value": 11.00, "complete": false },
      { "weekStart": "2026-11-30", "metric": "revisit_d1", "dimension": "", "numerator": 7, "denominator": 16, "value": null, "complete": false }
    ]
  },
  "error": null
}
```

### 에러

| 상태 | `code` | 언제 |
|---|---|---|
| `400` | `INVALID_INPUT` | `weeks`가 1 ~ 26이 아니다 |

## POST /api/v1/admin/weekly-metrics/refresh

주간 지표를 지금 다시 집계한다. 매일 05:10에 도는 일을 바로 하는 것이다. 이번 주를 포함한 최근 6주의 줄을 통째로 바꾼다.

- 로그인: 관리자
- 명세: 관리자 – 지표 5

### 요청

없음.

### 응답 `data`

없다(`null`).

### 에러

공통 에러(`401`, `403`)만 있다.

## 명세에 없어 이 문서에서 정한 것

- **관리자가 아닌 계정**(KAN-95): 명세는 관리자 화면이 "역할이 없는 계정에는 없는 주소처럼 보인다"고 했다. API는 공통 규칙대로 `403`과 `FORBIDDEN`으로 답하고, 없는 주소처럼 보이게 하는 것은 프론트엔드가 `GET /api/v1/me`의 `role`로 한다.
- **역할이 적용되는 때**(KAN-95): 역할은 로그인할 때 세션에 담는다. 요청마다 DB를 읽지 않는다.
- **주소에 쓰는 기수**(KAN-95): 경로의 `{generation}`은 `generation.id`가 아니라 기수 번호다. 다른 API가 모두 기수 번호를 주고받기 때문이다.
- **웹후크 주소**(KAN-95): DB에 그대로 저장하고, API는 끝 4글자만 준다. `https://`로 시작해야 하고 500자까지다.
- **기수 번호의 범위**(KAN-95): 1 ~ 99.
- **신고 처리의 주소**(KAN-96): 처리는 대상에 한 번 하므로 대상을 자원으로 삼았다(`/admin/report-targets/{targetType}/{targetId}`).
- **문제없음 뒤에 다시 세기**(KAN-96): 명세는 복구나 문제없음 뒤에 "0부터 다시 센다"고 했다. 가리는 기준에 닫지 않은 신고만 세어 맞췄다.
- **삭제의 범위**(KAN-96): 작성자가 지울 때와 같다. 가려진 방명록 글은 작성자와 땅굴 주인은 지울 수 없지만 관리자는 지울 수 있다.
- **알림**(KAN-96): 복구 · 삭제를 작성자에게 알리지 않는다.
- **처리 사유**(KAN-96): 필수, 200자까지.
- **이력 숫자**(KAN-96): "신고로 처리된 횟수"는 그 사람의 대상이 삭제로 닫힌 횟수다. 복구 · 문제없음은 세지 않는다.
- **이미 지워진 대상**(KAN-96): 작성자가 먼저 지운 대상의 신고는 문제없음으로만 닫는다.
- **정지하면 세션을 지운다**(KAN-97): 명세는 "정지된 사람은 로그인할 수 없다"고만 했다. 이미 로그인한 기기에서도 바로 나가게 한다.
- **정지 사유를 저장하는 모양**(KAN-97): 고른 사유와 덧붙인 글을 한 글로 합쳐 저장한다. 덧붙인 글은 100자까지다.
- **정지할 수 없는 사람**(KAN-97): 자기 자신, 다른 관리자, 탈퇴한 사람, 이미 정지 중인 사람.
- **해제의 주소**(KAN-97): 해제는 사유를 받으므로 `DELETE`가 아니라 `PUT …/lift`와 본문으로 한다. 해제 사유는 필수이고 200자까지다.
- **받은 신고**(KAN-97): 따로 API를 두지 않고 신고 대상 목록에 `ownerId`를 더했다.
- **신고한 사람을 주는 자리**(KAN-160): 명세는 자세히 보기의 신고마다 보여 준다고 했다. 상세의 `reports[].reporter`에만 담고, 대상 목록과 사용자 조치의 "받은 신고"가 쓰는 목록 응답은 바꾸지 않았다. 신고당한 관리자 자신에게는 필드를 빼지 않고 `null`로 준다. 신고당한 사람을 알 수 없는 대상(쓴 사람이나 땅굴 주인이 지운 방명록 글)도 어느 관리자에게나 `null`로 준다. 신고를 받을 때 쓴 사람을 적어 두지 않아, 부른 관리자가 그 글을 쓴 사람인지 가릴 수 없기 때문이다.
- **정지 알림**(KAN-97): 정지 · 해제를 그 사람에게 알리지 않는다. 로그인 팝업이 알린다.
- **공지의 목록과 읽기**(KAN-98): 관리자용 API를 따로 두지 않고 사용자와 같은 `GET /api/v1/notices`를 쓴다.
- **공지를 고쳤을 때**(KAN-98): 알림을 다시 보내지 않고 올린 시각도 바꾸지 않는다.
- **공지 알림을 받는 사람**(KAN-98): 탈퇴하지 않은 모든 계정(온보딩 중인 계정 포함). 올린 관리자는 받지 않는다.
- **공지 본문의 길이**(KAN-98): 5000자까지.
- **관심사의 코드**(KAN-99): 명세의 "바뀌지 않는 코드"를 `interest.code`에 둔다. 처음 200개는 앱이 쓰던 코드로 채웠고, 관심사를 주는 모든 응답에 `code`를 더했다.
- **새 관심사의 가구**(KAN-99): 가구를 따로 저장하지 않는다. 관심사 하나에 가구 하나이므로 가구의 코드가 곧 관심사의 코드다.
- **이름 · 코드가 겹칠 때**(KAN-99): `409 INTEREST_NAME_DUPLICATED`, `409 INTEREST_CODE_DUPLICATED`. 이름이 코드와 같은 글자인 것도 겹친 것으로 본다.
- **관심사 · 질문의 목록**(KAN-99): 관리자용 API를 따로 두지 않고 사용자와 같은 목록 API를 쓴다.
- **대분류 이름**(KAN-99): 고치는 API를 두지 않았다. 명세가 정하지 않았다.
- **질문 문구의 길이**(KAN-99): 100자까지.
- **질문의 종류 바꾸기**(KAN-99): 고칠 때 종류와 대분류도 바꿀 수 있다. 이미 답한 사람의 답은 그대로 둔다.

- **다음 학기**(KAN-100): 지금 학기의 다음 반기 하나만 열 수 있고, 여는 시각은 요청한 때다. 요청에 열려는 학기를 보내게 해 두 번 열리지 않게 했다(`409 TERM_NOT_NEXT`).
- **접속 기록**(KAN-100): 접속한 날을 `user_visit`에 하루 한 줄 남긴다. 현황의 방문자 수에만 쓴다. 모니터링 지표(DAU · MAU)의 수집은 따로 다룬다([모니터링 지표](../infra/monitoring-metrics.md)).
- **가입자 · 방문자에서 빼는 계정**(KAN-100): 관리자 계정. 가입자에서는 탈퇴한 계정도 뺀다.
- **이번 주**(KAN-100): 월요일부터 오늘까지(한국 시간).
- **탈퇴 사유**(KAN-100): 명세대로 화면과 API를 두지 않는다. 개발자가 DB(`user_withdrawal`)에서 본다.

## 구현 단계로 넘기는 것

- 누가 언제 웹후크를 등록 · 삭제했는지를 DB에 남기는 것(지금은 서버 로그에만 남긴다)
