-- 행동 기록(docs/db/activity.md의 activity_event). 지표를 세는 데만 쓴다(docs/infra/monitoring-metrics.md).
-- 서버가 결과를 아는 일(로그인, 가입 인증 단계, 메일 발송)과 화면이 보낸 일(화면 진입, 노출, 클릭)을 한 줄씩 남긴다.
-- 이메일, Mattermost 아이디, IP 주소, 글 내용은 남기지 않는다. 1년이 지난 줄은 정리 작업이 지운다.
CREATE TABLE activity_event (
    id         BIGINT      NOT NULL AUTO_INCREMENT,
    name       VARCHAR(40) NOT NULL,
    source     VARCHAR(10) NOT NULL,
    user_id    BIGINT      NULL,
    visit_id   CHAR(36)    NULL,
    target     VARCHAR(80) NULL,
    created_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_activity_event_user FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE,
    INDEX idx_activity_event_created_at (created_at),
    INDEX idx_activity_event_name_created_at (name, created_at),
    INDEX idx_activity_event_visit_id (visit_id)
);
