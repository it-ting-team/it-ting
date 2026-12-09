# KAN-96 관리자: 신고 처리 (목록, 복구 · 삭제 · 문제없음)

- Jira: [KAN-96](https://it-ting.atlassian.net/browse/KAN-96)
- 브랜치: `feature/common/KAN-96-admin-report-handling`

## 계획

### 목표

신고가 쌓여도 처리할 방법이 없다. 관리자가 신고된 대상을 보고 복구 · 삭제 · 문제없음으로 닫는 API와 `/admin`의 "신고 처리" 화면을 만든다([명세](../spec/11-admin.md#관리자--신고-처리)).

- `GET /api/v1/admin/report-targets` ([API 명세](../api/11-admin.md#get-apiv1adminreport-targets))
- `GET /api/v1/admin/report-targets/{targetType}/{targetId}` ([API 명세](../api/11-admin.md#get-apiv1adminreport-targetstargettypetargetid))
- `POST /api/v1/admin/report-targets/{targetType}/{targetId}/actions` ([API 명세](../api/11-admin.md#post-apiv1adminreport-targetstargettypetargetidactions))

범위 밖:
- 사용자 정지 · 해제와 "사용자 조치" 화면: KAN-97. 이번에는 작성자의 이력 숫자만 보여 주고, 사용자 조치로 가는 링크는 KAN-97에서 잇는다
- 현황의 "처리 안 된 신고 수": KAN-100

### 정한 것

| # | 질문 | 정한 답 | 정한 사람 |
|---|---|---|---|
| 1 | 목록의 한 줄 | 신고 대상(글 · 댓글 · 방명록 글 · 사용자) 하나 | 명세 11 신고 처리 1 |
| 2 | 처리 종류 | 복구 / 삭제 / 문제없음. 가려진 대상에는 복구와 삭제, 가려지지 않은 대상에는 문제없음과 삭제, 사용자 신고에는 문제없음만 | 명세 11 신고 처리 4 |
| 3 | 처리한 뒤 | 그 대상에 쌓인 신고를 한꺼번에 닫는다. 복구 · 문제없음이면 신고 수를 0부터 다시 센다 | 명세 11 신고 처리 5 |
| 4 | 볼 수 없는 것 | 채팅 대화, 계정 정보(이메일 · Mattermost ID) | 명세 11 신고 처리 2 |
| 5 | 기록 | `report_action`에 누가 언제 무엇을 왜. 신고 종결은 신고마다 한 줄, 복구는 대상에 한 줄 | `docs/db/community.md` |
| 6 | 권한 | `/api/v1/admin/**`는 `ADMIN` 역할만 | KAN-95 |
| 7 | 아래 A ~ H | 제안대로 | Claude가 정함 (2026-12-08 사용자 위임: "알아서 끝까지 진행") |

### 이번에 정할 것

위임에 따라 제안대로 정하고 진행한다.

| # | 무엇 | 제안 | 까닭 |
|---|---|---|---|
| A | 주소 | 대상 하나가 자원이다: `/admin/report-targets`, 대상은 `{targetType}/{targetId}`로 가리킨다 | 처리는 신고 한 건이 아니라 대상에 한 번 한다(명세 4) |
| B | 목록 나누기 | `status=OPEN`(처리 안 된 신고가 있는 대상, 기본) / `CLOSED`(모두 닫힌 대상). 페이지 방식 20개, 최근 신고 · 최근 처리 순 | 처리할 것을 먼저 본다. 관리자 화면은 표라 페이지가 맞다 |
| C | 신고 수 | `OPEN`은 아직 닫지 않은 신고 수, `CLOSED`는 지금까지 받은 신고 수 | `OPEN`은 명세 5의 "0부터 다시 센다"와 같은 기준. 닫힌 대상은 처리 한 번에 닫은 신고를 따로 묶어 두지 않으므로 전체를 센다 |
| D | 문제없음 뒤에 다시 세는 방법 | 가리기에 세는 신고를 "마지막 복구 뒤 + 아직 닫지 않은 것"으로 바꾼다 | 지금은 복구만 경계라, 문제없음으로 닫은 신고 2건 뒤에 1건이 더 오면 가려진다(명세 5와 다름) |
| E | 삭제의 범위 | 작성자가 지울 때와 같다: 글은 달린 댓글까지, 댓글은 답글까지, 방명록 글은 줄을 지운다. 가려진 방명록 글도 관리자는 지울 수 있다 | 같은 "삭제"가 사람마다 다르면 안 된다 |
| F | 삭제 · 복구할 때 작성자 알림 | 보내지 않는다 | 명세 09에 그런 알림이 없다 |
| G | 처리 사유 | 필수, 1 ~ 200자 | 명세 4 "사유를 한 줄 남긴다" |
| H | 이력 숫자 | "신고로 처리된 횟수"는 삭제로 닫힌 그 사람의 대상 수, "정지 횟수"는 `user_suspension` 줄 수. 지운 방명록 글은 줄이 없어 작성자를 알 수 없으므로 `report_action.target_owner_id`를 더해 처리할 때 적어 둔다 | 방명록 글은 지우면 줄이 사라진다 |

### 테이블

`report_action`에 칼럼 하나를 더한다(새 마이그레이션).

| 칼럼 | 타입 | 설명 |
|---|---|---|
| `target_owner_id` | `BIGINT NULL` | 처리할 때 대상을 쓴 사람(사용자 신고면 그 사용자). 대상이 이미 없어 알 수 없으면 비운다 |

### 만들 것

| 파일 | 내용 |
|---|---|
| `backend/.../db/migration/V20261208_1157__add_report_action_target_owner.sql` | `target_owner_id` |
| `community/domain/ReportAction.java`, `ReportActionType.java` | 엔티티 |
| `community/repository/ReportActionRepository.java`, `ReportAdminQueryRepository.java` | 처리 기록, 목록 · 상세 조회 |
| `community/service/ReportAdminService.java` | 목록, 상세, 처리 |
| `community/controller/ReportAdminController.java` | API 3개 |
| `community/dto/Admin*.java` | 요청 · 응답 |
| `guestbook/service/GuestbookReportService.java` | 관리자용 읽기 · 복구 · 삭제 |
| `community/repository/ReportRepository.java` | D의 세는 기준 |
| `docs/api/11-admin.md`, `docs/db/community.md`, `docs/api/08-community.md` | API, 칼럼, 세는 기준 |
| `frontend/src/api/admin/`, `screens/admin/ReportHandling.tsx`, `Admin.tsx` | 신고 처리 화면을 실제 서버에 |

### 테스트

| API | 정상 | 실패 |
|---|---|---|
| `GET /admin/report-targets` | 대상별로 묶이고 신고 수 · 가려짐 · 이력이 맞음, `CLOSED`에 처리 결과 | 일반 계정 → `403 FORBIDDEN`, 틀린 `status` → `400 INVALID_INPUT` |
| `GET /admin/report-targets/{type}/{id}` | 고치기 전 버전까지, 처리 기록 | 신고된 적 없는 대상 → `404 REPORT_TARGET_NOT_FOUND` |
| `POST …/actions` | 복구 → 공개 + 다시 0부터, 삭제 → 지워짐, 문제없음 → 닫힘 + 다시 0부터 | 가려지지 않은 대상 복구 · 사용자 삭제 → `409 REPORT_ACTION_NOT_ALLOWED`, 닫을 신고 없음 → `409 REPORT_ALREADY_HANDLED`, 사유 없음 → `400` |

## 결과

### 한눈에 보기

처리 한 번이 지나가는 길이다.

```mermaid
flowchart TD
    A["POST /admin/report-targets/{targetType}/{targetId}/actions"] --> B{"관리자인가"}
    B -- 아니오 --> B1["403 FORBIDDEN"]
    B -- 예 --> C{"신고받은 적이 있는 대상인가"}
    C -- 아니오 --> C1["404 REPORT_TARGET_NOT_FOUND"]
    C -- 예 --> D["대상 잠금 → 닫지 않은 신고 잠금"]
    D --> E{"닫지 않은 신고가 있는가"}
    E -- 아니오 --> E1["409 REPORT_ALREADY_HANDLED"]
    E -- 예 --> F{"지금 상태에서 할 수 있는 처리인가"}
    F -- 아니오 --> F1["409 REPORT_ACTION_NOT_ALLOWED"]
    F -- "RESTORE<br/>(가려진 대상)" --> G["PUBLIC으로 바꿈<br/>TARGET_RESTORED 기록"]
    F -- "DELETE<br/>(사용자 · 지워진 대상 빼고)" --> H["대상 삭제<br/>글은 댓글까지, 댓글은 답글까지"]
    F -- "DISMISS<br/>(가려지지 않은 대상)" --> I["대상 그대로"]
    G --> J["신고마다 RESOLVED + report_action 한 줄"]
    H --> J
    I --> J
    J --> K["200"]
```

테이블은 `report_action`에 칼럼 하나를 더했다. `report`, `user`는 있던 테이블이다.

```mermaid
erDiagram
    report ||--o| report_action : "신고 종결"
    user ||--o{ report_action : "admin_id 관리자"
    user ||--o{ report_action : "target_owner_id 대상을 쓴 사람 (새 칼럼)"
    report_action {
        BIGINT id PK
        ENUM action_type
        BIGINT admin_id FK
        TEXT reason
        BIGINT report_id FK
        ENUM target_type
        BIGINT target_id
        BIGINT restored_through_report_id
        BIGINT target_owner_id FK "새 칼럼"
    }
```

### 바꾼 것

| 무엇 | 내용 |
|---|---|
| API 3개 | `GET /admin/report-targets`, `GET …/{targetType}/{targetId}`, `POST …/actions`. `community` 패키지의 `ReportAdminController` · `ReportAdminService` · `ReportAdminQueryRepository` |
| 처리 기록 | `ReportAction` 엔티티. 신고마다 한 줄(`REPORT_ACTIONED` · `REPORT_DISMISSED`), 복구는 대상에 한 줄(`TARGET_RESTORED`) |
| 마이그레이션 | `V20261208_1157__add_report_action_target_owner.sql`: `report_action.target_owner_id` |
| 가리는 기준 | `ReportRepository.countSinceLastRestore`가 닫지 않은(`RECEIVED`) 신고만 센다. 문제없음으로 닫은 뒤에 0부터 다시 세어진다 |
| 방명록 | `GuestbookReportService`에 관리자용 잠금 · 복구 · 삭제. 방명록 글의 상태는 여전히 그 영역의 코드로만 바뀐다 |
| 문서 | `docs/api/11-admin.md`(API 3개, 영역 규칙, 정한 것), `docs/api/08-community.md`(세는 기준), `docs/db/community.md`(칼럼, 세는 기준) |
| 프론트엔드 | `screens/admin/ReportHandling.tsx`(목록 · 자세히 · 처리), `api/admin`의 타입 · 호출 · 훅 · 목. 실제 모드의 관리자 메뉴에 "신고 처리"가 보인다. 옛 초안의 신고 목(`data/admin.ts`의 `reportStore`)은 `data/reportTargets.ts`로 바꿨다 |

### 확인한 것

- `backend/`에서 `./gradlew build` 통과(테스트 893개, 실패 0). 새 테스트 `ReportAdminApiTests` 11개, 기존 `ReportApiTests` 15개 · `ReportConcurrencyTests` 2개 통과
- `frontend/`에서 `tsc --noEmit`, ESLint(바꾼 폴더) 통과. `npm test`는 721개 가운데 1개 실패: `unsaved-guard.test.ts`는 Windows의 경로 구분자 때문에 이 PC에서만 실패하는 기존 문제다(CI에서는 통과)
- 화면 연동: 내 전용 MySQL · Redis와 `app.jar`, 실제 모드 프론트엔드(`/admin?m=reports`)로 확인했다. 계정 5개와 글 · 댓글 · 신고는 API로 만들었다
  - 세 명이 신고한 글이 "가려짐"으로 뜨고 복구 · 삭제 버튼만 보임, 사용자 신고는 문제없음만 보임
  - 자세히: 고치기 전 버전 2개, 신고 3건(기타 사유의 내용, 본 버전)
  - 복구 → 글이 `PUBLIC`, 댓글 삭제 → "지워짐"과 "신고로 삭제 1번", 사용자 문제없음 → "처리한 것" 탭에 처리한 관리자 · 시각 · 사유

- Codex 리뷰 P2 1건 고침: 마지막 페이지의 대상을 모두 처리해 페이지 수가 줄면 빈 목록에 갇히던 것. 그 페이지의 응답을 보고 마지막 페이지로 내린다
- Codex 재리뷰 P1 1건 고침: 위 수정의 첫 구현이 1페이지의 옛 캐시(`totalPages`가 더 큼)와 엇갈려 무한 렌더링을 일으켰다. 페이지를 내리기만 하게 바꾸고, 고치기 전 코드에서 `Too many re-renders`로 실패하는 화면 테스트 `admin-report-handling.test.ts`를 더했다

### 계획과 달라진 점

- "이번에 정할 것" A ~ H는 사용자 위임(2026-12-08)에 따라 Claude가 제안대로 정했다.
- C(신고 수)를 구현하면서 바꿨다. 닫힌 대상은 "마지막 처리에서 닫은 신고 수"가 아니라 "지금까지 받은 신고 수"다. 처리 한 번에 닫은 신고를 묶는 값이 없기 때문이다.
- 상세 응답은 처리 기록을 따로 묶지 않고 신고마다 `closing`으로 준다(저장한 모양 그대로). 복구는 `restores`로 준다.
- 응답에 `postId`(댓글이 달린 글)와 `allowedActions`(서버가 정한 할 수 있는 처리)를 더했다.
- 이미 지워진 대상(작성자가 먼저 지움)의 신고는 `DISMISS`로만 닫게 했다. 명세에 없던 경우다.
- 신고한 사람은 응답에 담지 않았다. 명세의 목록 항목에 없고, 명세가 계정 정보를 보이지 않게 했기 때문이다.

### 남은 일

- 사용자 조치 화면으로 가는 링크와 정지: KAN-97
- 현황의 "처리 안 된 신고 수": KAN-100 (`GET /admin/report-targets?status=OPEN`의 `totalItems`와 같은 값)
- ~~글을 지워도 그 글의 댓글에 들어온 신고는 열린 채 남는다~~ → KAN-109: 관리자가 글 · 댓글을 지우면 함께 지워진 댓글 · 답글의 신고도 문제없음으로 닫힌다. 작성자가 스스로 지운 글의 댓글 신고는 지금도 관리자가 닫는다
- 목록은 대상마다 쿼리를 몇 번씩 부른다(한 페이지 20개). 신고가 많아져 느려지면 묶어 읽게 바꾼다

### 검토 순서

1. `docs/api/11-admin.md`의 "신고 처리" 규칙과 API 3개
2. `ReportAdminService.handle` → `allowedActions` → `ReportRepository`의 세는 기준
3. `ReportAdminQueryRepository`, `ReportAdminService.describe` · `lastHandling`
4. `ReportAdminApiTests`
5. `frontend/src/screens/admin/ReportHandling.tsx`, `api/admin/`
