-- 접속한 날(docs/db/account.md의 user_visit). 로그인한 계정이 그 날(한국 시간) 처음 API를 부를 때 한 줄이 생긴다.
-- 계정에 딸린 기록이라 계정 줄을 지우면 함께 지워진다(서비스는 계정 줄을 지우지 않는다. 탈퇴는 상태만 바꾼다).
-- 관리자 현황의 "오늘 · 이번 주 방문자"를 세는 데 쓴다. 몇 번 접속했는지, 무엇을 봤는지는 남기지 않는다.
CREATE TABLE user_visit (
    id         BIGINT      NOT NULL AUTO_INCREMENT,
    user_id    BIGINT      NOT NULL,
    visited_on DATE        NOT NULL,
    created_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_user_visit_user_id_visited_on UNIQUE (user_id, visited_on),
    CONSTRAINT fk_user_visit_user FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE,
    INDEX idx_user_visit_visited_on (visited_on)
);
