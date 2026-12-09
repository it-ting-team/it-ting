# KAN-94 주간 지표 집계와 관리자 화면의 지표 메뉴

- Jira: [KAN-94](https://it-ting.atlassian.net/browse/KAN-94)
- 브랜치: `feature/common/KAN-94-weekly-metrics`

## 계획

### 목표

`docs/infra/monitoring-metrics.md`의 지표를 한 주씩 세어 저장하고, 관리자 화면에서 표로 본다. 원본(행동 기록 1년, 알림 30일)이 지워진 뒤에도 지난 주의 숫자가 남게 한다.

범위 밖:
- 서버 지표(CPU, 메모리, 응답 시간, 예약 작업). GCP 모니터링에서 본다(KAN-89 · 92)
- 그래프
- 지표 문서의 지표 전부. 이번에 세지 않는 것은 "남은 일"에 적는다

### 정한 것

| # | 질문 | 정한 답 | 정한 사람 |
|---|---|---|---|
| 1 | 어디서 보나 | 관리자 화면에 "지표" 메뉴를 더해 주간 숫자를 표로. 그래프 없음. `docs/spec/11-admin.md`에 절을 더한다 | 사용자 (2026-12-09) |
| 2 | 서버 지표 | 관리자 화면에 두지 않는다. GCP 모니터링 | 사용자 (2026-12-09), 명세 현황 5 |
| 3 | 집계 결과의 보관 | 기간 없이 | 사용자 (2026-12-09) |

### 이번에 정할 것

| # | 무엇 | 정한 답 | 까닭 | 정한 사람 |
|---|---|---|---|---|
| A | 저장 | 테이블 `weekly_metric` 하나. 한 주의 지표 하나가 한 줄(`metric`, `dimension`, 분자 · 분모 · 소수) | 지표를 더할 때 테이블을 바꾸지 않는다 | Claude가 정함(2026-12-09 위임) |
| B | 언제 세나 | 매일 05:10에 이번 주를 포함한 최근 6주를 다시 센다 | 7일 재방문, 4주차 잔존처럼 그 주가 끝난 뒤에 정해지는 숫자가 있다. 6주보다 오래된 주는 건드리지 않아 원본이 지워져도 남는다 | Claude가 정함(2026-12-09 위임) |
| C | 끝나지 않은 숫자 | `complete = false`로 주고 화면은 "집계 중"으로 보인다 | 지표 문서 "관찰 기간이 끝난 집단만 비교" | Claude가 정함(2026-12-09 위임) |
| D | 바로 집계 | `POST /api/v1/admin/weekly-metrics/refresh`와 "지금 다시 집계" 버튼 | 처음 열었을 때와 방금 일어난 일을 보고 싶을 때 05:10까지 기다리지 않게 | Claude가 정함(2026-12-09 위임) |
| E | 표의 구성 | 서버는 이름과 숫자만 주고, 줄의 순서와 말은 화면이 정한다 | 말을 고칠 때 서버를 배포하지 않는다 | Claude가 정함(2026-12-09 위임) |
| F | 표본 부족 | 분모가 30 미만인 비율에 "표본 부족" | 지표 문서 "숫자를 읽는 규칙" 2 | 지표 문서 |
| G | 코드의 자리 | `dashboard` 패키지(현황과 같은 곳). DB 문서는 `docs/db/metrics.md` | 읽기만 하는 관리자용 숫자다 | Claude가 정함(2026-12-09 위임) |
| H | 세는 지표 | 다섯 가지(활성 · 재방문 · 단계 이탈 · 버튼 · 기능별 이용자)와 기능마다의 대표 지표 | 굵은 글씨의 대표 지표부터 | Claude가 정함(2026-12-09 위임) |

### 만들 것

| 파일 | 내용 |
|---|---|
| `V20261209_0340__create_weekly_metric.sql` | 테이블 |
| `dashboard/repository/WeeklyMetricQueryRepository` | 한 주의 지표를 세는 SQL |
| `dashboard/repository/WeeklyMetricRepository` | 저장과 읽기 |
| `dashboard/service/WeeklyMetricService`, `WeeklyMetricJob` | 다시 세기, 매일 05:10 |
| `dashboard/controller/WeeklyMetricAdminController`, `dto/WeeklyMetricsResponse` | API 2개 |
| `frontend/src/screens/admin/Metrics.tsx`, `metricsCatalog.ts` | 지표 메뉴와 표 구성 |
| `frontend/src/api/admin/` | 타입, 실제 · 목 호출 |
| `docs/spec/11-admin.md`, `docs/api/11-admin.md`, `docs/db/metrics.md` | 문서 |

### 테스트

- 오래전의 한 주에 자료를 넣고 숫자를 견준다: 활성 · 재방문 · 잔존(관리자 제외), 활성 구성, 로그인 · 가입 단계와 버튼, 모임 신청 처리 시간과 방명록 답방, 집계 중 표시
- API: 다시 집계하면 저장되고 두 번 해도 한 줄, 주의 수 검증(400), 관리자가 아니면 403, 로그인하지 않으면 401
- 화면: 칸을 읽는 규칙(건수, 표본 부족, 집계 중)

## 결과

### 한눈에 보기

```mermaid
flowchart TD
    J["WeeklyMetricJob<br/>매일 05:10"] --> S["WeeklyMetricService.refresh<br/>최근 6주"]
    B["관리자: 지금 다시 집계<br/>POST /admin/weekly-metrics/refresh"] --> S
    S --> Q["WeeklyMetricQueryRepository<br/>한 주의 지표를 센다"]
    Q -->|"읽기"| D[("user_visit · activity_event<br/>meetup_application_history<br/>chat · meetup · post · user")]
    S -->|"그 주의 줄을 통째로 바꿈"| W[("weekly_metric")]
    A["관리자: 지표 메뉴<br/>GET /admin/weekly-metrics?weeks=8"] --> W
    A --> T{"칸마다"}
    T -->|"complete = false"| P["집계 중"]
    T -->|"분모 30 미만"| M["표본 부족"]
    T -->|"줄이 없음"| N["–"]
```

```mermaid
sequenceDiagram
    participant J as 05:10 작업
    participant S as WeeklyMetricService
    participant Q as 세는 SQL
    participant W as weekly_metric
    loop 이번 주부터 6주
        J->>S: refresh
        S->>Q: calculate(주, 지금)
        Q-->>S: 지표 목록(complete 포함)
        S->>W: 그 주 삭제 뒤 삽입(한 트랜잭션)
    end
```

```mermaid
erDiagram
    weekly_metric {
        DATE week_start PK "그 주의 월요일"
        VARCHAR metric PK
        VARCHAR dimension PK "버튼 이름. 없으면 빈 글"
        BIGINT numerator
        BIGINT denominator
        DECIMAL value
        BOOLEAN complete
        DATETIME computed_at
    }
```

새로 만든 테이블은 `weekly_metric` 하나다. 다른 테이블은 읽기만 하고, 외래키가 없다.

### 바꾼 것

| 파일 | 내용 |
|---|---|
| `backend/src/main/resources/db/migration/V20261209_0340__create_weekly_metric.sql` | 새 테이블 |
| `backend/.../dashboard/repository/WeeklyMetricQueryRepository.java` | 지표 세기 |
| `backend/.../dashboard/repository/WeeklyMetricRepository.java`, `domain/WeeklyMetricValue.java` | 저장과 읽기 |
| `backend/.../dashboard/service/WeeklyMetricService.java`, `WeeklyMetricJob.java` | 다시 세기, 예약 작업 |
| `backend/.../dashboard/controller/WeeklyMetricAdminController.java`, `dto/WeeklyMetricsResponse.java` | API 2개 |
| `backend/src/test/.../dashboard/WeeklyMetricApiTests.java` | 테스트 8개 |
| `frontend/src/screens/admin/Metrics.tsx`, `metricsCatalog.ts`, `Admin.tsx`, `Admin.module.css` | 지표 메뉴 |
| `frontend/src/api/admin/types.ts`, `real.ts`, `mock.ts`, `queries.ts` | 호출 |
| `frontend/src/tests/admin-metrics.test.ts`, `api-v1-endpoints.test.ts` | 칸 읽기 테스트, API 136개 |
| `deploy/prod/monitor.py` | 매일 도는 작업 목록에 `ActivityEventCleanupJob.run`, `WeeklyMetricJob.run` |
| `docs/spec/11-admin.md` | "관리자 – 지표" 절 |
| `docs/api/11-admin.md` | API 2개와 "지표" 규칙 |
| `docs/db/metrics.md`, `docs/db/README.md`, `docs/infra/monitoring-metrics.md` | 테이블과 지표의 세는 법 |

### 확인한 것

- `backend/`에서 `./gradlew build` 통과: 테스트 976개, 실패 0
- `frontend/`에서 `npm run typecheck`, `npx vitest run` 774개 통과
- 로컬 서버(`local` 프로필)에 API를 불러 봄: 다시 집계 200, 조회 200, 주의 수 30은 400 `INVALID_INPUT`, 일반 계정은 403 `FORBIDDEN`, 로그인하지 않으면 401 `UNAUTHENTICATED`. 응답은 PR 본문에 있다
- 실제 모드 프론트엔드로 화면을 눌러 봄(2026-12-09, 로컬):

  | 본 것 | 결과 |
  |---|---|
  | 관리자 메뉴 | "현황" 다음에 "지표"가 보인다 |
  | 지표 화면 | 묶음 6개(활성 사용자와 가입 ~ 버튼과 카드), 머리줄은 이번 주(12/7 주)부터 8주 |
  | 숫자 | 일반 계정 하나가 접속하고 모임 화면 · 신청 버튼 기록을 보낸 뒤: 주간 활성 1명, 모임 화면을 연 계정 1명, "모임 상세: 신청" 100%(1 / 1 흐름 · 클릭 1번 · 표본 부족). 관리자 계정은 세지 않았다 |
  | 집계 중 · 줄표 | 이번 주의 칸은 "집계 중", 6주보다 오래된 주는 줄표 |
  | 볼 기간 | "최근 4주"를 고르면 주가 4칸이 된다 |
  | 지금 다시 집계 | 누르면 "마지막 집계" 시각이 바뀐다. 오류 알림 없음 |

- 로컬에서 워크트리의 `node_modules`를 연결 폴더로 두면 Turbopack이 읽지 못해, 프론트엔드는 원래 저장소 폴더에서 띄웠다

- 배포 뒤 확인(2026-12-09, 테스트 서버 PR #104 · 운영 서버 PR #105):

  | 본 것 | 테스트 서버 | 운영 서버 |
  |---|---|---|
  | 배포 | 성공 | 성공 |
  | 마이그레이션 4개(`activity_event`, `meetup_application_history`, `subject_id`, `weekly_metric`) | 적용 | 적용 |
  | `POST /api/v1/activity-events` | 200, 줄이 저장됨 | 부르지 않음(운영 기록을 더럽히지 않으려고) |
  | `GET /api/v1/admin/weekly-metrics`(로그인 없이) | 401 | 401 |
  | 첫 화면 · 헬스체크 · `/privacy` | 200 | 200 |

  운영 서버의 지표 화면은 관리자 계정이 있어야 볼 수 있어 눌러 보지 못했다. `weekly_metric`은 첫 집계(05:10) 전이라 비어 있다.

### 계획과 달라진 점

- 명세(`docs/spec/11-admin.md`)에 "관리자 – 지표" 절을 새로 썼다. 화면과 숫자를 읽는 표시를 Claude가 정했다(사용자가 방향을 정함: 표, 그래프 없음).
- "확정 뒤 취소"는 같은 신청을 따라가지 않고 그 주에 일어난 수끼리 견준다. 주 단위로 다시 셀 수 있는 가장 단순한 모양이다.
- "연결 없는 계정"은 지금 탈퇴하지 않은 계정을 기준으로 센다.

### 리뷰에서 고친 것

- Codex P1: 좋아요 수와 "기능이 살아 있는지"의 비율(첫 대화, 대화 요청, 성사 모임, 신청 처리, 확정 뒤 취소, 반응 받은 글, 방명록 답방), 방문 흐름으로 세는 지표에 관리자의 활동이 섞였다. 행동 기록은 계정이 관리자인 줄을 빼고, 나머지는 관리자가 낀 것을 뺀다. 관리자가 같은 일을 해도 숫자가 바뀌지 않는 테스트를 더했다.

### 남은 일

- 아직 세지 않는 지표: 추천 전환율, 메시지 응답 시간, 대화 유지(1 · 3 · 7일), 대화 깊이, 방 나가기, 모임 대화방 참여율, 충원율, 첫 신청까지 걸린 시간, 재참여율, 첫 댓글까지 걸린 시간, 작성자 집중도, 알림 읽음률, 푸시 구독률, 알림 끔 비율, 기능 간 이동, 인증 종류별 통과율의 기수별 나눔. `WeeklyMetricQueryRepository`에 SQL을 더하고 `metricsCatalog.ts`에 줄을 더하면 된다
- 버튼을 누른 뒤의 행동(클릭한 흐름 가운데 목표 화면에 들어온 비율)
- 사용자 확인: 명세의 새 절과 표의 말
- 호출 결과 스크린샷은 사용자 Chrome이 있어야 올릴 수 있어 응답 텍스트만 PR에 넣었다

### 검토 순서

1. `docs/spec/11-admin.md`의 "관리자 – 지표", `docs/db/metrics.md`의 지표 표
2. `WeeklyMetricQueryRepository.java`
3. `WeeklyMetricService.java`, `WeeklyMetricAdminController.java`
4. `WeeklyMetricApiTests.java`
5. `frontend/src/screens/admin/metricsCatalog.ts`, `Metrics.tsx`
