-- 모임의 시간 · 장소가 바뀌었다는 안내 메시지(KAN-157). 안내 메시지 가운데 이것만 content(바뀐 내용)가 있다.
ALTER TABLE chat_message
    MODIFY COLUMN type ENUM ('TEXT', 'ACCEPTED', 'JOINED', 'LEFT', 'WITHDRAWN', 'MEETUP_UPDATED') NOT NULL;
