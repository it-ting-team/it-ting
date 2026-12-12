-- 땅굴 벽지 직접 고르기(KAN-161, docs/db/burrow.md).
-- wallpaper: 주인이 고른 벽지의 코드(예: WALLPAPER_02_STARS). NULL이면 고르지 않은 것이고, 대표 관심사를 따라 그린다.
--            벽지 목록과 그림은 프론트엔드에 있어 서버는 코드만 저장한다. 기존 땅굴은 모두 NULL이라 보이는 방이 그대로다.
-- updated_at: burrow가 만든 뒤에도 바뀌는 테이블이 되어 더한다(docs/db/README.md의 공통 날짜 칼럼). 기존 행은 만든 시각으로 채운다.
ALTER TABLE burrow
    ADD COLUMN wallpaper  VARCHAR(30) NULL AFTER user_id,
    ADD COLUMN updated_at DATETIME(6) NULL AFTER created_at;

UPDATE burrow SET updated_at = created_at;

ALTER TABLE burrow MODIFY updated_at DATETIME(6) NOT NULL;
