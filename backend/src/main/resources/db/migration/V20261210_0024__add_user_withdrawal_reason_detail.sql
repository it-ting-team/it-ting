-- 탈퇴 사유 "기타"의 글(docs/db/account.md의 user_withdrawal, hotfix-v1 36).
-- reason이 ETC일 때만 채우고 그 밖에는 비운다. 이 칼럼 전에 쌓인 줄은 reason이 비어 있을 수 있어 reason은 NULL 허용 그대로 둔다.
ALTER TABLE user_withdrawal
    ADD COLUMN reason_detail VARCHAR(200) NULL AFTER reason;
