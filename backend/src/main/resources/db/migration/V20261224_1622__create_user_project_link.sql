-- 땅굴에 올린 관통 프로젝트 링크(docs/db/account.md의 user_project_link). 내 정보 수정의 "저장하기"가 목록 전체를 저장한다(KAN-168).
-- user는 V3에서 만든다.

-- sort_order는 보이는 순서(1부터)다. 순서를 바꿀 때 한 줄씩 고치는 도중에 번호가 잠깐 겹치므로 UNIQUE를 걸지 않는다.
CREATE TABLE user_project_link (
    id         BIGINT       NOT NULL AUTO_INCREMENT,
    user_id    BIGINT       NOT NULL,
    title      VARCHAR(30)  NOT NULL,
    summary    VARCHAR(60)  NULL,
    url        VARCHAR(500) NOT NULL,
    sort_order SMALLINT     NOT NULL,
    created_at DATETIME(6)  NOT NULL,
    updated_at DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_user_project_link_user FOREIGN KEY (user_id) REFERENCES `user` (id),
    INDEX idx_user_project_link_user_id_sort_order (user_id, sort_order)
);
