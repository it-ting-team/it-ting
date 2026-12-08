-- 기수와 기수마다의 Mattermost 웹후크(docs/db/account.md의 generation, mattermost_webhook).
-- 관리자 화면에서 기수를 더하고, 웹후크를 등록하고, SSAFY 인증을 켜고 끈다.

CREATE TABLE generation (
    id                      BIGINT      NOT NULL AUTO_INCREMENT,
    number                  INT         NOT NULL,
    verification_enabled_at DATETIME(6) NULL,
    created_at              DATETIME(6) NOT NULL,
    updated_at              DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_generation_number UNIQUE (number)
);

-- url은 비밀값이다(주소를 아는 사람은 그 웹후크로 DM을 보낼 수 있다). 지우면 줄을 지운다.
CREATE TABLE mattermost_webhook (
    id            BIGINT       NOT NULL AUTO_INCREMENT,
    generation_id BIGINT       NOT NULL,
    url           VARCHAR(500) NOT NULL,
    memo          VARCHAR(20)  NOT NULL,
    created_at    DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_mattermost_webhook_generation_id_url UNIQUE (generation_id, url),
    CONSTRAINT fk_mattermost_webhook_generation FOREIGN KEY (generation_id) REFERENCES generation (id)
);

-- 서버 설정(itting.generations)에 있던 기수. 웹후크를 등록하기 전이라 SSAFY 인증은 꺼 둔다.
INSERT INTO generation (number, verification_enabled_at, created_at, updated_at)
VALUES (15, NULL, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (16, NULL, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6));
