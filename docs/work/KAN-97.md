# KAN-97 관리자: 사용자 조치 (이력, 정지와 해제)

- Jira: [KAN-97](https://it-ting.atlassian.net/browse/KAN-97)
- 브랜치: `feature/common/KAN-97-admin-user-action`

## 계획

### 목표

정지 기록 테이블(`user_suspension`)과 로그인의 정지 확인은 있지만, 정지를 내리고 푸는 방법이 없다. 관리자가 신고를 거쳐 사용자를 열어 이력을 보고 7일 정지와 해제를 하는 API와 `/admin`의 "사용자 조치" 화면을 만든다([명세](../spec/11-admin.md#관리자--사용자-조치)).

- `GET /api/v1/admin/users/{userId}` ([API 명세](../api/11-admin.md#get-apiv1adminusersuserid))
- `POST /api/v1/admin/users/{userId}/suspensions` ([API 명세](../api/11-admin.md#post-apiv1adminusersuseridsuspensions))
- `PUT /api/v1/admin/users/{userId}/suspensions/{suspensionId}/lift` ([API 명세](../api/11-admin.md#put-apiv1adminusersuseridsuspensionssuspensionidlift))
- `GET /api/v1/admin/report-targets`에 `ownerId`를 더한다(그 사람이 받은 신고)

범위 밖:
- 사용자를 이름으로 찾는 기능: 명세가 두지 않는다(신고를 거쳐서만 연다)
- 현황의 정지 중인 사용자 수: KAN-100

### 정한 것

| # | 질문 | 정한 답 | 정한 사람 |
|---|---|---|---|
| 1 | 여는 길 | 신고 처리의 작성자 · 신고된 사용자를 눌러서만 연다 | 명세 11 사용자 조치 1 |
| 2 | 보여 줄 것 | 사용자 표시, 지금 정지 중인지와 끝나는 시각, 받은 신고와 처리 결과, 지난 정지 이력(사유, 기간, 내린 관리자) | 명세 11 사용자 조치 1 |
| 3 | 정지 사유 | 스팸·홍보 / 욕설·비하·괴롭힘 / 음란물 / 서비스 악용 / 개인정보 노출 / 기타에서 고르고 한 줄을 덧붙일 수 있다 | 명세 11 사용자 조치 2 |
| 4 | 기간 | 늘 7일 | 명세 11 사용자 조치 2 |
| 5 | 해제 | 7일이 지나면 저절로 풀리고, 그 전에는 관리자가 사유를 남기고 푼다 | 명세 11 사용자 조치 4 |
| 6 | 로그인 | 정지 중이면 `403 ACCOUNT_SUSPENDED`와 사유 · 끝나는 시각 | KAN-38 · 60 (이미 있음) |
| 7 | 아래 A ~ G | 제안대로 | Claude가 정함 (2026-12-08 사용자 위임: "알아서 끝까지 진행") |

### 이번에 정할 것

위임에 따라 제안대로 정하고 진행한다.

| # | 무엇 | 제안 | 까닭 |
|---|---|---|---|
| A | 정지하면 그 사람의 세션 | 모든 기기에서 바로 지운다 | 명세 3 "정지된 사람은 로그인할 수 없다". 세션을 두면 정지된 채로 계속 쓴다. 비밀번호 재설정 · 탈퇴도 같은 방법이다 |
| B | 사유를 저장하는 모양 | `user_suspension.reason`에 `고른 사유` 또는 `고른 사유: 덧붙인 글`을 글로 저장한다. 덧붙인 글은 100자까지 | 로그인 팝업이 이 값을 그대로 보여 준다(명세 3). 칼럼(200자)을 바꾸지 않아도 된다 |
| C | 정지할 수 없는 사람 | 자기 자신, 다른 관리자, 탈퇴한 사람, 이미 정지 중인 사람 | 관리자끼리 잠그는 사고를 막는다. 관리자 역할은 DB에서 뺀다 |
| D | 해제 주소 | `PUT …/suspensions/{suspensionId}/lift`와 본문 `reason` | 해제는 사유를 받아야 해서 본문이 필요하다. 정지 기록 하나에 해제가 하나다 |
| E | 받은 신고 | 신고 목록 API에 `ownerId`를 더해 그 사람이 쓴 대상과 그 사람을 신고한 것을 준다 | 신고는 커뮤니티 영역이 읽는다. 같은 모양을 한 번 더 만들지 않는다 |
| F | 해제 사유 | 필수, 200자까지 | 신고 처리의 사유와 같다 |
| G | 정지된 사람에게 알림 | 보내지 않는다 | 로그인할 수 없어 볼 수 없다. 로그인 팝업이 알린다 |

### 만들 것

| 파일 | 내용 |
|---|---|
| `user/domain/SuspensionReason.java`, `UserSuspension.java`, `UserErrorCode.java` | 사유 목록, 정지 · 해제, 에러 코드 |
| `user/service/UserAdminService.java`, `user/controller/UserAdminController.java`, `user/dto/Admin*.java` | API 3개 |
| `community/…/ReportAdmin*` | 목록의 `ownerId` |
| `docs/api/11-admin.md` | API, 정한 것 |
| `frontend/src/screens/admin/UserAction.tsx`, `api/admin/` | 사용자 조치 화면을 실제 서버에. 신고 처리의 "쓴 사람"에서 연다 |

테이블은 바꾸지 않는다.

### 테스트

| API | 정상 | 실패 |
|---|---|---|
| `GET /admin/users/{userId}` | 지금 정지와 지난 정지 이력, 계정 정보(이메일)는 없음 | 일반 계정 → `403`, 없는 사람 → `404 USER_NOT_FOUND` |
| `POST …/suspensions` | 7일 정지, 세션이 지워져 그 사람의 요청이 `401`, 로그인하면 `403 ACCOUNT_SUSPENDED`와 사유 | 이미 정지 중 → `409 USER_ALREADY_SUSPENDED`, 자기 자신 · 관리자 → `409 SUSPENSION_NOT_ALLOWED`, 사유 없음 → `400` |
| `PUT …/lift` | 해제 뒤 다시 로그인됨, 해제한 관리자와 사유가 남음 | 이미 끝났거나 해제함 → `409 SUSPENSION_NOT_ACTIVE`, 없는 기록 → `404 SUSPENSION_NOT_FOUND` |
| `GET /admin/report-targets?ownerId=` | 그 사람이 쓴 대상과 그 사람을 신고한 것만 | — |

## 결과

### 한눈에 보기

정지 한 번이 지나가는 길이다.

```mermaid
flowchart TD
    A["POST /admin/users/{userId}/suspensions"] --> B{"관리자인가"}
    B -- 아니오 --> B1["403 FORBIDDEN"]
    B -- 예 --> C["그 사람의 계정 줄 잠금"]
    C --> D{"있고 탈퇴하지 않았는가"}
    D -- 아니오 --> D1["404 USER_NOT_FOUND"]
    D -- 예 --> E{"자기 자신이거나 관리자인가"}
    E -- 예 --> E1["409 SUSPENSION_NOT_ALLOWED"]
    E -- 아니오 --> F{"이미 정지 중인가"}
    F -- 예 --> F1["409 USER_ALREADY_SUSPENDED"]
    F -- 아니오 --> G["user_suspension 한 줄<br/>지금 ~ 7일 뒤, 사유 = 고른 사유: 덧붙인 글"]
    G --> H["그 사람의 세션을 모든 기기에서 지움<br/>(커밋한 뒤에 한 번 더)"]
    H --> I["201 사용자 조치 정보"]
```

정지부터 해제까지의 순서다.

```mermaid
sequenceDiagram
    participant A as 관리자
    participant S as 서버
    participant U as 정지된 사람
    A->>S: POST /admin/users/12/suspensions
    S->>S: 정지 기록, 세션 삭제
    S-->>A: 201
    U->>S: GET /me (옛 세션)
    S-->>U: 401 UNAUTHENTICATED
    U->>S: POST /sessions
    S-->>U: 403 ACCOUNT_SUSPENDED (사유, 끝나는 시각)
    A->>S: PUT /admin/users/12/suspensions/5/lift
    S->>S: lifted_at, lifted_by, lift_reason
    S-->>A: 200
    U->>S: POST /sessions
    S-->>U: 201
```

테이블은 바꾸지 않았다.

### 바꾼 것

| 무엇 | 내용 |
|---|---|
| API 3개 | `GET /admin/users/{userId}`, `POST …/suspensions`, `PUT …/suspensions/{suspensionId}/lift`. `user` 패키지의 `UserAdminController` · `UserAdminService` |
| 정지 사유 | `SuspensionReason`(여섯 가지, 7일, 글자 수). `UserSuspension`에 `impose` · `lift` · `isActiveAt` |
| 에러 코드 | `UserErrorCode`에 `USER_ALREADY_SUSPENDED`, `SUSPENSION_NOT_ALLOWED`, `SUSPENSION_NOT_FOUND`, `SUSPENSION_NOT_ACTIVE` |
| 신고 목록 | `GET /admin/report-targets`에 `ownerId`. 그 사람이 쓴 대상과 그 사람을 신고한 것만 준다. 지운 방명록 글은 `report_action.target_owner_id`로 찾는다 |
| 요청마다 정지 확인 | `global/security/SuspensionInterceptor`. 정지 중인 계정의 세션을 지우고 `401` |
| 문서 | `docs/api/11-admin.md`(API 3개, 영역 규칙 "사용자 조치", `ownerId`, 정한 것), `docs/api-convention.md`(로그인 규칙), `docs/db/account.md`(사유를 저장하는 모양, 7일) |
| 프론트엔드 | `screens/admin/UserAction.tsx`(이력 · 받은 신고 · 정지 · 해제). 신고 처리의 "쓴 사람"을 눌러 연다. `api/admin`의 타입 · 호출 · 훅 · 목. 옛 초안의 "사용자 조치" 메뉴와 목(`sanctionStore`, `/admin/members`)은 지웠다 |

### 확인한 것

- `backend/`에서 `./gradlew build` 통과(테스트 903개, 실패 0). 새 테스트 `UserAdminApiTests` 10개, 기존 `ReportAdminApiTests` 11개 통과
- `frontend/`에서 `tsc --noEmit`, ESLint(바꾼 폴더) 통과. `npm test`는 725개 가운데 1개 실패: `unsaved-guard.test.ts`는 Windows의 경로 구분자 때문에 이 PC에서만 실패하는 기존 문제다. 화면 테스트 `admin-report-handling.test.ts`에 "쓴 사람을 눌러 정지 → 해제"를 더했다
- 화면 연동: 내 전용 MySQL · Redis와 `app.jar`, 실제 모드 프론트엔드(`/admin?m=reports`)로 확인했다
  - 신고 처리의 "쓴 사람"을 누르면 사용자 조치가 열리고, 받은 신고 3개(사용자 신고 1, 글 2)와 "정지된 적이 없어요"가 보임
  - 사유 "스팸·홍보"와 덧붙인 글로 정지 → "정지 중 · 2026.12.15까지", 정지 이력 한 줄
  - 그 사람이 로그인하면 `403 ACCOUNT_SUSPENDED`와 `스팸·홍보: 외부 판매 링크 반복`, 끝나는 시각
  - 해제 사유를 쓰고 해제 → "정상", 이력에 해제한 관리자 · 시각 · 사유, 그 사람이 다시 로그인됨(`201`)
  - 신고 목록의 "쓴 사람" 칸이 "정지 1번"으로 바뀜
- 로컬 코드 리뷰: P0 0건, P1 0건. 리뷰하며 하나를 고쳤다: 정지가 커밋되기 직전에 로그인해 생긴 세션이 남을 수 있어, 커밋한 뒤에 세션을 한 번 더 지운다
- Codex 리뷰 P1 2건 고침
  - 정지와 같은 순간에 진행된 로그인이 정지 확인을 지난 뒤 세션을 저장하면 삭제를 피했다. 로그인한 요청마다 정지 중인지 보고, 정지 중이면 그 세션을 지우고 `401 UNAUTHENTICATED`로 답한다(`SuspensionInterceptor`, 테스트 1개). `docs/api-convention.md`의 로그인 규칙에 적었다
  - 명세의 "받은 신고 한 건 → 신고 처리"가 빠져 있었다. 받은 신고 줄의 "자세히"가 그 신고의 자세히 보기를 연다(화면 테스트에 더함)

### 계획과 달라진 점

- "이번에 정할 것" A ~ G는 사용자 위임(2026-12-08)에 따라 Claude가 제안대로 정했다.
- 옛 초안의 "사용자 조치" 메뉴를 지웠다. 명세가 신고를 거쳐서만 열게 했기 때문이다. 목 모드에서도 신고 처리의 "쓴 사람"으로 연다.
- 응답에 `isAdmin`을 더했다. 화면이 정지 칸을 보여 줄지 정하는 데 쓴다.
- 탈퇴한 사용자도 조회는 된다(받은 신고의 처리 기록이 남아 있다). 정지는 `404 USER_NOT_FOUND`다.
- 세션을 커밋 뒤에 한 번 더 지우는 것과 요청마다 정지를 확인하는 것은 계획에 없었다. 요청마다 조회가 한 번 는다(`user_suspension`의 `user_id` 색인).

### 남은 일

- ~~정지되기 전에 열어 둔 실시간 소식 연결(SSE)은 끊지 않는다~~ → KAN-109에서 확인: **끊긴다.** 정지가 그 계정의 세션을 모두 지우고(`SessionService.endAll`), 세션이 지워지면 그 세션으로 연 연결이 끊긴다(KAN-57). 다시 연결하면 `401`이다. 테스트는 `EventStreamApiTests`의 "관리자가 정지하면 …"
- 받은 신고는 처리 전 · 처리한 것을 각각 최근 20개만 보여 준다. 더 넘기는 화면은 없다.
- 현황의 정지 중인 사용자 수는 KAN-100에서 한다.

### 검토 순서

1. `docs/api/11-admin.md`의 "사용자 조치" 규칙과 API 3개
2. `user/service/UserAdminService.java`, `user/domain/UserSuspension.java` · `SuspensionReason.java`
3. `community/repository/ReportAdminQueryRepository.java`의 `ownedBy`
4. `UserAdminApiTests.java`
5. `frontend/src/screens/admin/UserAction.tsx`, `ReportHandling.tsx`

