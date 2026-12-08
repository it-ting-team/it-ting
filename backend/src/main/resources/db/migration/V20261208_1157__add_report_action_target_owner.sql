-- 관리자가 신고를 처리할 때, 그 대상을 쓴 사람(사용자 신고면 그 사용자)을 적어 둔다(docs/db/community.md의 report_action).
-- 지운 방명록 글은 줄이 사라져 작성자를 알 수 없으므로, "이 사람이 신고로 처리된 횟수"를 이 칼럼으로 센다.
-- 대상이 이미 없어 작성자를 알 수 없으면 비운다.
ALTER TABLE report_action
    ADD COLUMN target_owner_id BIGINT NULL,
    ADD INDEX idx_report_action_target_owner (target_owner_id, action_type),
    ADD CONSTRAINT fk_report_action_target_owner FOREIGN KEY (target_owner_id) REFERENCES `user` (id);
