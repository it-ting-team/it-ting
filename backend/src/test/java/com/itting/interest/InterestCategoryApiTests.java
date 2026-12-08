package com.itting.interest;

import static com.itting.support.TestUsers.sessionCookie;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.itting.support.TestUsers;
import com.itting.support.TestcontainersConfiguration;
import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataAccessException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

/**
 * {@code GET /api/v1/interest-categories}. 처음 값은 마이그레이션이 넣은 대분류 12개 · 세부 관심사 199개다
 * (명세 00 공통 5의 표. 처음 90개에서 이름 바꿈 49 · 숨김 1 · 추가 110, KAN-78).
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
class InterestCategoryApiTests {

	private static final String PASSWORD = "mole1234!";

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbcTemplate;

	@Autowired
	TestUsers testUsers;

	@Test
	void 대분류_12개와_세부_관심사_199개를_명세_표_순서대로_준다() throws Exception {
		testUsers.createEmailUser("mole@example.com", PASSWORD);

		ResultActions result = mockMvc.perform(get("/api/v1/interest-categories").cookie(login("mole@example.com")))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.success").value(true))
				.andExpect(jsonPath("$.data.items[*].name").value(contains("음식·음료", "스포츠", "문화생활", "게임",
						"음악·댄스", "아웃도어", "외국어·자기계발", "책·글", "사진·영상", "미술·수공예", "덕질·수집", "반려동물·식물")))
				.andExpect(jsonPath("$.data.items[*].interests[*]", hasSize(199)))
				.andExpect(jsonPath("$.data.items[0].interests[*].name").value(contains("맛집탐방", "카페", "디저트",
						"커피", "소주", "맥주", "와인", "위스키", "전통주", "다이어트", "샐러드", "비건", "요리/레시피", "베이킹",
						"차", "다도", "한식", "중식", "일식", "양식", "아시안", "편의점/간식")))
				.andExpect(jsonPath("$.data.items[11].interests[*].name").value(contains("강아지", "고양이", "햄스터",
						"기니피그", "토끼", "물고기", "새", "곤충", "파충류", "테라리움", "반려식물/식집사", "가드닝/분재",
						"그외동물")))
				.andExpect(jsonPath("$.data.items[0].interests[0].userCount").value(0));
		int[] counts = { 22, 26, 18, 17, 21, 13, 13, 13, 12, 16, 15, 13 };
		for (int i = 0; i < counts.length; i++) {
			result.andExpect(jsonPath("$.data.items[" + i + "].interests", hasSize(counts[i])));
		}
	}

	/** 앱이 서버 관심사를 이름으로 잇기 때문에, 목록은 명세 표와 글자 하나까지 같아야 한다. */
	@Test
	void 목록이_명세_00_공통_5의_표와_이름과_순서까지_같다() throws Exception {
		testUsers.createEmailUser("mole@example.com", PASSWORD);
		Map<String, List<String>> spec = specTable();

		String body = mockMvc.perform(get("/api/v1/interest-categories").cookie(login("mole@example.com")))
				.andExpect(status().isOk())
				.andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);

		List<String> categories = JsonPath.read(body, "$.data.items[*].name");
		assertThat(categories).containsExactlyElementsOf(spec.keySet());
		for (int i = 0; i < categories.size(); i++) {
			List<String> names = JsonPath.read(body, "$.data.items[" + i + "].interests[*].name");
			assertThat(names).as(categories.get(i)).containsExactlyElementsOf(spec.get(categories.get(i)));
		}
	}

	@Test
	void 세부_관심사는_id_순이_아니라_보여_주는_순서로_준다() throws Exception {
		testUsers.createEmailUser("mole@example.com", PASSWORD);

		// 스포츠: 헬스(처음 값, id 8) 다음에 새로 넣은 필라테스(106) · 요가(107)가 오고, 그 뒤가 러닝(9)이다.
		mockMvc.perform(get("/api/v1/interest-categories").cookie(login("mole@example.com")))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.items[1].interests[0].name").value("헬스"))
				.andExpect(jsonPath("$.data.items[1].interests[0].id").value(8))
				.andExpect(jsonPath("$.data.items[1].interests[1].name").value("필라테스"))
				.andExpect(jsonPath("$.data.items[1].interests[1].id").value(106))
				.andExpect(jsonPath("$.data.items[1].interests[2].name").value("요가"))
				.andExpect(jsonPath("$.data.items[1].interests[2].id").value(107))
				.andExpect(jsonPath("$.data.items[1].interests[3].name").value("러닝"))
				.andExpect(jsonPath("$.data.items[1].interests[3].id").value(9));
	}

	@Test
	void 숨긴_기타언어와_옛_이름은_목록에_없다() throws Exception {
		testUsers.createEmailUser("mole@example.com", PASSWORD);

		mockMvc.perform(get("/api/v1/interest-categories").cookie(login("mole@example.com")))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.items[6].name").value("외국어·자기계발"))
				.andExpect(jsonPath("$.data.items[6].interests[*].name").value(contains("영어", "일본어", "중국어",
						"스페인어", "독일어", "프랑스어", "러시아어", "베트남어", "코딩/개발", "자격증", "명상", "금융/투자/재테크",
						"봉사")))
				.andExpect(jsonPath("$.data.items[*].interests[*].name").value(not(hasItem("기타언어"))))
				.andExpect(jsonPath("$.data.items[*].interests[*].name").value(not(hasItem("카페/커피"))))
				.andExpect(jsonPath("$.data.items[*].interests[*].name").value(not(hasItem("헬스/필라테스/요가"))))
				.andExpect(jsonPath("$.data.items[*].interests[*].name").value(not(hasItem("액세서리/기타"))));
		assertThat(jdbcTemplate.queryForObject(
				"SELECT COUNT(*) FROM interest WHERE name = '기타언어' AND deleted_at IS NOT NULL", Long.class))
				.isEqualTo(1L);
	}

	@Test
	void 세부_관심사마다_고른_사람_수를_준다() throws Exception {
		long first = testUsers.createEmailUser("mole@example.com", PASSWORD);
		long second = testUsers.createEmailUser("mole2@example.com", PASSWORD);
		long running = interestId("러닝");
		long climbing = interestId("클라이밍");
		insertUserInterest(first, running, 1);
		insertUserInterest(first, climbing, 2);
		insertUserInterest(second, running, 1);

		mockMvc.perform(get("/api/v1/interest-categories").cookie(login("mole@example.com")))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.items[1].name").value("스포츠"))
				.andExpect(jsonPath("$.data.items[1].interests[0].name").value("헬스"))
				.andExpect(jsonPath("$.data.items[1].interests[0].userCount").value(0))
				.andExpect(jsonPath("$.data.items[1].interests[3].id").value(running))
				.andExpect(jsonPath("$.data.items[1].interests[3].userCount").value(2))
				.andExpect(jsonPath("$.data.items[1].interests[5].id").value(climbing))
				.andExpect(jsonPath("$.data.items[1].interests[5].userCount").value(1));
	}

	@Test
	void 고른_순서가_1부터_10_밖이면_DB가_막는다() {
		long userId = testUsers.createEmailUser("mole@example.com", PASSWORD);
		long running = interestId("러닝");

		assertThatThrownBy(() -> insertUserInterest(userId, running, 0)).isInstanceOf(DataAccessException.class);
		assertThatThrownBy(() -> insertUserInterest(userId, running, 11)).isInstanceOf(DataAccessException.class);
	}

	@Test
	void 지운_대분류와_세부_관심사는_빼고_세부_관심사가_없는_대분류는_빈_목록이다() throws Exception {
		testUsers.createEmailUser("mole@example.com", PASSWORD);
		jdbcTemplate.update("UPDATE interest_category SET deleted_at = UTC_TIMESTAMP(6) WHERE name = '게임'");
		jdbcTemplate.update("UPDATE interest SET deleted_at = UTC_TIMESTAMP(6) WHERE name = '맛집탐방'");
		jdbcTemplate.update("""
				INSERT INTO interest_category (name, created_at, updated_at)
				VALUES ('새대분류', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6))
				""");

		mockMvc.perform(get("/api/v1/interest-categories").cookie(login("mole@example.com")))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.items", hasSize(12)))
				.andExpect(jsonPath("$.data.items[*].name").value(not(hasItem("게임"))))
				.andExpect(jsonPath("$.data.items[0].interests", hasSize(21)))
				.andExpect(jsonPath("$.data.items[0].interests[0].name").value("카페"))
				.andExpect(jsonPath("$.data.items[11].name").value("새대분류"))
				.andExpect(jsonPath("$.data.items[11].interests", hasSize(0)));
	}

	@Test
	void 로그인하지_않았으면_401_UNAUTHENTICATED다() throws Exception {
		mockMvc.perform(get("/api/v1/interest-categories"))
				.andExpect(status().isUnauthorized())
				.andExpect(content().json("""
						{
						  "success": false,
						  "data": null,
						  "error": { "code": "UNAUTHENTICATED", "message": "로그인이 필요합니다.", "fields": null, "detail": null }
						}
						""", JsonCompareMode.STRICT));
	}

	/** 명세 {@code docs/spec/00-common.md} 5의 표: 대분류 이름 → 세부 관심사 이름(표 순서). */
	private Map<String, List<String>> specTable() throws IOException {
		Path spec = Stream.of(Path.of("../docs/spec/00-common.md"), Path.of("docs/spec/00-common.md"))
				.filter(Files::exists)
				.findFirst()
				.orElseThrow(() -> new IllegalStateException("docs/spec/00-common.md를 찾지 못했습니다."));
		Pattern row = Pattern.compile("^\\| \\S+ (.+?) \\((\\d+)\\) \\| (.+) \\|$");
		Map<String, List<String>> table = new LinkedHashMap<>();
		for (String line : Files.readAllLines(spec, StandardCharsets.UTF_8)) {
			Matcher matcher = row.matcher(line);
			if (matcher.matches()) {
				List<String> names = Arrays.stream(matcher.group(3).split(",")).map(String::trim).toList();
				assertThat(names).as(matcher.group(1)).hasSize(Integer.parseInt(matcher.group(2)));
				table.put(matcher.group(1), names);
			}
		}
		assertThat(table).hasSize(12);
		assertThat(table.values().stream().mapToInt(List::size).sum()).isEqualTo(199);
		return table;
	}

	private long interestId(String name) {
		return jdbcTemplate.queryForObject("SELECT id FROM interest WHERE name = ?", Long.class, name);
	}

	private void insertUserInterest(long userId, long interestId, int sortOrder) {
		jdbcTemplate.update("""
				INSERT INTO user_interest (user_id, interest_id, sort_order, created_at, updated_at)
				VALUES (?, ?, ?, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6))
				""", userId, interestId, sortOrder);
	}

	private Cookie login(String email) throws Exception {
		return sessionCookie(mockMvc.perform(post("/api/v1/sessions")
						.contentType(MediaType.APPLICATION_JSON)
						.content("""
								{ "email": "%s", "password": "%s" }
								""".formatted(email, PASSWORD)))
				.andExpect(status().isCreated())
				.andReturn().getResponse());
	}

}
