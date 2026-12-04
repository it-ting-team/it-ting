# KAN-87 [INFRA] 실제 메일 발송 (SMTP): 운영 메일 설정과 발송 서비스 연결

- Jira: [KAN-87](https://it-ting.atlassian.net/browse/KAN-87)
- 브랜치: `chore/infra/KAN-87-prod-mail`

## 계획

### 목표

운영 서버가 인증 코드 메일과 비밀번호 재설정 메일을 실제로 보내게 한다. 지금 코드는 SMTP 서버의 주소 · 포트 · 계정을 환경 변수로 받기만 하고(KAN-39), 암호화 · 인증 · 제한 시간 설정이 없어 실제 메일 서비스에는 붙지 못한다.

이 PR이 끝나면 저장소 쪽 준비가 끝난다. 실제로 메일이 나가는 것은 사용자가 메일 계정을 만들고 서버 `.env`에 값을 넣은 뒤다(KAN-84). 첫 운영 배포(KAN-86)는 그 뒤에 한다.

범위 밖:
- 메일 계정 만들기와 서버 `.env`의 값. 사용자가 한다. 순서는 이 작업이 문서에 적는다
- 요청 제한. 지금은 같은 이메일로 60초에 한 번만 막는다. 여러 이메일로 계속 보내게 하는 것은 막지 못해 하루 한도를 남이 써 버릴 수 있다. 알려진 결함 작업(배포 준비 목록 6번)에서 한다
- 메일 본문을 HTML로 꾸미기, 반송 · 수신 거부 처리
- 테스트 서버와 로컬. 지금처럼 Mailpit이 받고 실제로 보내지 않는다

### 정한 것

| # | 질문 | 정한 답 | 정한 사람 |
|---|---|---|---|
| 1 | 보내는 메일 | 이메일 인증 코드(가입), 비밀번호 재설정 링크 두 가지. 본문은 텍스트 | `docs/api/02-auth.md`, KAN-39 H |
| 2 | 보내는 방법 | Spring Mail(SMTP). 주소 · 포트 · 계정은 환경 변수 `SPRING_MAIL_*`, 보내는 주소는 `ITTING_MAIL_FROM` | KAN-39 정한 것 4, KAN-81 M |
| 3 | 보내지 못했을 때 | 인증 코드는 `503 VERIFICATION_SEND_FAILED`이고 바로 다시 부를 수 있다. 재설정 메일은 응답과 따로 보내 실패해도 응답은 같다 | `docs/api/02-auth.md` |
| 4 | 운영 주소 | `diguldigul.site` | KAN-81 정한 것 4 |
| 5 | 비밀값 | 메일 계정 값은 서버의 `.env`에 사용자가 넣는다. 저장소에는 이름만 적는다 | AGENTS.md |
| 6 | 테스트 서버 · 로컬의 메일 | Mailpit | KAN-39, KAN-63 |
| 7 | 메일 서비스 (A) | **Gmail SMTP**(`smtp.gmail.com`, 앱 비밀번호). 하루 500통. 아래 "메일 서비스 후보" 표 | 사용자 (2026-12-04) |
| 8 | 보내는 사람 (B) | 이름 `디굴디굴`을 붙인다. 주소는 Gmail SMTP라 그 Gmail 계정의 주소가 된다(`no-reply@diguldigul.site`는 Gmail로는 보낼 수 없다. "계획과 달라진 점" 1) | 사용자 (2026-12-04) |
| 9 | 나머지 (C ~ I) | 아래 표의 제안대로. 끝나면 커밋하고 PR을 올려 Codex 지적이 없으면 병합한다 | 사용자 (2026-12-04) |

### 이번에 정할 것 (확인 부탁)

아래 표를 사용자가 승인했다(2026-12-04). A는 제안(Resend)과 달리 Gmail SMTP를 골랐다.

| # | 무엇 | 제안 | 까닭 |
|---|---|---|---|
| A | 메일 서비스 | Resend 무료 요금제로 시작한다. 아래 "메일 서비스 후보" 표 참고 → **사용자가 Gmail SMTP를 골랐다** | 코드는 SMTP만 쓰므로 나중에 서비스를 바꿔도 서버 `.env`의 값과 DNS 기록만 바꾸면 된다 |
| B | 보내는 주소와 이름 | 주소 `no-reply@diguldigul.site`, 이름 `디굴디굴`. 이름은 설정 `itting.mail.from-name`(기본값 `디굴디굴`)으로 둔다 | 지금은 주소만 보여 스팸처럼 보인다 |
| C | 연결 방식 | 포트 `587`, STARTTLS 필수, 계정 인증 필수. 운영 Compose에서 `SPRING_MAIL_USERNAME` · `SPRING_MAIL_PASSWORD`도 필수 값으로 바꾸고, `SPRING_MAIL_PORT`는 비우면 `587`을 쓴다 | 후보 서비스 모두 587 + STARTTLS를 받는다. GCP는 밖으로 나가는 25번 포트를 막고 587은 막지 않는다. 암호화가 안 되면 보내지 않고 실패하게 해야 계정 값이 평문으로 나가지 않는다 |
| D | 제한 시간 | 연결 5초, 응답 10초, 쓰기 10초. 모든 프로필에 건다 | Java Mail의 기본값은 끝없이 기다린다. 메일 서비스가 답하지 않으면 가입 요청이 풀리지 않고 요청 스레드를 잡고 있다. 넘기면 지금과 같은 `503 VERIFICATION_SEND_FAILED`다 |
| E | 운영 서버의 메일 헬스체크 | 운영 프로필에서 끈다(`management.health.mail.enabled: false`). 테스트 서버와 로컬은 그대로 둔다 | 지금은 `/actuator/health`가 부를 때마다 메일 서버에 접속해 로그인한다. 컨테이너 헬스체크가 10초마다 부르므로 하루 8,640번이다. 메일 서비스가 잠깐 멈추면 백엔드가 DOWN으로 보여 배포가 실패한다. 대신 값이 틀린 것은 첫 배포 뒤 인증 메일을 한 번 보내 확인한다(KAN-86의 확인 목록) |
| F | 실패 로그 | 지금 남기는 예외 종류에 SMTP 응답 코드(숫자 세 자리)를 더한다. 받는 사람 주소, 본문, 서버가 준 문장은 남기지 않는다 | 실제 서비스에서는 "계정 값이 틀림(535)", "하루 한도 넘음(550)"을 가려야 고칠 수 있다. 서버가 준 문장에는 받는 사람 주소가 들어갈 수 있어 숫자만 남긴다 |
| G | 발신 도메인 인증 | SPF · DKIM 기록은 메일 서비스가 알려 주는 값을 가비아 DNS에 넣는다. DMARC는 `p=none`으로 시작한다. 순서를 `docs/infra/prod-server.md`에 적고 사용자가 넣는다 | 인증이 없으면 Gmail · 네이버가 스팸으로 보내거나 받지 않는다 |
| H | 하루 한도를 넘었을 때 | 따로 처리하지 않는다. 메일 서비스가 거절하면 지금과 같은 `503 VERIFICATION_SEND_FAILED`이고 F의 로그로 안다. Google 가입은 메일을 쓰지 않아 그대로 된다 | 명세의 "보내지 못함"과 같은 경우다 |
| I | 사용자가 할 일의 등록 | 계정 만들기 · 값 넣기를 KAN-84의 설명에 순서대로 고쳐 적는다(새 티켓은 만들지 않는다) | 메일 값은 이미 KAN-84에 들어 있다 |

#### 메일 서비스 후보 (A)

조사한 날: 2026-12-04. 요금은 바뀔 수 있으니 가입할 때 각 서비스의 요금 페이지에서 다시 확인한다.

| 서비스 | 무료 한도 | 넘으면 | 시작까지 | 걸리는 점 |
|---|---|---|---|---|
| **Gmail SMTP** (고름) | 하루 500통 | 넘으면 그 계정의 발송이 최대 24시간 막힌다 | 앱 비밀번호만 만들면 바로 | 보내는 주소가 그 Gmail 주소가 된다. `no-reply@diguldigul.site`로 보낼 수 없다 |
| Resend | 한 달 3,000통, 하루 100통 | 유료 한 달 $20(5만 통, 하루 한도 없음) | 가입 → 도메인 인증 → 바로 | 하루 100통 |
| Brevo | 하루 300통 | 유료 한 달 $9 ~ 15부터 | 도메인 인증 뒤 지원팀에 발송 활성화를 요청해야 한다(1 ~ 2일이라는 글이 있다) | 무료 요금제는 메일 아래에 Brevo 로고가 붙는다는 안내가 있다 |
| Amazon SES | 없음(새 AWS 계정은 6개월 크레딧) | 1,000통에 $0.1 ~ 0.16 | AWS 가입 → 도메인 인증 → 운영 사용 신청(답까지 최대 96시간, 거절될 수 있다) | 하루 한도가 넉넉하고 가장 싸지만 신청 심사가 있다 |

- 가입은 이메일 인증 1통, 비밀번호 재설정은 요청마다 1통이다. Google로 가입하면 메일을 보내지 않는다.
- 서비스를 바꾸는 순서는 `docs/infra/prod-server.md`의 "메일 서비스를 바꿀 때"에 있다. 코드는 같다.

### 만들 것

| 파일 | 내용 |
|---|---|
| `backend/src/main/resources/application.yml` | 메일 제한 시간(D), `itting.mail.from-name`(B) |
| `backend/src/main/resources/application-prod.yml` | STARTTLS 필수 · 계정 인증(C), 메일 헬스체크 끔(E), 맨 위 주석의 메일 값 설명 |
| `backend/.../auth/service/VerificationMailService.java` | 보내는 사람 이름(B), 실패 로그에 SMTP 응답 코드(F) |
| `deploy/prod/compose.yaml` | `SPRING_MAIL_USERNAME` · `PASSWORD` 필수, `SPRING_MAIL_PORT` 기본 `587`(C) |
| `deploy/prod/.env.example` | 메일 값 설명을 정한 서비스에 맞게(비밀값은 적지 않는다) |
| `docs/infra/prod-server.md` | "메일 서비스" 절: 계정 만들기, 값 넣기, 보내 보기, 실패 로그 읽기, 서비스를 바꿀 때. `.env` 표의 메일 줄 |
| `docs/work/KAN-87.md` | 이 문서 |
| 테스트 | 아래 |

API의 주소 · 요청 · 응답 · 에러 코드는 바뀌지 않는다. `docs/api/`는 고치지 않는다.

### 테스트

| 무엇 | 확인 |
|---|---|
| 보내는 사람 이름 | Mailpit이 받은 인증 메일 · 재설정 메일의 보내는 사람이 이름 `디굴디굴`, 주소 설정값이다 |
| 제한 시간 | 연결은 받지만 답하지 않는 메일 서버에 보내면 정해진 시간 뒤 `503 VERIFICATION_SEND_FAILED`가 난다(끝없이 기다리지 않는다) |
| 운영 프로필 | 메일 보내는 객체에 STARTTLS 필수 · 인증 · 제한 시간이 걸려 있다. 메일 헬스체크가 없다. 메일 서버에 닿지 못해도 `/actuator/health`가 `UP`이다 |
| 실패 로그 | 받는 사람 주소가 로그에 없다 |
| 실제 SMTP 흉내(로컬, 손으로) | Mailpit을 STARTTLS와 계정 인증을 켜서 띄우고 운영 프로필로 인증 메일을 보낸다. 맞는 계정이면 도착하고, 틀린 계정이면 `503`과 로그의 `535`다 |
| 운영 Compose | `SPRING_MAIL_USERNAME`이 비면 배포가 "`.env`에 …가 필요합니다"로 멈춘다 |
| `./gradlew build` | 통과 |

실제 Gmail로 보내는 확인은 값이 들어온 뒤 KAN-86에서 한다.

## 결과

### 한눈에 보기

인증 코드를 요청하면 메일이 나가는 길이다. 마름모에서 응답이 갈린다. 색칠한 곳이 이번에 더한 것이다.

```mermaid
flowchart TD
    A["POST /api/v1/email-verifications"] --> B["인증 코드를 Redis에 저장"]
    B --> C["메일 서버에 연결<br/>운영: smtp.gmail.com:587"]
    C --> D{"5초 안에 연결되고<br/>10초 안에 답하나?"}
    D -- "아니오" --> F1["로그: 원인 SocketTimeoutException<br/>또는 ConnectException"]
    D -- "예" --> E{"운영: STARTTLS로<br/>암호화되나?"}
    E -- "아니오" --> F2["보내지 않는다<br/>로그: 응답 코드 없음"]
    E -- "예" --> G{"계정 로그인"}
    G -- "실패" --> F3["로그: 응답 코드 535"]
    G -- "성공" --> H{"메일 서버가 받나?"}
    H -- "거절(하루 한도 등)" --> F4["로그: 응답 코드 550"]
    H -- "받음" --> OK["201<br/>보내는 사람: 디굴디굴 &lt;주소&gt;"]
    F1 --> X["코드 지움<br/>503 VERIFICATION_SEND_FAILED"]
    F2 --> X
    F3 --> X
    F4 --> X

    classDef added fill:#fff3cd,stroke:#b8860b,color:#000
    class D,E,G,F1,F2,F3,F4 added
```

운영 서버의 헬스체크는 메일 서버를 보지 않는다.

```mermaid
flowchart LR
    HC["컨테이너 헬스체크<br/>10초마다"] --> H["/actuator/health"]
    H --> DB["MySQL"]
    H --> R["Redis"]
    H -. "운영에서는 보지 않는다" .-> M["메일 서버"]
    M2["메일 값이 맞는지"] --> S["배포 뒤 인증 메일을<br/>한 번 보내 확인"]
```

### 바꾼 것

| 파일 | 내용 |
|---|---|
| `backend/src/main/resources/application.yml` | 메일 서버를 기다리는 시간(연결 5초, 응답 10초, 쓰기 10초)을 모든 프로필에 건다. `itting.mail.from-name: 디굴디굴` |
| `backend/src/main/resources/application-prod.yml` | 포트 기본값 `587`, 계정 로그인, STARTTLS 필수. 메일 헬스체크 끔 |
| `backend/.../auth/service/VerificationMailService.java` | 보내는 사람에 이름을 붙인다. 실패 로그에 원인 예외의 종류와 SMTP 응답 코드를 더한다(주소와 문장은 남기지 않는다) |
| `deploy/prod/compose.yaml` | `SPRING_MAIL_USERNAME` · `SPRING_MAIL_PASSWORD`가 없으면 배포가 멈춘다. `SPRING_MAIL_PORT`는 비우면 `587` |
| `deploy/prod/.env.example` | Gmail SMTP 값의 설명. `SPRING_MAIL_HOST=smtp.gmail.com`, `SPRING_MAIL_PORT=587`은 채워 둔다(비밀값 아님) |
| `.github/workflows/ci.yml` | 운영 Compose 검사에 쓰는 검사용 메일 값(계정 둘을 더하고 포트는 기본값을 쓰게 뺐다) |
| `docs/infra/prod-server.md` | "메일 서비스" 절(계정 만들기와 값 넣기, 보내 보기, 실패 로그 읽기, 서비스를 바꿀 때), `.env` 표, 첫 배포 확인 |
| 테스트 | `EmailSendTimeoutTests`(새로), `VerificationMailServiceTests`(새로), `ItTingApplicationTests`(프로필별 메일 설정 4개), `EmailSendFailureTests`(로그), `EmailVerificationApiTests` · `PasswordResetApiTests`(보내는 사람), `support/Mailpit`(보내는 사람 읽기) |

### 확인한 것

자동 테스트:

| 테스트 | 확인 |
|---|---|
| `EmailSendTimeoutTests` | 연결만 받고 답하지 않는 서버에 보내면 8초 넘게 기다린 뒤(설정은 10초) `503 VERIFICATION_SEND_FAILED`. 로그에 `SocketTimeoutException`이 있고 받는 사람 주소는 없다 |
| `ItTingApplicationTests` `Local` | 제한 시간 셋이 걸려 있고 STARTTLS · 로그인 설정은 없다(Mailpit용). 메일 헬스체크가 있다 |
| `ItTingApplicationTests` `Prod` | 로그인, STARTTLS 필수, 제한 시간이 걸려 있다. 메일 헬스체크가 없다 |
| `VerificationMailServiceTests` | 로그인 실패는 `535`, 한 통이 거절되면 안쪽 예외의 `550`, 답하기 전에 실패하면 `없음`. 받는 사람 주소가 섞이지 않는다 |
| `EmailSendFailureTests` | 닿지 못하는 서버: 로그가 `MailSendException (원인 ConnectException, SMTP 응답 코드 없음)`이고 받는 사람 주소가 없다 |
| `EmailVerificationApiTests`, `PasswordResetApiTests` | 받은 메일의 보내는 사람이 이름 `디굴디굴`, 주소 `no-reply@itting.local` |

- `./gradlew build` 통과. 테스트 868개(기존 860 + 새 8), 실패 0
- `EmailSendTimeoutTests`가 설정을 실제로 지키는지: 응답을 기다리는 시간을 환경 변수로 10분으로 늘려 돌리면 30초 제한에 걸려 실패한다
- `bash scripts/ci/check-deploy-scripts.sh`: 18개 통과
- `docker compose -f deploy/prod/compose.yaml config`: 검사용 값으로 통과하고 포트가 `587`로 채워진다. `SPRING_MAIL_USERNAME`을 빼면 "`.env`에 SPRING_MAIL_USERNAME이 필요합니다"로 멈춘다

실제 SMTP 흉내(로컬에서 손으로). 임시 MySQL · Redis와, STARTTLS 필수 · 계정 로그인을 켠 Mailpit(자체 서명 인증서)을 띄우고 백엔드를 `prod` 프로필로 붙였다. 자체 서명 인증서를 믿게 하는 설정은 이 확인에서만 환경 변수로 넣었다. 끝난 뒤 컨테이너, 네트워크, 인증서, 임시 비밀번호를 모두 지웠다.

| 경우 | 결과 |
|---|---|
| 맞는 계정 | `201`(0.46초). Mailpit에 도착. 보내는 사람 `=?UTF-8?B?…?= <주소>`(풀면 `디굴디굴`), 본문 `text/plain; charset=UTF-8` |
| 메일 서버를 멈춤 | `/actuator/health`는 `200 UP` 그대로. 보내기는 `503`, 로그 `MailSendException (원인 ConnectException, SMTP 응답 코드 없음)` |
| 틀린 계정 비밀번호 | `503`, 로그 `MailAuthenticationException (원인 AuthenticationFailedException, SMTP 응답 코드 535)` |
| 암호화를 받지 않는 메일 서버 | `503`, 로그 `MailSendException (원인 MessagingException, SMTP 응답 코드 없음)`. 그 서버가 받은 메일 0통(평문으로 보내지 않는다) |
| 모든 경우 | 백엔드 로그에 받는 사람 주소가 0번 나온다 |

- `git merge-tree --write-tree HEAD origin/dev`: 충돌 없음
- 로컬 코드 리뷰: P0 0건, P1 0건

확인하지 못한 것(실제 계정이 있어야 한다):

- 실제 Gmail로 보내 받은 편지함에 오는지, 스팸으로 가지 않는지
- 하루 한도를 넘었을 때 Gmail이 주는 응답 코드가 로그에 `550`으로 남는지(문서의 표는 Gmail의 안내를 따른 것이다)

### 계획과 달라진 점

1. **메일 서비스가 Gmail SMTP다.** 제안은 Resend였고 사용자가 Gmail SMTP를 골랐다. Gmail은 보내는 주소를 로그인한 계정의 주소로 바꿔 보내므로 B의 `no-reply@diguldigul.site`는 쓸 수 없다. 이름 `디굴디굴`만 붙는다. 주소는 코드가 아니라 서버 `.env`의 `ITTING_MAIL_FROM`이라, 나중에 서비스를 바꾸면 코드 없이 바꿀 수 있다.
2. **G(발신 도메인의 DNS 기록)는 지금 넣지 않는다.** Gmail 주소로 보내면 Gmail이 서명하므로 우리 도메인의 SPF · DKIM · DMARC가 필요 없다. 순서는 문서의 "메일 서비스를 바꿀 때"에 적어 두었다.
3. **실패 로그에 원인 예외의 종류도 남긴다.** F는 응답 코드만이었다. 연결 실패, 시간 넘김, 암호화 실패는 메일 서버가 답하기 전이라 응답 코드가 없어 구별할 수 없었다. 종류의 이름만 남기고 문장은 남기지 않는다.
4. **응답 코드는 예외의 문장 앞 숫자 세 자리에서 꺼낸다.** 응답 코드를 주는 클래스(Angus Mail의 구현)는 컴파일 경로에 없다. Java Mail은 서버의 응답을 문장에 그대로 담으므로 `jakarta.mail.MessagingException`의 문장에서 숫자만 꺼낸다.
5. **`.env.example`에 `SPRING_MAIL_HOST`와 `SPRING_MAIL_PORT`를 채워 두었다.** 비밀값이 아니고, 사용자가 넣을 값이 셋(주소, 앱 비밀번호, 보내는 주소)으로 준다.
6. **문서에 Gmail 계정의 주의를 더했다.** Gmail은 보낸 메일을 보낸편지함에 남겨 가입하려는 사람의 주소와 재설정 링크가 쌓인다. 서비스 전용 계정을 쓰고 들어갈 수 있는 사람을 줄이라고 적었다.
7. **실제 SMTP 흉내는 운영 묶음(Compose)이 아니라 백엔드만 `prod` 프로필로 띄워서 했다.** 자체 서명 인증서를 믿게 하는 값을 운영 Compose에 넣지 않으려는 것이다. Compose는 `config`로 따로 확인했다. 계획에 없던 "암호화를 받지 않는 서버", "메일 서버를 멈춤" 경우를 더 확인했다.

### 남은 일

- 사용자: 서비스용 Gmail 계정을 만들고 앱 비밀번호를 서버 `.env`에 넣는다(KAN-84. 순서는 `docs/infra/prod-server.md`의 "계정 만들기와 값 넣기")
- 사용자: 첫 배포 뒤 인증 메일을 한 번 보내 본다(KAN-86)
- 요청 제한(배포 준비 목록 6번). Gmail은 하루 500통을 넘기면 발송이 최대 24시간 막힌다. 지금은 누가 여러 이메일로 인증 코드를 계속 요청하면 한도를 써 버릴 수 있다. 여는 날 전에 막아야 한다
- 시작 로그의 "Using generated security password" 경고. 로그인 방식(폼, Basic)이 꺼져 있어 그 값으로 들어올 수는 없지만 로그에 남는다. 알려진 결함 작업에서 지운다
- 하루 500통이 모자라면 메일 서비스를 바꾼다(문서의 "메일 서비스를 바꿀 때")

### 검토 순서

1. `docs/infra/prod-server.md`의 "메일 서비스"
2. `backend/src/main/resources/application.yml`, `application-prod.yml`
3. `backend/.../auth/service/VerificationMailService.java`
4. `deploy/prod/compose.yaml`, `deploy/prod/.env.example`, `.github/workflows/ci.yml`
5. 테스트: `EmailSendTimeoutTests`, `VerificationMailServiceTests`, `ItTingApplicationTests`
