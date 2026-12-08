# 운영 · 관리자 API

관리자가 기수와 SSAFY 인증 웹후크를 관리한다. 명세의 다른 관리자 화면(현황, 신고 처리, 사용자 조치, 공지, 관심사, 자기소개 질문, 새 학기)은 화면이 보류 상태라 아직 쓰지 않았다.

- 명세: [11 운영 · 관리자](../spec/11-admin.md)
- DB 설계: [계정 · 프로필 · 관심사 · 질문](../db/account.md)의 `generation`, `mattermost_webhook`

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

## 영역 규칙

### 관리자만 부를 수 있다

`/api/v1/admin/`으로 시작하는 주소는 모두 관리자 역할(`user.role`이 `ADMIN`)만 부를 수 있다.

| 부른 사람 | 응답 |
|---|---|
| 로그인하지 않음 | `401`과 `UNAUTHENTICATED` |
| 로그인했지만 관리자가 아님 | `403`과 `FORBIDDEN`. 주소나 대상이 있는지 보기 전에 답한다 |
| 관리자 | 아래 각 API |

- 역할은 로그인할 때 세션에 담는다. DB에서 역할을 바꾼 뒤에는 다시 로그인해야 적용된다. 관리자 역할을 뺄 때도 같다(그 계정의 세션을 지우거나 다시 로그인할 때까지 관리자다).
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

## 명세에 없어 이 문서에서 정한 것

- **관리자가 아닌 계정**(KAN-95): 명세는 관리자 화면이 "역할이 없는 계정에는 없는 주소처럼 보인다"고 했다. API는 공통 규칙대로 `403`과 `FORBIDDEN`으로 답하고, 없는 주소처럼 보이게 하는 것은 프론트엔드가 `GET /api/v1/me`의 `role`로 한다.
- **역할이 적용되는 때**(KAN-95): 역할은 로그인할 때 세션에 담는다. 요청마다 DB를 읽지 않는다.
- **주소에 쓰는 기수**(KAN-95): 경로의 `{generation}`은 `generation.id`가 아니라 기수 번호다. 다른 API가 모두 기수 번호를 주고받기 때문이다.
- **웹후크 주소**(KAN-95): DB에 그대로 저장하고, API는 끝 4글자만 준다. `https://`로 시작해야 하고 500자까지다.
- **기수 번호의 범위**(KAN-95): 1 ~ 99.

## 구현 단계로 넘기는 것

- 명세의 다른 관리자 화면(현황, 신고 처리, 사용자 조치, 공지, 관심사, 자기소개 질문, 새 학기)의 API
- 누가 언제 웹후크를 등록 · 삭제했는지를 DB에 남기는 것(지금은 서버 로그에만 남긴다)
