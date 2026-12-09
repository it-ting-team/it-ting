-- 내 활동의 "좋아요한 글"(GET /api/v1/me/posts?tab=LIKED)이 내 좋아요를 누른 시각 순으로 찾는다(hotfix-v1 20, docs/db/community.md의 post_like).
CREATE INDEX idx_post_like_user_created ON post_like (user_id, created_at);
