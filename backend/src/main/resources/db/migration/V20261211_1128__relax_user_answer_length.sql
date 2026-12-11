-- 자기소개 답변의 최소 길이를 10자에서 1자로 낮춘다(docs/db/account.md의 user_answer, KAN-132).
-- 단답으로 답하고 싶다는 피드백이 있었다. 최대 50자는 그대로고, 이미 저장된 답은 바꾸지 않는다.
ALTER TABLE user_answer DROP CHECK ck_user_answer_answer_length;

ALTER TABLE user_answer
    ADD CONSTRAINT ck_user_answer_answer_length CHECK (CHAR_LENGTH(answer) BETWEEN 1 AND 50);
