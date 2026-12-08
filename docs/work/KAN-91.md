# KAN-91 사용자 행동 기록 ②: 지워지거나 덮어쓰이는 기록의 이력

- Jira: [KAN-91](https://it-ting.atlassian.net/browse/KAN-91)
- 브랜치: `feature/be/KAN-91-metric-history`

## 계획

### 목표

`docs/infra/monitoring-metrics.md`의 "지워지거나 덮어쓰이는 기록" 가운데 아직 남지 않는 것을 남긴다. 지난 주의 값을 나중에 다시 셀 수 있게 하려는 것이다.

| 기록 | 지금 | 이번에 |
|---|---|---|
| 접속 기록 | `user_visit`에 남는다(KAN-100) | 하지 않는다 |
| 인증 코드 · 가입 진행 | `activity_event`에 남는다(KAN-90) | 하지 않는다 |
| `meetup_application` | 마지막 상태 하나뿐 | 상태가 바뀔 때마다 이력 한 줄 |
| `guestbook_entry` | 지우면 사라진다 | 쓴 때를 따로 남긴다 |
| 좋아요 · 단골 | 끄면 지운다 | 켠 때를 따로 남긴다 |
| `notification` | 30일 뒤 지운다 | 하지 않는다. 주간 집계 결과를 보관하는 것으로 푼다(KAN-94) |

범위 밖:
- 집계와 보는 방법(KAN-94)
- 북마크와 모임 찜. 문서의 영향 지표가 "좋아요 수, 단골 등록 수"뿐이라 남기지 않는다

### 정한 것

| # | 질문 | 정한 답 | 정한 사람 |
|---|---|---|---|
| 1 | 행동 기록의 보관 기간 | 1년 | 사용자 (2026-12-09) |
| 2 | 저장할 곳 | `activity_event`(KAN-90) | KAN-90 |

### 이번에 정할 것

| # | 무엇 | 정한 답 | 까닭 | 정한 사람 |
|---|---|---|---|---|
| A | 모임 신청 이력을 둘 곳 | 모임 영역의 새 테이블 `meetup_application_history` | 상태를 바꾸는 트랜잭션과 함께 저장돼야 하고, 신청 처리 시간은 한 신청의 줄을 순서대로 읽어 센다. 1년 뒤 지우는 `activity_event`와 성격이 다르다 | Claude가 정함(2026-12-09 위임) |
| B | 이미 있는 신청 | 신청한 시각의 `PENDING`과 마지막 변경을 옮긴다 | 알 수 있는 만큼만. 사이의 변경은 남아 있지 않다 | Claude가 정함(2026-12-09 위임) |
| C | 방명록 · 좋아요 · 단골 | `activity_event`에 종류 4개를 더하고 `subject_id` 칼럼을 더한다 | 답방률은 "누가 누구에게"가 있어야 센다. 테이블을 영역마다 더 만들지 않는다 | Claude가 정함(2026-12-09 위임) |
| D | 다른 영역의 테이블에 쓰기 | 방명록 · 커뮤니티 · 땅굴의 서비스가 `ActivityRecorder`를 부른다. `docs/db/activity.md`에 예외로 적는다 | 알림(`NotificationService`)과 같은 모양이다. 일어난 일을 아는 쪽이 남긴다 | Claude가 정함(2026-12-09 위임). 사용자 확인 필요 |
| E | 실패했을 때 | 트랜잭션 안에서 기록이 실패하면 예외를 그대로 던진다 | 교착으로 DB가 트랜잭션을 되돌린 것을 삼키면 뒤의 쓰기만 따로 저장된다 | Claude가 정함(2026-12-09 위임) |
| F | 이미 켠 것을 다시 누름 | 남기지 않는다 | 줄이 실제로 생긴 때만 센다 | Claude가 정함(2026-12-09 위임) |

### 만들 것

| 파일 | 내용 |
|---|---|
| `V20261209_0310__create_meetup_application_history.sql` | 테이블, 이미 있는 신청 옮기기 |
| `V20261209_0311__add_activity_event_subject_id.sql` | `activity_event.subject_id` |
| `meetup/repository/MeetupParticipationRepository` | 상태를 쓰는 네 곳에서 이력 넣기 |
| `activity`의 종류 · 저장 · 기록 | 종류 4개, `subject_id`, 트랜잭션 안에서는 예외 던지기 |
| `GuestbookService`, `PostReactionService`, `CommentService`, `RegularBurrowService` | 기록 남기기 |

### 테스트

- 신청 → 철회 → 다시 신청, 수락 → 취소, 마감 작업, 수락 롤백에서 이력이 맞는지
- 좋아요 · 단골을 두 번 눌러도 한 줄인지, 해제해도 남는지
- 방명록 기록에 내용이 없는지

## 결과

### 한눈에 보기

```mermaid
flowchart TD
    A["신청 · 철회 · 수락 · 거절 · 취소 · 내보내기"] --> R["MeetupParticipationRepository"]
    J["마감 작업 · 모임 취소"] --> R
    R --> U["meetup_application<br/>마지막 상태"]
    R --> H["meetup_application_history<br/>바뀔 때마다 한 줄"]
    G["방명록 쓰기"] --> X{"줄이 새로 생겼나"}
    L["글 · 댓글 좋아요"] --> X
    S["단골 등록"] --> X
    X -- 예 --> E["activity_event<br/>GUESTBOOK_WRITTEN · POST_LIKED<br/>COMMENT_LIKED · REGULAR_ADDED"]
    X -- 아니오 --> N["남기지 않음"]
```

```mermaid
erDiagram
    meetup_application ||--o{ meetup_application_history : "상태 변경"
    user ||--o{ activity_event : "한 사람"
    meetup_application_history {
        BIGINT id PK
        BIGINT application_id FK
        ENUM status
        DATETIME changed_at
    }
    activity_event {
        BIGINT id PK
        VARCHAR name
        BIGINT user_id FK
        BIGINT subject_id "새 칼럼, 외래키 없음"
        DATETIME created_at
    }
```

새로 만든 테이블은 `meetup_application_history`다. `activity_event`에는 칼럼 하나를 더했다. `meetup_application`과 `user`는 읽기만 한다.

### 바꾼 것

| 파일 | 내용 |
|---|---|
| `backend/src/main/resources/db/migration/V20261209_0310__create_meetup_application_history.sql` | 새 테이블, 이미 있는 신청 옮기기 |
| `backend/src/main/resources/db/migration/V20261209_0311__add_activity_event_subject_id.sql` | `subject_id` |
| `backend/.../meetup/repository/MeetupParticipationRepository.java` | `insertApplication`, `reopenApplication`, `changeStatus`, `closePending`에서 이력 넣기 |
| `backend/.../activity/domain/ActivityEventName.java` | 종류 4개 |
| `backend/.../activity/repository/ActivityEventRepository.java`, `service/ActivityRecorder.java` | `subject_id`, 트랜잭션 안에서는 예외를 던짐 |
| `backend/.../guestbook/service/GuestbookService.java` | `GUESTBOOK_WRITTEN` |
| `backend/.../community/service/PostReactionService.java`, `CommentService.java` | `POST_LIKED`, `COMMENT_LIKED` |
| `backend/.../burrow/service/RegularBurrowService.java`, `repository/RegularBurrowRepository.java` | `REGULAR_ADDED`. 넣은 줄 수를 돌려받음 |
| 테스트 4개 파일 | 이력과 기록 확인 |
| `docs/db/meetup.md`, `docs/db/activity.md`, `docs/db/README.md`, `docs/infra/monitoring-metrics.md` | 문서 |

API의 주소, 요청, 응답은 바뀌지 않았다.

### 확인한 것

- `backend/`에서 `./gradlew build` 통과(결과는 PR 본문)
- `MeetupApplicationApiTests`, `PostReactionApiTests`, `CommentLikeApiTests`, `BurrowSocialApiTests`에 단언을 더함

### 계획과 달라진 점

- 처음 설계에는 북마크와 모임 찜도 있었지만 영향을 받는 지표가 없어 뺐다.
- KAN-90에서는 기록 실패를 늘 삼켰다. 트랜잭션 안에서 부르는 곳이 생겨, 그때는 예외를 던지게 바꿨다.

### 남은 일

- KAN-94: 이 이력으로 집계한다
- 사용자 확인: 다른 영역의 서비스가 `activity_event`에 쓰는 것(위 D)

### 검토 순서

1. `docs/db/meetup.md`의 `meetup_application_history`, `docs/db/activity.md`의 "지워지는 줄의 이력"
2. 마이그레이션 2개
3. `MeetupParticipationRepository.java`
4. `ActivityRecorder.java`
5. 서비스 4개와 테스트
