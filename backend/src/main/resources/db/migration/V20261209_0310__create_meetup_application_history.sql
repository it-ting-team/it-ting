-- 모임 신청의 상태 변경 이력(docs/db/meetup.md의 meetup_application_history).
-- meetup_application에는 마지막 상태와 그 시각만 남아, 수락됐다가 취소한 신청의 수락 시각이 사라진다.
-- 지표(신청 처리 시간, 확정 뒤 취소)를 세려고 상태가 바뀔 때마다 한 줄을 남긴다. 줄을 고치거나 지우지 않는다.
CREATE TABLE meetup_application_history (
    id             BIGINT      NOT NULL AUTO_INCREMENT,
    application_id BIGINT      NOT NULL,
    status         ENUM ('PENDING','WITHDRAWN','REJECTED','CONFIRMED','CANCELED','KICKED','MEETUP_CANCELED') NOT NULL,
    changed_at     DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_meetup_application_history_application FOREIGN KEY (application_id)
        REFERENCES meetup_application (id) ON DELETE CASCADE,
    INDEX idx_meetup_application_history_application (application_id, changed_at),
    INDEX idx_meetup_application_history_changed_at (changed_at)
);

-- 이미 있는 신청은 알 수 있는 만큼 옮긴다: 신청한 시각의 PENDING, 그리고 지금 상태가 PENDING이 아니면 마지막 변경.
-- 그 사이의 변경(예: 수락됐다가 취소한 신청의 수락)은 남아 있지 않아 옮기지 못한다.
INSERT INTO meetup_application_history (application_id, status, changed_at)
SELECT id, 'PENDING', created_at FROM meetup_application;

INSERT INTO meetup_application_history (application_id, status, changed_at)
SELECT id, status, status_changed_at FROM meetup_application WHERE status <> 'PENDING';
