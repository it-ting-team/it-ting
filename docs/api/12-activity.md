# 행동 기록 API

- 명세: 화면 명세가 없다. 무엇을 왜 세는지는 [모니터링 지표](../infra/monitoring-metrics.md)의 "수집을 시작하는 기준"에 있다.
- DB 설계: [행동 기록](../db/activity.md)

## 목록

| 메서드 | 주소 | 하는 일 | 로그인 | 명세의 화면 · 항목 |
|---|---|---|---|---|
| `POST` | `/api/v1/activity-events` | 화면 진입, 버튼 · 카드의 노출과 클릭을 받는다 | 불필요 | 모니터링 지표 "새로 기록할 것" |

## 영역 규칙

- 화면은 탭을 열 때 방문 식별자(UUID)를 만들어 모든 API 요청의 헤더 `X-Itting-Visit`에 싣는다. 서버는 로그인, 가입 인증 단계 같은 결과를 이 값과 함께 남긴다([행동 기록 DB](../db/activity.md#방문-식별자)). 헤더가 없어도 API는 똑같이 동작한다.
- Google 로그인은 브라우저 이동이라 헤더를 실을 수 없다. 화면은 시작 주소에 `?visit=<방문 식별자>`를 붙인다([`GET /api/v1/oauth/google`](02-auth.md#get-apiv1oauthgoogle)).
- 이 API가 실패해도 화면은 사용자에게 알리지 않고 다시 보내지 않는다. 지표용 기록이라 몇 줄 빠져도 된다.
- 목 모드의 화면은 보내지 않는다.
- 화면의 경로 틀은 주소의 실제 id 자리를 `[이름]`으로 바꾼 것이다. 이름은 소문자로 쓴다(`/board/[postid]`). 관리자 화면(`/admin`)은 보내지 않는다.
- 버튼 · 카드의 이름은 `화면.무엇` 모양이다(`landing.signup`, `recommend.draw`, `meetup.apply`). 지금 보내는 이름은 프론트엔드의 `data-track` 값이다.

## POST /api/v1/activity-events

화면이 모아 둔 행동 기록을 보낸다. 화면이 바뀔 때, 모은 것이 20개가 됐을 때, 탭을 떠날 때 보낸다.

- 로그인: 불필요. 로그인했으면 계정과 함께 남긴다. 온보딩 중에도, 새 학기를 고르기 전에도 부를 수 있다
- 명세: [모니터링 지표](../infra/monitoring-metrics.md)의 "먼저 볼 다섯 가지" 3 ~ 5

### 요청

| 위치 | 이름 | 타입 | 필수 | 설명 |
|---|---|---|---|---|
| 본문 | `visitId` | 문자열 | ✓ | 방문 식별자. 소문자 UUID |
| 본문 | `events` | 목록 | ✓ | 1 ~ 20개 |
| 본문 | `events[].name` | enum | ✓ | `SCREEN_VIEW`(화면 진입), `IMPRESSION`(노출), `CLICK`(클릭) 가운데 하나 |
| 본문 | `events[].target` | 문자열 | ✓ | `SCREEN_VIEW`는 화면의 경로 틀(예: `/meetups/[id]`), 나머지는 버튼 · 카드의 이름(예: `landing.signup`). 영어 소문자, 숫자, `_ . / [ ] -`로 80자까지 |

```text
POST /api/v1/activity-events
```

```json
{
  "visitId": "3f2b8c1e-7a4d-4e5f-9b6a-0c1d2e3f4a5b",
  "events": [
    { "name": "SCREEN_VIEW", "target": "/" },
    { "name": "IMPRESSION", "target": "landing.signup" },
    { "name": "CLICK", "target": "landing.signup" }
  ]
}
```

### 서버가 하는 일

1. 같은 IP에서 10분에 6000번을 넘었으면 `429 TOO_MANY_REQUESTS`. `Retry-After` 헤더가 붙는다.
2. 값을 검사한다. 화면이 보낼 수 없는 종류(`LOGIN_SUCCESS` 등)가 하나라도 있으면 `400 INVALID_INPUT`이고 아무것도 저장하지 않는다.
3. `activity_event`에 `events`의 순서대로 한 줄씩 넣는다. `source`는 `CLIENT`, `user_id`는 로그인한 계정(없으면 비움), `visit_id`는 `visitId`, `created_at`은 서버가 받은 시각이다. 브라우저의 시각은 받지 않는다.

### 응답 `data`

없다(`null`).

### 응답 예시

```json
{ "success": true, "data": null, "error": null }
```

### 에러

| 상태 | `code` | 때 |
|---|---|---|
| `400` | `INVALID_INPUT` | `visitId`가 UUID 모양이 아님, `events`가 비었거나 20개를 넘음, `name`이 화면이 보낼 수 없는 종류임, `target`에 허용하지 않는 글자가 있음 |
| `429` | `TOO_MANY_REQUESTS` | 같은 IP에서 10분에 6000번을 넘김 |

## 명세에 없어 이 문서에서 정한 것

| 무엇 | 정한 것 | 까닭 |
|---|---|---|
| 번호 | 12. 서비스 명세에 같은 번호의 문서는 없다 | 화면이 없는 API다 |
| 방문 식별자의 수명 | 탭 하나(`sessionStorage`) | "짧게 유지되는 임의 방문 식별자"(모니터링 지표). 기기나 사람을 오래 따라가지 않는다 |
| `target`의 글자 | 영어 소문자, 숫자, `_ . / [ ] -` | 이메일이나 닉네임 같은 글이 섞여 들어오지 못하게 한다 |
| 시각 | 서버가 받은 시각 | 브라우저의 시계는 틀릴 수 있다. 화면은 몇 초 안에 보낸다 |
| 요청 제한 | IP마다 10분에 6000번 | 한 반이 같은 IP를 쓴다. 30명이 10초마다 보내도 1800번이다 |
