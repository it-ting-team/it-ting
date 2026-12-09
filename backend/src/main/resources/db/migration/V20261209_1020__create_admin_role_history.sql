-- 관리자 역할을 주고 뺀 기록(KAN-112, docs/db/account.md). 지우지 않는다.
-- 관리자 화면의 "운영자" 메뉴에서 한 것만 남는다. DB에서 user.role을 직접 바꾼 것은 남지 않는다.
CREATE TABLE admin_role_history (
    id         BIGINT                      NOT NULL AUTO_INCREMENT,
    user_id    BIGINT                      NOT NULL,
    action     ENUM ('GRANTED', 'REVOKED') NOT NULL,
    actor_id   BIGINT                      NOT NULL,
    created_at DATETIME(6)                 NOT NULL,
    PRIMARY KEY (id),
    KEY idx_admin_role_history_user (user_id, id),
    CONSTRAINT fk_admin_role_history_user FOREIGN KEY (user_id) REFERENCES `user` (id),
    CONSTRAINT fk_admin_role_history_actor FOREIGN KEY (actor_id) REFERENCES `user` (id)
);
