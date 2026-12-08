-- 관심사 목록을 세부 관심사 90개에서 199개로 늘린다(docs/spec/00-common.md 5의 표, docs/db/account.md의 interest).
-- 대분류 12개는 그대로다. V20261123_0036이 넣은 처음 값 90개를 이름 바꿈 49 · 숨김 1 · 그대로 40으로 처리하고 110개를 더한다.
-- 앱은 서버 관심사를 이름으로 잇는다(frontend/src/api/onboarding/interestMap.ts). 이름은 명세 표와 글자까지 같아야 한다.

-- 1. 지금 관심사 49개는 이름만 바꾼다. id가 그대로라 이미 고른 사람의 선택(user_interest)이 이어진다.
--    새 이름은 지금 이름의 첫 관심사다(예: 카페/커피 → 카페). 땅굴 가구도 지금과 같은 것이 놓인다.
UPDATE interest SET name = '카페', updated_at = UTC_TIMESTAMP(6) WHERE name = '카페/커피';
UPDATE interest SET name = '맥주', updated_at = UTC_TIMESTAMP(6) WHERE name = '주류/와인/위스키';
UPDATE interest SET name = '다이어트', updated_at = UTC_TIMESTAMP(6) WHERE name = '다이어트/건강식';
UPDATE interest SET name = '베이킹', updated_at = UTC_TIMESTAMP(6) WHERE name = '베이킹/디저트';
UPDATE interest SET name = '차', updated_at = UTC_TIMESTAMP(6) WHERE name = '차/다도';
UPDATE interest SET name = '헬스', updated_at = UTC_TIMESTAMP(6) WHERE name = '헬스/필라테스/요가';
UPDATE interest SET name = '러닝', updated_at = UTC_TIMESTAMP(6) WHERE name = '러닝/마라톤';
UPDATE interest SET name = '농구', updated_at = UTC_TIMESTAMP(6) WHERE name = '농구/배구/구기';
UPDATE interest SET name = '탁구', updated_at = UTC_TIMESTAMP(6) WHERE name = '탁구/테니스/배드민턴';
UPDATE interest SET name = '당구', updated_at = UTC_TIMESTAMP(6) WHERE name = '당구/포켓볼/볼링';
UPDATE interest SET name = '스키', updated_at = UTC_TIMESTAMP(6) WHERE name = '스키/보드';
UPDATE interest SET name = '격투기', updated_at = UTC_TIMESTAMP(6) WHERE name = '격투기/무술';
UPDATE interest SET name = '드라마', updated_at = UTC_TIMESTAMP(6) WHERE name = '드라마/예능';
UPDATE interest SET name = '콘서트', updated_at = UTC_TIMESTAMP(6) WHERE name = '콘서트/페스티벌';
UPDATE interest SET name = '미술관', updated_at = UTC_TIMESTAMP(6) WHERE name = '미술관/전시';
UPDATE interest SET name = '연극', updated_at = UTC_TIMESTAMP(6) WHERE name = '연극/뮤지컬';
UPDATE interest SET name = '플레이스테이션', updated_at = UTC_TIMESTAMP(6) WHERE name = '콘솔게임';
UPDATE interest SET name = 'VR', updated_at = UTC_TIMESTAMP(6) WHERE name = 'VR/아케이드';
UPDATE interest SET name = '큐브', updated_at = UTC_TIMESTAMP(6) WHERE name = '큐브/퍼즐/두뇌';
UPDATE interest SET name = '바둑', updated_at = UTC_TIMESTAMP(6) WHERE name = '바둑/장기/체스';
UPDATE interest SET name = 'J-POP', updated_at = UTC_TIMESTAMP(6) WHERE name = 'JPOP/OST';
UPDATE interest SET name = '힙합', updated_at = UTC_TIMESTAMP(6) WHERE name = '힙합/락';
UPDATE interest SET name = '재즈', updated_at = UTC_TIMESTAMP(6) WHERE name = '재즈/클래식';
UPDATE interest SET name = '댄스', updated_at = UTC_TIMESTAMP(6) WHERE name = '댄스/무용';
UPDATE interest SET name = '기타', updated_at = UTC_TIMESTAMP(6) WHERE name = '기타/베이스/일렉';
UPDATE interest SET name = '드럼', updated_at = UTC_TIMESTAMP(6) WHERE name = '드럼/관현악기';
UPDATE interest SET name = '피아노', updated_at = UTC_TIMESTAMP(6) WHERE name = '피아노/건반';
UPDATE interest SET name = '작곡/미디', updated_at = UTC_TIMESTAMP(6) WHERE name = '작곡/미디/DJ';
UPDATE interest SET name = '자전거', updated_at = UTC_TIMESTAMP(6) WHERE name = '자전거/바이크/드라이브';
UPDATE interest SET name = '시', updated_at = UTC_TIMESTAMP(6) WHERE name = '시/에세이';
UPDATE interest SET name = '역사', updated_at = UTC_TIMESTAMP(6) WHERE name = '역사/철학/인문';
UPDATE interest SET name = '글쓰기/필사', updated_at = UTC_TIMESTAMP(6) WHERE name = '글쓰기/필사/블로그';
UPDATE interest SET name = '포토샵', updated_at = UTC_TIMESTAMP(6) WHERE name = '보정/포토샵';
UPDATE interest SET name = 'DSLR', updated_at = UTC_TIMESTAMP(6) WHERE name = '미러리스/DSLR';
UPDATE interest SET name = '필름카메라', updated_at = UTC_TIMESTAMP(6) WHERE name = '필름/컴팩트';
UPDATE interest SET name = '액션캠', updated_at = UTC_TIMESTAMP(6) WHERE name = '액션캠/드론';
UPDATE interest SET name = '드로잉', updated_at = UTC_TIMESTAMP(6) WHERE name = '드로잉/회화';
UPDATE interest SET name = '자수', updated_at = UTC_TIMESTAMP(6) WHERE name = '자수/뜨개/패브릭';
UPDATE interest SET name = '가죽', updated_at = UTC_TIMESTAMP(6) WHERE name = '가죽/도예/목공';
UPDATE interest SET name = '꽃꽂이', updated_at = UTC_TIMESTAMP(6) WHERE name = '플라워아트';
UPDATE interest SET name = '금속공예', updated_at = UTC_TIMESTAMP(6) WHERE name = '액세서리/기타';
UPDATE interest SET name = '굿즈', updated_at = UTC_TIMESTAMP(6) WHERE name = '굿즈/포토카드';
UPDATE interest SET name = '키링', updated_at = UTC_TIMESTAMP(6) WHERE name = '키링/인형';
UPDATE interest SET name = '다꾸', updated_at = UTC_TIMESTAMP(6) WHERE name = '다꾸/소품/문구';
UPDATE interest SET name = '프라모델', updated_at = UTC_TIMESTAMP(6) WHERE name = '프라모델/레고';
UPDATE interest SET name = 'LP', updated_at = UTC_TIMESTAMP(6) WHERE name = 'LP/음반';
UPDATE interest SET name = '햄스터', updated_at = UTC_TIMESTAMP(6) WHERE name = '설치류/소동물';
UPDATE interest SET name = '곤충', updated_at = UTC_TIMESTAMP(6) WHERE name = '곤충/파충류/기타';
UPDATE interest SET name = '반려식물/식집사', updated_at = UTC_TIMESTAMP(6) WHERE name = '식물/테라리움';

-- 2. '기타언어'는 새 목록에 없다. 고른 사람의 목록에서 빼고 숨긴다(줄은 남긴다).
DELETE ui FROM user_interest ui JOIN interest i ON i.id = ui.interest_id WHERE i.name = '기타언어';
UPDATE interest SET deleted_at = UTC_TIMESTAMP(6), updated_at = UTC_TIMESTAMP(6) WHERE name = '기타언어';
--    빠진 자리가 없게 사람마다 sort_order를 1부터 다시 매긴다(대표 관심사였으면 다음 것이 대표가 된다).
--    3개보다 적어지는 사람은 그대로 둔다(다음에 관심사를 고칠 때 3개 이상 고른다).
UPDATE user_interest ui
JOIN (SELECT user_id, interest_id, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY sort_order) AS rn FROM user_interest) r
  ON r.user_id = ui.user_id AND r.interest_id = ui.interest_id
SET ui.sort_order = r.rn, ui.updated_at = UTC_TIMESTAMP(6)
WHERE ui.sort_order <> r.rn;

-- 3. 새 관심사 110개. id를 91 ~ 200으로 직접 적어 모든 환경의 번호를 같게 한다
--    (프론트엔드 목 서버 frontend/src/api/mock/seedIds.ts와 같은 번호). 번호가 이미 쓰였으면 여기서 실패한다.
INSERT INTO interest (id, interest_category_id, name, created_at, updated_at)
VALUES (91, 1, '디저트', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (92, 1, '커피', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (93, 1, '소주', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (94, 1, '와인', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (95, 1, '위스키', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (96, 1, '전통주', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (97, 1, '샐러드', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (98, 1, '비건', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (99, 1, '다도', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (100, 1, '한식', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (101, 1, '중식', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (102, 1, '일식', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (103, 1, '양식', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (104, 1, '아시안', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (105, 1, '편의점/간식', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (106, 2, '필라테스', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (107, 2, '요가', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (108, 2, '마라톤', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (109, 2, '배구', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (110, 2, '골프', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (111, 2, '테니스', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (112, 2, '배드민턴', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (113, 2, '포켓볼', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (114, 2, '볼링', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (115, 2, '스노보드', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (116, 2, '썰매', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (117, 2, '무술', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (118, 2, '피겨스케이팅', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (119, 2, '스케이트보드/인라인', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (120, 2, '수영', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (121, 3, '예능', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (122, 3, '페스티벌', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (123, 3, '전시', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (124, 3, '뮤지컬', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (125, 3, 'OTT/정주행', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (126, 3, '마술', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (127, 3, '다큐', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (128, 3, '코미디', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (129, 3, '코인노래방', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (130, 3, '쇼핑', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (131, 3, '집콕/휴식', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (132, 4, 'FPS', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (133, 4, '닌텐도', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (134, 4, '오락실', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (135, 4, '퍼즐/두뇌', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (136, 4, '장기', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (137, 4, '체스', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (138, 4, '인형뽑기', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (139, 4, '다트', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (140, 4, '카드게임', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (141, 5, 'OST', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (142, 5, '락', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (143, 5, '클래식', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (144, 5, '무용', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (145, 5, '베이스', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (146, 5, '일렉', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (147, 5, '건반', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (148, 5, '관현악기', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (149, 5, 'DJ', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (150, 5, '국악', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (151, 6, '당일치기', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (152, 6, '바이크', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (153, 6, '드라이브', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (154, 6, '천체관측', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (155, 6, '피크닉', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (156, 6, '산책', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (157, 6, '탐조', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (158, 7, '독일어', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (159, 7, '프랑스어', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (160, 7, '러시아어', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (161, 7, '베트남어', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (162, 7, '코딩/개발', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (163, 7, '자격증', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (164, 7, '명상', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (165, 8, '독서모임', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (166, 8, '에세이', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (167, 8, '철학', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (168, 8, '인문', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (169, 8, '블로그', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (170, 8, '토론', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (171, 9, 'V-log', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (172, 9, '토이카메라', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (173, 9, '드론', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (174, 9, '출사/인화', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (175, 9, '아카이빙', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (176, 9, '유튜브/스트리밍', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (177, 10, '회화', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (178, 10, '뜨개', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (179, 10, '패브릭', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (180, 10, '도예', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (181, 10, '목공', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (182, 10, '유리공예', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (183, 10, '네일아트', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (184, 10, '종이접기', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (185, 10, '메이크업', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (186, 11, '포토카드', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (187, 11, '인형', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (188, 11, '문구', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (189, 11, '레고', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (190, 11, '음반', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (191, 11, '스니커즈', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (192, 11, '광물/화석/표본', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (193, 11, '공룡', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (194, 11, '철도모형', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (195, 12, '기니피그', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (196, 12, '토끼', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (197, 12, '파충류', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (198, 12, '테라리움', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (199, 12, '가드닝/분재', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
       (200, 12, '그외동물', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6));

-- 4. 표시 순서. id 순으로 주면 새 관심사가 대분류 맨 뒤에 붙으므로 대분류 안의 순서(1부터)를 따로 둔다.
--    조회는 display_order, id 순이다. 유일 제약은 없다(운영자가 순서를 바꿀 때 두 줄을 맞바꿀 수 있게).
ALTER TABLE interest ADD COLUMN display_order SMALLINT NULL AFTER name;
UPDATE interest SET display_order = CASE name
    WHEN '맛집탐방' THEN 1
    WHEN '카페' THEN 2
    WHEN '디저트' THEN 3
    WHEN '커피' THEN 4
    WHEN '소주' THEN 5
    WHEN '맥주' THEN 6
    WHEN '와인' THEN 7
    WHEN '위스키' THEN 8
    WHEN '전통주' THEN 9
    WHEN '다이어트' THEN 10
    WHEN '샐러드' THEN 11
    WHEN '비건' THEN 12
    WHEN '요리/레시피' THEN 13
    WHEN '베이킹' THEN 14
    WHEN '차' THEN 15
    WHEN '다도' THEN 16
    WHEN '한식' THEN 17
    WHEN '중식' THEN 18
    WHEN '일식' THEN 19
    WHEN '양식' THEN 20
    WHEN '아시안' THEN 21
    WHEN '편의점/간식' THEN 22
    WHEN '헬스' THEN 1
    WHEN '필라테스' THEN 2
    WHEN '요가' THEN 3
    WHEN '러닝' THEN 4
    WHEN '마라톤' THEN 5
    WHEN '클라이밍' THEN 6
    WHEN '축구' THEN 7
    WHEN '야구' THEN 8
    WHEN '농구' THEN 9
    WHEN '배구' THEN 10
    WHEN '골프' THEN 11
    WHEN '탁구' THEN 12
    WHEN '테니스' THEN 13
    WHEN '배드민턴' THEN 14
    WHEN '당구' THEN 15
    WHEN '포켓볼' THEN 16
    WHEN '볼링' THEN 17
    WHEN '스키' THEN 18
    WHEN '스노보드' THEN 19
    WHEN '썰매' THEN 20
    WHEN '격투기' THEN 21
    WHEN '무술' THEN 22
    WHEN '수상레저' THEN 23
    WHEN '피겨스케이팅' THEN 24
    WHEN '스케이트보드/인라인' THEN 25
    WHEN '수영' THEN 26
    WHEN '영화' THEN 1
    WHEN '드라마' THEN 2
    WHEN '예능' THEN 3
    WHEN '애니메이션' THEN 4
    WHEN '콘서트' THEN 5
    WHEN '페스티벌' THEN 6
    WHEN '미술관' THEN 7
    WHEN '전시' THEN 8
    WHEN '연극' THEN 9
    WHEN '뮤지컬' THEN 10
    WHEN 'OTT/정주행' THEN 11
    WHEN '마술' THEN 12
    WHEN '다큐' THEN 13
    WHEN '코미디' THEN 14
    WHEN '코인노래방' THEN 15
    WHEN '쇼핑' THEN 16
    WHEN '집콕/휴식' THEN 17
    WHEN '사주/타로' THEN 18
    WHEN 'FPS' THEN 1
    WHEN 'PC게임' THEN 2
    WHEN '모바일게임' THEN 3
    WHEN '보드게임' THEN 4
    WHEN '방탈출/추리' THEN 5
    WHEN '닌텐도' THEN 6
    WHEN '플레이스테이션' THEN 7
    WHEN 'VR' THEN 8
    WHEN '오락실' THEN 9
    WHEN '큐브' THEN 10
    WHEN '퍼즐/두뇌' THEN 11
    WHEN '바둑' THEN 12
    WHEN '장기' THEN 13
    WHEN '체스' THEN 14
    WHEN '인형뽑기' THEN 15
    WHEN '다트' THEN 16
    WHEN '카드게임' THEN 17
    WHEN 'K-POP' THEN 1
    WHEN '팝송/해외음악' THEN 2
    WHEN 'J-POP' THEN 3
    WHEN 'OST' THEN 4
    WHEN '힙합' THEN 5
    WHEN '락' THEN 6
    WHEN '재즈' THEN 7
    WHEN '클래식' THEN 8
    WHEN '댄스' THEN 9
    WHEN '무용' THEN 10
    WHEN '보컬' THEN 11
    WHEN '기타' THEN 12
    WHEN '베이스' THEN 13
    WHEN '일렉' THEN 14
    WHEN '드럼' THEN 15
    WHEN '피아노' THEN 16
    WHEN '건반' THEN 17
    WHEN '관현악기' THEN 18
    WHEN '작곡/미디' THEN 19
    WHEN 'DJ' THEN 20
    WHEN '국악' THEN 21
    WHEN '국내여행' THEN 1
    WHEN '해외여행' THEN 2
    WHEN '당일치기' THEN 3
    WHEN '등산/트레킹' THEN 4
    WHEN '캠핑/글램핑' THEN 5
    WHEN '자전거' THEN 6
    WHEN '바이크' THEN 7
    WHEN '드라이브' THEN 8
    WHEN '낚시' THEN 9
    WHEN '천체관측' THEN 10
    WHEN '피크닉' THEN 11
    WHEN '산책' THEN 12
    WHEN '탐조' THEN 13
    WHEN '영어' THEN 1
    WHEN '일본어' THEN 2
    WHEN '중국어' THEN 3
    WHEN '스페인어' THEN 4
    WHEN '독일어' THEN 5
    WHEN '프랑스어' THEN 6
    WHEN '러시아어' THEN 7
    WHEN '베트남어' THEN 8
    WHEN '코딩/개발' THEN 9
    WHEN '자격증' THEN 10
    WHEN '명상' THEN 11
    WHEN '금융/투자/재테크' THEN 12
    WHEN '봉사' THEN 13
    WHEN '독서모임' THEN 1
    WHEN '소설' THEN 2
    WHEN '시' THEN 3
    WHEN '에세이' THEN 4
    WHEN '웹툰/만화' THEN 5
    WHEN '웹소설' THEN 6
    WHEN '시사/경제' THEN 7
    WHEN '역사' THEN 8
    WHEN '철학' THEN 9
    WHEN '인문' THEN 10
    WHEN '글쓰기/필사' THEN 11
    WHEN '블로그' THEN 12
    WHEN '토론' THEN 13
    WHEN '스마트폰촬영' THEN 1
    WHEN 'V-log' THEN 2
    WHEN '영상제작/편집' THEN 3
    WHEN '포토샵' THEN 4
    WHEN 'DSLR' THEN 5
    WHEN '필름카메라' THEN 6
    WHEN '토이카메라' THEN 7
    WHEN '액션캠' THEN 8
    WHEN '드론' THEN 9
    WHEN '출사/인화' THEN 10
    WHEN '아카이빙' THEN 11
    WHEN '유튜브/스트리밍' THEN 12
    WHEN '드로잉' THEN 1
    WHEN '회화' THEN 2
    WHEN '자수' THEN 3
    WHEN '뜨개' THEN 4
    WHEN '패브릭' THEN 5
    WHEN '캔들/디퓨저/석고' THEN 6
    WHEN '가죽' THEN 7
    WHEN '도예' THEN 8
    WHEN '목공' THEN 9
    WHEN '캘리그라피' THEN 10
    WHEN '꽃꽂이' THEN 11
    WHEN '금속공예' THEN 12
    WHEN '유리공예' THEN 13
    WHEN '네일아트' THEN 14
    WHEN '종이접기' THEN 15
    WHEN '메이크업' THEN 16
    WHEN '굿즈' THEN 1
    WHEN '포토카드' THEN 2
    WHEN '키링' THEN 3
    WHEN '인형' THEN 4
    WHEN '다꾸' THEN 5
    WHEN '문구' THEN 6
    WHEN '피규어' THEN 7
    WHEN '프라모델' THEN 8
    WHEN '레고' THEN 9
    WHEN 'LP' THEN 10
    WHEN '음반' THEN 11
    WHEN '스니커즈' THEN 12
    WHEN '광물/화석/표본' THEN 13
    WHEN '공룡' THEN 14
    WHEN '철도모형' THEN 15
    WHEN '강아지' THEN 1
    WHEN '고양이' THEN 2
    WHEN '햄스터' THEN 3
    WHEN '기니피그' THEN 4
    WHEN '토끼' THEN 5
    WHEN '물고기' THEN 6
    WHEN '새' THEN 7
    WHEN '곤충' THEN 8
    WHEN '파충류' THEN 9
    WHEN '테라리움' THEN 10
    WHEN '반려식물/식집사' THEN 11
    WHEN '가드닝/분재' THEN 12
    WHEN '그외동물' THEN 13
    ELSE 999 -- 숨긴 것(기타언어)
END;
ALTER TABLE interest MODIFY display_order SMALLINT NOT NULL;
