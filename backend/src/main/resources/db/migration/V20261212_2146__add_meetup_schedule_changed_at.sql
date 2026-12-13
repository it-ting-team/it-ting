-- 시작 · 끝 시각이나 장소를 마지막으로 바꾼 시각(KAN-157). 값이 있으면 참여자는 시작 전까지 참여를 취소할 수 있다.
ALTER TABLE meetup
    ADD COLUMN schedule_changed_at DATETIME(6) NULL AFTER join_url;
