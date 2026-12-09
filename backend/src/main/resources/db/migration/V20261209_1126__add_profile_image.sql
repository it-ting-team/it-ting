-- 프로필 사진(KAN-113, docs/db/account.md).
-- 프로필이 올린 사진(uploaded_image) 하나를 가리킨다. profile_image_url은 그 사진의 주소를 그대로 담아 사용자 표시가 읽는다.
ALTER TABLE user_profile
    ADD COLUMN profile_image_id BIGINT NULL AFTER profile_image_url,
    ADD CONSTRAINT uk_user_profile_profile_image UNIQUE (profile_image_id),
    ADD CONSTRAINT fk_user_profile_profile_image FOREIGN KEY (profile_image_id) REFERENCES uploaded_image (id);

-- 관리자가 프로필 사진을 지운 기록. 지우지 않는다.
CREATE TABLE profile_image_removal (
    id         BIGINT       NOT NULL AUTO_INCREMENT,
    user_id    BIGINT       NOT NULL,
    reason     VARCHAR(200) NOT NULL,
    removed_by BIGINT       NOT NULL,
    created_at DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    KEY idx_profile_image_removal_user (user_id, id),
    CONSTRAINT fk_profile_image_removal_user FOREIGN KEY (user_id) REFERENCES `user` (id),
    CONSTRAINT fk_profile_image_removal_removed_by FOREIGN KEY (removed_by) REFERENCES `user` (id)
);
