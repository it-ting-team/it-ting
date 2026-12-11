-- 땅굴에 다녀간 날(docs/db/burrow.md의 burrow_visit). 방문자 뷰가 POST /api/v1/burrows/{burrowId}/visits를 부르면
-- 그 날(한국 시간) 처음일 때 한 줄이 생긴다. 땅굴 주인에게 "오늘 다녀간 사람 수"를 숫자로만 주는 데 쓴다(KAN-141).
-- burrow는 V20261123_1354, user는 V3에서 만든다.
--
-- 누가 다녀갔는지는 어떤 API로도 주지 않는다. 7일이 지난 줄은 매일 지운다(BurrowVisitCleanupJob).
-- 탈퇴하면 받은 방문과 한 방문을 모두 지운다(BurrowWithdrawalCleaner). FK의 CASCADE는 계정 · 땅굴 줄을 직접 지우는
-- 테스트 정리가 막히지 않게 하려는 것이다(user_visit과 같다).
CREATE TABLE burrow_visit (
    burrow_id       BIGINT      NOT NULL,
    visited_on      DATE        NOT NULL,
    visitor_user_id BIGINT      NOT NULL,
    created_at      DATETIME(6) NOT NULL,
    PRIMARY KEY (burrow_id, visited_on, visitor_user_id),
    INDEX idx_burrow_visit_visited_on (visited_on),
    INDEX idx_burrow_visit_visitor (visitor_user_id),
    CONSTRAINT fk_burrow_visit_burrow FOREIGN KEY (burrow_id) REFERENCES burrow (id) ON DELETE CASCADE,
    CONSTRAINT fk_burrow_visit_visitor FOREIGN KEY (visitor_user_id) REFERENCES `user` (id) ON DELETE CASCADE
);
