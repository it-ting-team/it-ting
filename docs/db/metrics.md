# 주간 지표

관리자 화면의 "지표"가 보는 숫자를 미리 세어 둔 것이다. 무엇을 왜 세는지는 [모니터링 지표](../infra/monitoring-metrics.md)에, 화면은 [관리자 – 지표](../spec/11-admin.md#관리자--지표)에, API는 [관리자 API의 지표](../api/11-admin.md#지표)에 있다. 코드는 `dashboard` 패키지에 있다.

## `weekly_metric`

한 주의 지표 하나가 한 줄이다. 누구의 것인지 알 수 없는 숫자만 있다.

| 컬럼 이름 | 타입 | 외래키·기본키 | NULL 허용 여부·UNIQUE 여부·도메인 범위 | 설명 |
| --- | --- | --- | --- | --- |
| `week_start` | `DATE` | 복합 PK | `NOT NULL` | 그 주의 월요일(한국 날짜) |
| `metric` | `VARCHAR(60)` | 복합 PK | `NOT NULL`, 아래 표의 이름 | 지표의 이름 |
| `dimension` | `VARCHAR(80)` | 복합 PK | `NOT NULL`, 기본 빈 글 | 같은 지표를 나누는 값. `button`은 버튼 · 카드의 이름 |
| `numerator` | `BIGINT` | — | `NULL` 허용 | 수, 또는 비율의 분자 |
| `denominator` | `BIGINT` | — | `NULL` 허용 | 비율의 분모. 비율이 아니면 비운다 |
| `value` | `DECIMAL(18,2)` | — | `NULL` 허용 | 평균 · 중앙값 · 횟수처럼 곁들이는 숫자 |
| `complete` | `BOOLEAN` | — | `NOT NULL` | 관찰 기간이 끝났으면 참. 거짓이면 다음 집계에서 바뀔 수 있다 |
| `computed_at` | `DATETIME(6)` | — | `NOT NULL` | 집계한 시각(UTC) |

기본키는 `(week_start, metric, dimension)`이다.

- 서버가 매일 05:10(한국 시간, `WeeklyMetricJob`)에 이번 주를 포함한 최근 6주를 다시 세어, 그 주의 줄을 지우고 다시 넣는다(한 주가 한 트랜잭션). 관리자가 "지금 다시 집계"를 눌러도 같은 일을 한다. 그보다 오래된 주는 건드리지 않는다.
- 줄을 지우는 정리 작업은 없다. 원본(`activity_event`는 1년, `notification`은 30일)이 지워진 뒤에도 지난 주의 숫자를 보려는 것이다.
- `created_at` · `updated_at`은 두지 않는다. `computed_at`이 그 역할이다.
- 엔티티를 두지 않고 SQL로 넣고 읽는다.

### 세는 기준

- 한 주는 한국 시간 월요일 0시부터 다음 월요일 0시 전까지다.
- 관리자 계정(`user.role = ADMIN`)이 한 일은 세지 않는다. 계정으로 세는 지표에서는 관리자를 빼고, 행동 기록은 계정이 붙은 줄이 관리자의 것이면 뺀다. 대화방 · 대화 요청 · 모임 · 신청 · 글 · 방명록은 관리자가 낀 것(관리자가 든 1:1 방, 관리자가 보내거나 받은 요청, 관리자가 연 모임, 관리자의 신청, 관리자가 쓴 글, 관리자가 쓰거나 받은 방명록)을 뺀다. 로그인하기 전의 행동 기록(계정이 없는 줄)은 누구인지 몰라 빼지 못한다.
- "방문 흐름"은 `activity_event.visit_id`가 같은 줄이다(탭 하나). 방문 식별자가 없는 줄은 흐름 수에 들지 않는다.
- 접속한 날은 `user_visit`(KAN-100), 행동 기록은 `activity_event`(KAN-90 · 91 · 93), 모임 신청의 상태 변경은 `meetup_application_history`(KAN-91)에서 읽는다. 모으기 시작하기 전의 주는 0이다.

### 지표

`numerator` / `denominator` / `value`에 무엇이 들어가는지와, 언제 `complete`가 참이 되는지다. "주가 끝남"은 다음 월요일 0시가 지난 것이다.

| `metric` | 분자(수) | 분모 | `value` | 끝나는 때 |
|---|---|---|---|---|
| `active_users` | 그 주에 하루라도 접속한 계정 | — | — | 주가 끝남 |
| `dau_avg` | 사람 · 날 수 | — | 하루 평균(끝나지 않은 주는 오늘까지로 나눔) | 주가 끝남 |
| `mau` | 그 주의 마지막 날까지 30일 동안 접속한 계정 | — | — | 주가 끝나고, 접속 기록을 모은 지 30일이 됨 |
| `signups` | 그 주에 생긴 계정 | — | — | 주가 끝남 |
| `onboarded_7d` | 그 가운데 가입 뒤 7일 안에 온보딩을 마친 계정 | `signups` | — | 주가 끝나고 7일 |
| `usage_days_1` · `_2_3` · `_4plus` | 그 주에 1일 · 2 ~ 3일 · 4일 이상 접속한 계정 | — | — | 주가 끝남 |
| `active_new` · `_returning` · `_resurrected` | 활성 계정 가운데 처음 온 · 지난주에도 온 · 쉬었다 돌아온 계정 | — | — | 주가 끝남 |
| `withdrawals` | 그 주의 탈퇴(`user_withdrawal`) | — | — | 주가 끝남 |
| `revisit_d1` · `_d2_3` · `_d4_7` · `_none` | 그 주에 처음 접속한 계정이 다른 날 처음 다시 오기까지 1일 · 2 ~ 3일 · 4 ~ 7일 · 7일 안에 없음 | 그 주에 처음 접속한 계정 | — | 주가 끝나고 7일 |
| `retention_w2` · `_w3` · `_w4` | 그 주에 가입한 계정 가운데 가입한 주를 1주차로 2 · 3 · 4주차에 접속한 계정 | `signups` | — | 그 주차가 끝남 |
| `login_view` | `SCREEN_VIEW` `/login`이 있는 방문 흐름 | — | — | 주가 끝남 |
| `login_attempt` · `login_success` | `LOGIN_SUCCESS` · `LOGIN_FAILURE`가 있는 흐름 · `LOGIN_SUCCESS`가 있는 흐름 | — | — | 주가 끝남 |
| `signup_view` | `SCREEN_VIEW` `/signup`이 있는 흐름 | — | — | 주가 끝남 |
| `email_code_sent` · `email_code_verified` · `ssafy_code_sent` · `ssafy_code_verified` | 그 기록이 있는 흐름 | — | — | 주가 끝남 |
| `signup_completed` | `SIGNUP_COMPLETED` 줄 수 | — | — | 주가 끝남 |
| `code_resent` | 한 흐름에서 같은 종류의 코드를 두 번째부터 보낸 수 | — | — | 주가 끝남 |
| `code_mismatch` · `code_expired` | `*_CODE_MISMATCH` · `*_CODE_EXPIRED` 줄 수 | — | — | 주가 끝남 |
| `mail_sent` · `mail_sent_day_max` | `MAIL_SENT` 줄 수 · 가장 많이 보낸 날(한국 날짜)의 수 | — | — | 주가 끝남 |
| `button`(`dimension` = 이름) | 그 버튼 · 카드를 누른 흐름 | 본 흐름 | 총 클릭 수 | 주가 끝남 |
| `meetup_viewers` · `community_viewers` · `chat_viewers` · `explore_viewers` | 그 기능의 화면을 연 계정(`SCREEN_VIEW`) | — | — | 주가 끝남 |
| `meetup_doers` | 모임을 열었거나 신청(다시 신청 포함)한 계정 | — | — | 주가 끝남 |
| `post_writers` · `comment_writers` · `chat_senders` | 글 · 댓글을 쓴 계정, `TEXT` 메시지를 보낸 계정 | — | — | 주가 끝남 |
| `explore_doers` | 오늘의 추천을 받았거나 다른 사람의 땅굴에 들어간 계정 | — | — | 주가 끝남 |
| `burrow_visitors` | 다른 사람의 땅굴에 들어간 계정 | — | 들어간 횟수 | 주가 끝남 |
| `guestbook_writers` | 방명록을 쓴 계정 | — | 쓴 횟수 | 주가 끝남 |
| `first_chat_rate` | 그 주에 열린 1:1 방 가운데 두 사람 모두 `TEXT` 메시지를 보낸 방 | 그 주에 열린 1:1 방 | — | 주가 끝남 |
| `chat_request_accept_rate` | 그 주에 보낸 대화 요청 가운데 수락된 것 | 그 주에 보낸 요청 | — | 주가 끝나고 5일 |
| `meetup_success_rate` | 그 주에 시작 시각이 지난 모임 가운데 취소 · 삭제되지 않고 확정 참여자가 있는 모임 | 그 주에 시작 시각이 지난 모임 | — | 주가 끝남 |
| `meetup_decision_hours` | 그 주에 수락 · 거절된 신청 수 | — | 신청부터 걸린 시간의 중앙값(시간) | 주가 끝남 |
| `meetup_cancel_after_confirm` | 그 주의 참여 취소 · 내보내기 수 | 그 주의 확정 수 | — | 주가 끝남 |
| `post_reply_rate` | 댓글이 달린 글 | 그 주에 쓴 글 가운데 쓴 지 48시간이 지난 글 | — | 주가 끝나고 48시간 |
| `post_likes` · `comment_likes` | `POST_LIKED` · `COMMENT_LIKED` 줄 수 | — | — | 주가 끝남 |
| `regular_adders` | 단골로 등록한 계정 | — | 등록한 횟수 | 주가 끝남 |
| `guestbook_return_rate` | 받은 사람이 7일 안에 쓴 사람의 땅굴에 방명록을 남긴 쌍 | 그 주에 방명록을 쓴 (쓴 사람, 받은 사람) 쌍 | — | 주가 끝나고 7일 |
| `isolated_rate` | 그 가운데 대화방도 확정된 모임도 없는 계정 | 주가 끝난 때 가입한 지 2주가 지난 계정(탈퇴 제외) | — | 주가 끝남 |

- `meetup_cancel_after_confirm`의 분자와 분모는 같은 신청이 아니다. 그 주에 일어난 수끼리 견준 것이라 100%를 넘을 수 있다.
- KAN-139부터 1:1 방을 열 때 요청의 인사를 요청한 사람의 `TEXT`로 넣는다. 그래서 `chat_senders`에는 인사를 붙인 요청이 수락된 요청자가 들어가고, `first_chat_rate`는 인사가 있으면 수락한 사람이 한 번만 보내도 분자에 든다. KAN-139 전후의 값을 그대로 견주지 않는다.
- `isolated_rate`는 지금 탈퇴하지 않은 계정을 기준으로 지난 주를 다시 센다. 그 뒤에 탈퇴한 계정은 빠진다.
- 지표 문서의 지표 가운데 아직 세지 않는 것: 추천 전환율, 메시지 응답 시간, 대화 유지, 알림 읽음률, 푸시 구독률, 기능 간 이동. `docs/work/KAN-94.md`의 "남은 일"에 있다.
