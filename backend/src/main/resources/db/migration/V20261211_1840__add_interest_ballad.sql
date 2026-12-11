-- KAN-144: 음악·댄스에 세부 관심사 '발라드'(코드 ballad)를 더한다. 자리는 K-POP 바로 다음이다.
-- 대분류와 자리는 바뀌지 않는 코드 kpop으로 찾는다(이름은 관리자가 고칠 수 있다).
-- 같은 대분류에서 K-POP보다 뒤에 있는 관심사는 한 칸씩 민다. 숨긴 관심사(display_order 999, Interest.HIDDEN_DISPLAY_ORDER)와 지운 관심사는 그대로 둔다.
-- 관리자가 같은 이름이나 코드의 관심사를 먼저 더했으면 아무것도 바꾸지 않는다.

SET @ballad_exists = (SELECT COUNT(*) FROM interest WHERE name = '발라드' OR code = 'ballad');
SET @music_category_id = (SELECT interest_category_id FROM interest WHERE code = 'kpop');
SET @kpop_order = (SELECT display_order FROM interest WHERE code = 'kpop');

UPDATE interest
SET display_order = display_order + 1,
    updated_at    = UTC_TIMESTAMP(6)
WHERE @ballad_exists = 0
  AND interest_category_id = @music_category_id
  AND display_order > @kpop_order
  AND display_order < 999
  AND deleted_at IS NULL;

INSERT INTO interest (interest_category_id, code, name, display_order, created_at, updated_at)
SELECT @music_category_id, 'ballad', '발라드', @kpop_order + 1, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)
FROM DUAL
WHERE @ballad_exists = 0
  AND @music_category_id IS NOT NULL;
