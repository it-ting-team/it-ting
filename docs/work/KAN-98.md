# KAN-98 관리자: 공지 (작성 · 수정 · 삭제, 공지 알림)

- Jira: [KAN-98](https://it-ting.atlassian.net/browse/KAN-98)
- 브랜치: `feature/common/KAN-98-admin-notice`

## 계획

### 목표

사용자가 공지를 읽는 API와 `notice` 테이블, 공지 알림의 종류(`NOTICE_PUBLISHED`)는 있지만 공지를 올리는 방법이 없다. 관리자가 공지를 올리고 고치고 지우는 API와 `/admin`의 "공지" 화면을 만든다([명세](../spec/11-admin.md#관리자--공지)).

- `POST /api/v1/admin/notices` ([API 명세](../api/11-admin.md#post-apiv1adminnotices))
- `PUT /api/v1/admin/notices/{noticeId}` ([API 명세](../api/11-admin.md#put-apiv1adminnoticesnoticeid))
- `DELETE /api/v1/admin/notices/{noticeId}` ([API 명세](../api/11-admin.md#delete-apiv1adminnoticesnoticeid))

범위 밖:
- 예약 게시, 임시 저장, 상단 고정: 명세에 없다

### 정한 것

| # | 질문 | 정한 답 | 정한 사람 |
|---|---|---|---|
| 1 | 목록 | 분류, 제목, 올린 날짜를 최신순으로 | 명세 11 공지 1 |
| 2 | 쓰는 것 | 분류(공지 / 업데이트 / 이벤트), 제목, 본문(줄바꿈만 있는 글). 올린 공지도 고칠 수 있다 | 명세 11 공지 2 |
| 3 | 삭제 | 삭제 확인을 거쳐 지운다. 지운 공지를 열면 안내 화면 | 명세 11 공지 3, KAN-58 (`deleted_at`, `NOTICE_NOT_FOUND`) |
| 4 | 알림 | 올리면 모든 사용자에게 공지 알림. 공지 알림을 끈 사람은 받지 않는다 | 명세 11 공지 4, 명세 09 |
| 5 | 제목 길이 | 100자 | KAN-58 |
| 6 | 아래 A ~ F | 제안대로 | Claude가 정함 (2026-12-08 사용자 위임: "알아서 끝까지 진행") |

### 이번에 정할 것

위임에 따라 제안대로 정하고 진행한다.

| # | 무엇 | 제안 | 까닭 |
|---|---|---|---|
| A | 관리자 화면의 목록 · 고칠 때 읽기 | 새 API를 만들지 않고 `GET /api/v1/notices`, `GET /api/v1/notices/{noticeId}`를 쓴다 | 명세의 목록 항목(분류, 제목, 올린 날짜)이 사용자 목록과 같다. 지운 공지를 관리자가 다시 볼 일도 명세에 없다 |
| B | 고쳤을 때 알림 | 다시 보내지 않는다. 올린 시각도 바뀌지 않는다 | 명세는 "올리면" 알린다고 했다. 오타를 고칠 때마다 모두에게 알림이 가면 안 된다 |
| C | 올린 관리자에게 알림 | 보내지 않는다 | 알림의 공통 규칙: 자기 자신이 한 일로는 만들지 않는다 |
| D | 본문 길이 | 1 ~ 5,000자 | 칼럼은 `TEXT`다. 글 본문과 같은 크기로 넉넉하게 |
| E | 지운 공지의 알림 | 그대로 둔다. 제목이 비고, 누르면 안내 화면이다 | KAN-58에서 이미 그렇게 읽는다 |
| F | 받는 사람 | 탈퇴하지 않은 모든 계정(온보딩 중인 계정 포함) | 알림은 계정에 쌓이고, 온보딩을 마치면 본다 |

### 만들 것

| 파일 | 내용 |
|---|---|
| `notice/controller/NoticeAdminController.java`, `notice/service/NoticeAdminService.java`, `notice/dto/NoticeSaveRequest.java` | API 3개 |
| `notice/domain/Notice.java` | `update` |
| `user/repository/UserRepository.java` | 탈퇴하지 않은 계정의 id |
| `docs/api/11-admin.md`, `docs/api/10-settings.md`, `docs/api/09-notification.md` | API, 서로 가리키는 글 |
| `frontend/src/screens/admin/NoticeManage.tsx`, `api/admin/` | 공지 화면을 실제 서버에 |

테이블은 바꾸지 않는다.

### 테스트

| API | 정상 | 실패 |
|---|---|---|
| `POST /admin/notices` | 공지가 생기고 사용자 목록에 보임. 다른 사용자에게 공지 알림, 올린 관리자 · 공지 알림을 끈 사람 · 탈퇴한 사람에게는 없음 | 일반 계정 → `403`, 제목 없음 · 101자 · 없는 분류 → `400` |
| `PUT /admin/notices/{noticeId}` | 분류 · 제목 · 본문이 바뀌고 올린 시각은 그대로, 알림은 늘지 않음 | 없는 · 지운 공지 → `404 NOTICE_NOT_FOUND` |
| `DELETE /admin/notices/{noticeId}` | 목록에서 빠지고 상세가 `404` | 없는 · 이미 지운 공지 → `404 NOTICE_NOT_FOUND` |

## 결과

### 한눈에 보기

공지 한 건을 올릴 때 지나가는 길이다.

```mermaid
flowchart TD
    A["POST /admin/notices"] --> B{"관리자인가"}
    B -- 아니오 --> B1["403 FORBIDDEN"]
    B -- 예 --> C{"분류 · 제목(1 ~ 100자) · 본문(1 ~ 5000자)이 맞는가"}
    C -- 아니오 --> C1["400 INVALID_INPUT"]
    C -- 예 --> D["notice 한 줄"]
    D --> E["탈퇴하지 않은 모든 계정의 id"]
    E --> F["올린 관리자, 공지 알림을 끈 사람을 빼고<br/>NOTICE_PUBLISHED 알림"]
    F --> G["201 공지"]
    G --> H["커밋한 뒤 실시간 소식 · 브라우저 푸시"]
```

올리고 고치고 지우는 순서다.

```mermaid
sequenceDiagram
    participant A as 관리자
    participant S as 서버
    participant U as 사용자
    A->>S: POST /admin/notices
    S->>S: notice, 알림(모두에게)
    S-->>A: 201
    U->>S: GET /me/notifications
    S-->>U: NOTICE_PUBLISHED (제목)
    A->>S: PUT /admin/notices/12
    S->>S: 분류 · 제목 · 본문만 바꿈 (알림 없음)
    S-->>A: 200
    A->>S: DELETE /admin/notices/12
    S->>S: deleted_at
    S-->>A: 200
    U->>S: GET /notices/12
    S-->>U: 404 NOTICE_NOT_FOUND (안내 화면)
```

테이블은 바꾸지 않았다.

### 바꾼 것

| 무엇 | 내용 |
|---|---|
| API 3개 | `POST /admin/notices`, `PUT · DELETE /admin/notices/{noticeId}`. `notice` 패키지의 `NoticeAdminController` · `NoticeAdminService` · `NoticeSaveRequest` |
| 공지 | `Notice.update`, `Notice.CONTENT_MAX_LENGTH`(5000) |
| 받는 사람 | `UserRepository.findActiveIds`(탈퇴하지 않은 계정). 올린 관리자와 공지 알림을 끈 사람을 빼는 것은 `NotificationService.notifyAll`의 기존 규칙이다 |
| 문서 | `docs/api/11-admin.md`(API 3개, 영역 규칙 "공지", 정한 것), `docs/api/10-settings.md` · `09-notification.md`(관리자 API를 가리키는 글, "넘기는 것"에서 뺌), `docs/api/README.md`, `docs/db/notification.md`(본문 길이) |
| 프론트엔드 | `screens/admin/NoticeManage.tsx`(목록 · 쓰기 · 고치기 · 지우기). `api/admin`의 호출 · 훅 · 목 · 에러 글. 실제 모드의 `/admin`에 "공지" 메뉴를 열었다. 옛 초안의 `NoticeWrite`를 지웠다 |

### 확인한 것

- `backend/`에서 `./gradlew build` 통과(테스트 909개, 실패 0). 새 테스트 `NoticeAdminApiTests` 6개. 그 뒤에 더한 `NoticeAdminConcurrencyTests` 1개는 따로 돌려 통과했고, 잠금을 더한 뒤의 전체 빌드는 PR의 CI(백엔드 빌드 · 테스트)로 확인했다
- `frontend/`에서 `tsc --noEmit`, ESLint(바꾼 폴더) 통과. `npm test`는 726개 가운데 1개 실패: `unsaved-guard.test.ts`는 Windows의 경로 구분자 때문에 이 PC에서만 실패하는 기존 문제다. 화면 테스트 `admin-notice.test.ts`를 더했다
- 화면 연동: 내 전용 MySQL · Redis와 `app.jar`, 실제 모드 프론트엔드(`/admin?m=notice`)로 확인했다
  - 공지 둘을 올리면 목록에 최신순으로 분류 · 제목 · 올린 날짜가 보임
  - "수정"을 누르면 지금 내용이 채워지고, 바꾸지 않으면 "저장"이 꺼져 있음. 바꾼 뒤 "취소"는 한 번 더 묻고, "계속 쓰기"는 창을 그대로 둠
  - 저장하면 목록의 제목이 바뀌고, 삭제 확인을 거쳐 지우면 목록에서 빠짐
  - 다른 사용자의 알림 화면에 "새 공지가 올라왔어요"가 둘 보이고, 지운 공지의 알림은 "내려간 공지예요"로 보임. 공지 알림을 끈 계정과 올린 관리자에게는 알림이 없음. 고쳤을 때 알림이 늘지 않음
- 로컬 코드 리뷰: P0 0건, P1 0건. 화면을 눌러 보다가 하나를 고쳤다: "계속 쓰기" 버튼을 React가 "저장" 버튼으로 재사용해, 누르면 그대로 저장됐다. 두 버튼 줄에 `key`를 주었다
- Codex 리뷰 P1 1건 고침: 공지를 쓰다가 ×, 배경, ESC로 창을 닫으면 저장 전 확인 없이 내용이 사라졌다. 창의 모든 닫기를 같은 확인으로 모으고, 묻는 중의 × · 배경 · ESC는 내용을 둔 채 물음만 닫는다(화면 테스트에 더함)
- Codex 리뷰 P1 1건 더 고침: 같은 공지에 고치기와 지우기가 동시에 오면, 고치기가 처음 읽은 `deleted_at = null`을 다시 써서 지운 공지가 되살아났다. 고치기와 지우기가 줄을 잠그고 읽는다(`NoticeRepository.findForUpdate`). 잠금 없이는 실패하고 잠그면 통과하는 `NoticeAdminConcurrencyTests`를 더했다
- Codex 리뷰 P1 1건 더 고침: 공지를 쓰다가 브라우저 뒤로 가기나 링크로 다른 화면에 가면 확인 없이 내용이 사라졌다. `useBlocker`로 이동을 멈추고 같은 물음을 띄우며, 버리기로 하면 그때 이동한다(화면 테스트에 링크 이동을 더함. 실제 브라우저의 뒤로 가기는 따로 눌러 보지 않았다)

### 계획과 달라진 점

- "이번에 정할 것" A ~ F는 사용자 위임(2026-12-08)에 따라 Claude가 제안대로 정했다.
- 올리기 · 고치기의 응답으로 공지 상세와 같은 모양(`id`, `category`, `title`, `content`, `createdAt`)을 준다. 계획에는 응답 모양을 적지 않았다.
- 프론트엔드의 제목 길이 규칙(`RULES.noticeTitle`)이 60자로 남아 있어 서버와 같은 100자로 맞췄다.

### 남은 일

- 사용자가 아주 많아지면 공지 한 번에 알림 줄을 사용자 수만큼 한 트랜잭션에서 만든다. 지금 규모(기수 단위)에서는 문제가 없다. 브라우저 푸시는 보내는 줄이 가득 차면 일부가 빠질 수 있다(알림 자체는 남는다).
- 목록은 한 쪽에 10개씩 "이전 · 다음"으로 넘긴다. 검색은 없다(명세에 없다).

### 검토 순서

1. `docs/api/11-admin.md`의 "공지" 규칙과 API 3개
2. `notice/service/NoticeAdminService.java`, `notice/dto/NoticeSaveRequest.java`
3. `NoticeAdminApiTests.java`
4. `frontend/src/screens/admin/NoticeManage.tsx`, `api/admin/`의 공지 부분
