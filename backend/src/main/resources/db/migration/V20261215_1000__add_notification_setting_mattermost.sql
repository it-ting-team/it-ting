-- 모임 · 채팅 알림을 Mattermost로도 받을지(KAN-167). 이미 있는 계정은 직접 켜기 전까지 꺼짐이고, 새 계정은 가입할 때 켠 줄을 만든다.
ALTER TABLE notification_setting
    ADD COLUMN meetup_mattermost_on BOOLEAN NOT NULL DEFAULT FALSE AFTER notice_on,
    ADD COLUMN chat_mattermost_on   BOOLEAN NOT NULL DEFAULT FALSE AFTER meetup_mattermost_on;
