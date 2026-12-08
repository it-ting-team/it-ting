# KAN-93 사용자 행동 기록 ②: 프론트엔드에서 화면 진입, 버튼 · 카드 노출과 클릭 보내기

- Jira: [KAN-93](https://it-ting.atlassian.net/browse/KAN-93)
- 브랜치: `feature/fe/KAN-93-activity-tracking`

## 계획

### 목표

화면이 화면 진입, 주요 버튼 · 카드의 노출과 클릭을 `POST /api/v1/activity-events`(KAN-90)로 보낸다. 모든 API 요청에 방문 식별자를 실어 서버가 남기는 로그인 · 가입 인증 단계와 한 흐름으로 잇는다. 개인정보처리방침에 이용 기록을 더한다.

범위 밖:
- 집계와 보는 화면(KAN-94)
- 모든 버튼에 이름 붙이기. 지표 문서의 "먼저 볼 다섯 가지" 4번에 적힌 것부터 한다

### 정한 것

| # | 질문 | 정한 답 | 정한 사람 |
|---|---|---|---|
| 1 | 개인정보처리방침 | Claude가 수집 항목 · 목적 · 보관 기간을 더해 병합하고, 사용자는 아침에 확인한다 | 사용자 (2026-12-09) |
| 2 | 보관 기간 | 1년 | 사용자 (2026-12-09) |
| 3 | 받는 API와 방문 식별자 | `docs/api/12-activity.md` | KAN-90 |
| 4 | 목 모드 | 보내지 않는다 | 사용자 (2026-12-09 대화) |

### 이번에 정할 것

| # | 무엇 | 정한 답 | 까닭 | 정한 사람 |
|---|---|---|---|---|
| A | 화면 진입을 어떻게 잡나 | 주소가 바뀔 때 한 곳(`ActivityTracker`)에서 경로 틀로 바꿔 남긴다. 화면마다 코드를 넣지 않는다 | 새 화면이 생겨도 빠지지 않는다 | Claude가 정함(2026-12-09 위임) |
| B | 주소의 id | 경로 틀만 보낸다(`/meetups/12` → `/meetups/[id]`). 틀로 바꾸지 못한 글자가 남으면 보내지 않는다 | 비밀번호 재설정 토큰, 남의 땅굴 번호가 기록에 남지 않는다 | Claude가 정함(2026-12-09 위임) |
| C | 버튼 · 카드에 이름 붙이기 | 요소에 `data-track="화면.무엇"`을 적는다. 클릭과 노출은 한 곳에서 잡는다 | 버튼마다 핸들러를 고치지 않아도 된다 | Claude가 정함(2026-12-09 위임) |
| D | 이름을 붙일 곳 | 첫 화면의 가입 · 둘러보기, 머리말의 둘러보기 · 로그인 · 시작하기, 추천 받기 버튼과 추천 카드, 모임 목록의 참여 신청과 상세의 참여 신청하기 | 지표 문서 4번의 목록 | Claude가 정함(2026-12-09 위임) |
| E | 언제 보내나 | 5초 모았다가, 또는 20개가 되면, 또는 탭을 가리거나 떠날 때 | 요청 수를 줄인다. 떠날 때는 `keepalive`로 보낸다 | Claude가 정함(2026-12-09 위임) |
| F | 관리자 화면 | `/admin` 아래는 화면 진입을 남기지 않는다 | 운영자의 이용은 지표가 아니다. 집계에서도 관리자 계정은 뺀다 | Claude가 정함(2026-12-09 위임) |
| G | 방침의 시행일 | 그대로(2026년 12월 9일) | 서비스를 연 날과 같은 날에 고친다 | Claude가 정함(2026-12-09 위임) |

### 만들 것

| 파일 | 내용 |
|---|---|
| `frontend/src/lib/activity.ts` | 방문 식별자, 경로 틀, 모아 보내기 |
| `frontend/src/components/ActivityTracker.tsx` | 화면 진입, 클릭, 노출 잡기 |
| `frontend/src/api/client.ts` | 요청 헤더 `X-Itting-Visit` |
| 화면 5개 | `data-track` |
| `frontend/src/data/legal.ts` | 개인정보처리방침 |

### 테스트

- 경로 틀: id가 이름으로 바뀌고, 바꾸지 못한 글자가 있으면 보내지 않는다
- 방문 식별자: UUID, 같은 탭에서 같은 값, API 요청 헤더에 실림
- 모아 보내기: 시간 · 개수 · 떠날 때, 같은 화면의 노출은 한 번, 꺼져 있으면 보내지 않음
- 실제 모드로 띄워 요청이 나가는지 본다

## 결과

### 한눈에 보기

```mermaid
flowchart TD
    N["주소가 바뀜"] --> P{"경로 틀로 바꿀 수 있나<br/>관리자 화면이 아닌가"}
    P -- "예" --> Q["모으는 곳"]
    P -- "아니오" --> D["버림"]
    C["data-track이 붙은 것을 누름"] --> Q
    I["data-track이 붙은 것이 절반 넘게 보임<br/>한 화면에서 한 번"] --> Q
    Q --> S{"5초 지남, 20개, 탭을 떠남"}
    S --> M{"실제 서버 빌드인가"}
    M -- "예" --> A["POST /api/v1/activity-events<br/>방문 식별자와 함께"]
    M -- "아니오(목)" --> D
    A -->|"실패"| D
```

### 바꾼 것

| 파일 | 내용 |
|---|---|
| `frontend/src/lib/activity.ts` | 새 파일. `visitId`, `routePattern`, `createTracker`, `activity` |
| `frontend/src/components/ActivityTracker.tsx` | 새 파일. `Providers`에 넣었다 |
| `frontend/src/app/providers.tsx` | `ActivityTracker` |
| `frontend/src/api/client.ts` | 모든 요청에 `X-Itting-Visit` |
| `frontend/src/screens/start/Landing.tsx`, `StartHeader.tsx` | `landing.signup`, `landing.look`, `start-header.look` · `login` · `signup` |
| `frontend/src/screens/burrow/ExploreModals.tsx` | `recommend.draw`, `recommend.card` |
| `frontend/src/screens/meetups/MeetupList.tsx`, `MeetupDetail.tsx` | `meetup-list.apply`, `meetup.apply` |
| `frontend/src/data/legal.ts` | 개인정보처리방침: 목적, 모으는 항목(이용 기록), 보관 기간(1년), 탈퇴 뒤 남는 기록, 방문 번호 |
| `frontend/src/tests/activity.test.ts` | 테스트 11개 |
| `docs/api/12-activity.md`, `docs/db/activity.md` | 경로 틀의 이름은 소문자, 이름 목록 |

### 개인정보처리방침에서 바뀐 문장

| 절 | 바뀐 것 |
|---|---|
| 1. 목적 | "서비스 개선"에 "어떤 기능을 얼마나 쓰는지"를 더했다 |
| 2. 모으는 개인정보 | "어떤 화면을 봤는지는 기록하지 않습니다"를 지웠다. "이용 기록" 줄을 더했다: 연 화면, 정해 둔 버튼 · 카드의 노출과 클릭, 로그인과 가입 인증 단계의 성공 · 실패, 방명록을 쓴 시각, 좋아요와 단골을 누른 시각, 모임 신청의 상태가 바뀐 시각(뒤의 셋은 KAN-91). 입력한 글, 이메일 주소, IP 주소는 남기지 않고, 화면을 연 기록에는 주소의 번호를 남기지 않으며, 방명록 · 좋아요 · 단골 기록에는 누구의 땅굴 · 어느 글인지의 번호만 남긴다고 적었다 |
| 3. 보관 기간 | "이용 기록: 1년. 주 단위로 합친 숫자는 계속 보관" |
| 4. 탈퇴하면 | 계정 번호와 함께 남는 기록에 "이용 기록(1년까지)" |
| 7. 쿠키와 브라우저 저장소 | "방문 번호": 탭마다 임의로 만든 값, 탭을 닫을 때까지 |

### 확인한 것

- `npm run typecheck` 통과, `npm run lint` 오류 0건(경고는 전부터 있던 것), `npx vitest run` 764개 통과
- 테스트 서버에 배포한 뒤 화면을 눌러 `activity_event`에 줄이 남는지 본 결과는 PR 댓글이 아니라 이 문서의 아래 "배포 뒤 확인"에 적는다

### 계획과 달라진 점

- 들판의 "추천 친구" 버튼(3D 장면 위의 버튼)에는 이름을 붙이지 않았다. 팝업 안의 "추천 받기"와 추천 카드로 센다.
- 경로 틀의 이름은 소문자로 바꾼다(`postId` → `[postid]`). 서버가 받는 글자에 대문자가 없다.

- Google 로그인은 브라우저 이동이라 헤더를 실을 수 없다. 시작 주소에 `?visit=<방문 식별자>`를 붙인다(KAN-90의 Codex 지적에서 나온 것).

### 리뷰에서 고친 것

- Codex P2: `/meetups/12`에서 `/meetups/13`으로 가면 경로 틀이 같아 두 번째 진입과 노출이 빠졌다. 같은 화면인지는 실제 주소로 가르고(메모리에서만 견준다), 보내는 것은 경로 틀뿐이다.
- Codex P2: 조금만 보여도 노출로 셌다. `IntersectionObserver`의 첫 알림은 비율과 상관없이 오므로 `intersectionRatio >= 0.5`를 직접 본다.
- Codex P2: 화면에서 사라진 버튼을 계속 지켜봤다. 새 요소를 찾을 때 DOM에서 빠진 것은 `unobserve`한다.
- CI의 비밀값 검사가 테스트의 가짜 재설정 토큰(`AbC123_secret`)을 API 키로 잡아, `.gitleaksignore`에 그 줄을 더했다.

### 남은 일

- 사용자 확인: 개인정보처리방침의 바뀐 문장(위 표)
- 이름을 더 붙일 곳은 지표를 보면서 정한다(`data-track`만 적으면 된다)

### 검토 순서

1. `frontend/src/data/legal.ts`
2. `frontend/src/lib/activity.ts`, `frontend/src/tests/activity.test.ts`
3. `frontend/src/components/ActivityTracker.tsx`
4. `data-track`을 붙인 화면
