-- 이메일 가입 · 이메일 로그인이 같은 주소를 Google 이메일로 쓰는 계정을 찾는다(hotfix-v1 2, docs/db/account.md의 user).
-- 같은 주소를 여러 계정이 Google 이메일로 쓸 수 있어 UNIQUE가 아니다.
CREATE INDEX idx_user_google_email ON `user` (google_email);
