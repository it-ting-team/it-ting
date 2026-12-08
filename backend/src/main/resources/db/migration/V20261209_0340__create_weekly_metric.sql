-- 주간 지표의 집계 결과(docs/db/metrics.md의 weekly_metric).
-- 원본(행동 기록은 1년, 알림은 30일)이 지워져도 지난 주의 숫자는 남게 따로 둔다. 누구의 것인지 알 수 없는 숫자만 있다.
-- 한 주의 줄은 다시 집계할 때 통째로 바꾼다.
CREATE TABLE weekly_metric (
    week_start  DATE           NOT NULL,
    metric      VARCHAR(60)    NOT NULL,
    dimension   VARCHAR(80)    NOT NULL DEFAULT '',
    numerator   BIGINT         NULL,
    denominator BIGINT         NULL,
    value       DECIMAL(18, 2) NULL,
    complete    BOOLEAN        NOT NULL,
    computed_at DATETIME(6)    NOT NULL,
    PRIMARY KEY (week_start, metric, dimension)
);
