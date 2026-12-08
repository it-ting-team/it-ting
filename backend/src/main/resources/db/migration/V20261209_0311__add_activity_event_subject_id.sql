-- 행동 기록에 "무엇에 대한 일인지"를 더한다(docs/db/activity.md의 activity_event.subject_id).
-- 방명록 · 좋아요 · 단골은 지우면 원래 줄이 사라져, 한 시각을 여기에 따로 남긴다. 내용은 남기지 않는다.
-- 다른 영역의 id라 외래키를 걸지 않는다(그 줄이 지워져도 기록은 남아야 한다).
ALTER TABLE activity_event ADD COLUMN subject_id BIGINT NULL AFTER target;
