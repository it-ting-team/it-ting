package com.itting.interest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import com.itting.support.CommunitySteps;
import com.itting.support.Members.Member;
import com.itting.support.Members;
import com.itting.support.OnboardingSteps;
import com.itting.support.TestUsers;
import com.itting.support.TestcontainersConfiguration;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * 관리자의 관심사: {@code PUT /api/v1/admin/interests/{interestId}}, {@code POST /api/v1/admin/interests}와
 * 관심사 응답의 {@code code}.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
class InterestAdminApiTests {

	static final String INTERESTS = "/api/v1/admin/interests";

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbcTemplate;

	@Autowired
	CommunitySteps steps;

	@Autowired
	TestUsers testUsers;

	@Autowired
	OnboardingSteps onboardingSteps;

	@Autowired
	JsonMapper jsonMapper;

	Cookie admin;

	long member;

	Cookie memberSession;

	long cafe;

	@BeforeEach
	void setUp() throws Exception {
		long adminId = steps.createMember("admin@example.com", "운영두더지");
		testUsers.makeAdmin(adminId);
		admin = steps.login(mockMvc, "admin@example.com");
		member = steps.createMember("member@example.com", "두더지왕");
		memberSession = steps.login(mockMvc, "member@example.com");
		cafe = jdbcTemplate.queryForObject("SELECT id FROM interest WHERE code = 'cafe_coffee'", Long.class);
	}

	@Test
	void 관리자가_아니면_403이다() throws Exception {
		send(put(INTERESTS + "/" + cafe), memberSession, Map.of("name", "카페 투어"))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
		send(post(INTERESTS), memberSession, Map.of("interestCategoryId", 1, "code", "bubble_tea", "name", "버블티"))
				.andExpect(status().isForbidden());

		assertThat(nameOf(cafe)).isEqualTo("카페");
	}

	@Test
	void 이름을_고쳐도_코드와_순서와_고른_사람은_그대로다() throws Exception {
		long running = jdbcTemplate.queryForObject("SELECT id FROM interest WHERE code = 'running'", Long.class);
		long hiking = jdbcTemplate.queryForObject("SELECT id FROM interest WHERE code = 'hiking'", Long.class);
		Member picker = new Members(mockMvc, testUsers, onboardingSteps, jdbcTemplate).onboard("picker@example.com",
				"카페두더지", List.of(cafe, running, hiking), onboardingSteps.questionIds(3));
		Map<String, Object> before = jdbcTemplate
				.queryForMap("SELECT code, display_order, interest_category_id FROM interest WHERE id = ?", cafe);

		send(put(INTERESTS + "/" + cafe), admin, Map.of("name", "  카페 투어  "))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.id").value(cafe))
				.andExpect(jsonPath("$.data.code").value("cafe_coffee"))
				.andExpect(jsonPath("$.data.name").value("카페 투어"));

		assertThat(jdbcTemplate.queryForMap("SELECT code, display_order, interest_category_id FROM interest WHERE id = ?",
				cafe)).isEqualTo(before);
		// 사용자 목록과 그 관심사를 고른 사람의 태그에 새 이름과 같은 코드가 보인다
		mockMvc.perform(get("/api/v1/interest-categories").cookie(memberSession))
				.andExpect(jsonPath("$.data.items[0].interests[1].code").value("cafe_coffee"))
				.andExpect(jsonPath("$.data.items[0].interests[1].name").value("카페 투어"))
				.andExpect(jsonPath("$.data.items[0].interests[1].userCount").value(1));
		mockMvc.perform(get("/api/v1/me/burrow").cookie(picker.session()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.interests[0].id").value(cafe))
				.andExpect(jsonPath("$.data.interests[0].code").value("cafe_coffee"))
				.andExpect(jsonPath("$.data.interests[0].name").value("카페 투어"));
	}

	@Test
	void 이름이_비었거나_길거나_겹치거나_없는_관심사면_고칠_수_없다() throws Exception {
		send(put(INTERESTS + "/" + cafe), admin, Map.of("name", " "))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"))
				.andExpect(jsonPath("$.error.fields[0].field").value("name"));
		send(put(INTERESTS + "/" + cafe), admin, Map.of("name", "가".repeat(31)))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.fields[0].field").value("name"));
		send(put(INTERESTS + "/" + cafe), admin, Map.of("name", "커피"))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("INTEREST_NAME_DUPLICATED"));
		// 이름은 어느 관심사의 코드와도 같은 글자일 수 없다(앱이 코드로도 이름으로도 찾는다). 자기 코드도 안 된다
		send(put(INTERESTS + "/" + cafe), admin, Map.of("name", "coffee"))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("INTEREST_NAME_DUPLICATED"));
		send(put(INTERESTS + "/" + cafe), admin, Map.of("name", "cafe_coffee"))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("INTEREST_NAME_DUPLICATED"));
		// 숨긴 관심사의 이름도 겹칠 수 없고, 숨긴 관심사는 고칠 수 없다
		send(put(INTERESTS + "/" + cafe), admin, Map.of("name", "기타언어"))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("INTEREST_NAME_DUPLICATED"));
		long hidden = jdbcTemplate.queryForObject("SELECT id FROM interest WHERE code = 'other_language'", Long.class);
		send(put(INTERESTS + "/" + hidden), admin, Map.of("name", "다른 언어"))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("INTEREST_NOT_FOUND"));
		send(put(INTERESTS + "/999999"), admin, Map.of("name", "없는 관심사"))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("INTEREST_NOT_FOUND"));

		assertThat(nameOf(cafe)).isEqualTo("카페");
		// 같은 이름으로 다시 저장하는 것은 된다
		send(put(INTERESTS + "/" + cafe), admin, Map.of("name", "카페")).andExpect(status().isOk());
	}

	@Test
	void 새_관심사는_그_대분류의_맨_뒤에_붙는다() throws Exception {
		int last = jdbcTemplate.queryForObject(
				"SELECT MAX(display_order) FROM interest WHERE interest_category_id = 1 AND display_order < 999",
				Integer.class);

		long created = jsonMapper
				.readTree(send(post(INTERESTS), admin,
						Map.of("interestCategoryId", 1, "code", "bubble_tea", "name", " 버블티 "))
						.andExpect(status().isCreated())
						.andExpect(jsonPath("$.data.interestCategoryId").value(1))
						.andExpect(jsonPath("$.data.code").value("bubble_tea"))
						.andExpect(jsonPath("$.data.name").value("버블티"))
						.andExpect(jsonPath("$.data.displayOrder").value(last + 1))
						.andReturn().getResponse().getContentAsString())
				.at("/data/id").asLong();

		mockMvc.perform(get("/api/v1/interest-categories").cookie(memberSession))
				.andExpect(jsonPath("$.data.items[0].interests[-1:].id").value(Math.toIntExact(created)))
				.andExpect(jsonPath("$.data.items[0].interests[-1:].code").value("bubble_tea"))
				.andExpect(jsonPath("$.data.items[0].interests[-1:].userCount").value(0));
		// 숨긴 관심사(순서 999)가 있는 대분류에서도 숨긴 것 앞의 마지막 다음으로 붙는다
		long hiddenCategory = jdbcTemplate.queryForObject(
				"SELECT interest_category_id FROM interest WHERE code = 'other_language'", Long.class);
		int lastVisible = jdbcTemplate.queryForObject(
				"SELECT MAX(display_order) FROM interest WHERE interest_category_id = ? AND display_order < 999",
				Integer.class, hiddenCategory);
		send(post(INTERESTS), admin,
				Map.of("interestCategoryId", hiddenCategory, "code", "sign_language", "name", "수어"))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.data.displayOrder").value(lastVisible + 1));
	}

	@Test
	void 새_관심사의_코드나_이름이_겹치거나_대분류가_없거나_코드_모양이_틀리면_더할_수_없다() throws Exception {
		send(post(INTERESTS), admin, Map.of("interestCategoryId", 1, "code", "cafe_coffee", "name", "버블티"))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("INTEREST_CODE_DUPLICATED"));
		send(post(INTERESTS), admin, Map.of("interestCategoryId", 1, "code", "bubble_tea", "name", "카페"))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("INTEREST_NAME_DUPLICATED"));
		// 이름과 코드는 서로도 겹칠 수 없다
		send(post(INTERESTS), admin, Map.of("interestCategoryId", 1, "code", "bubble_tea", "name", "coffee"))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("INTEREST_NAME_DUPLICATED"));
		jdbcTemplate.update("UPDATE interest SET name = 'bubble_tea' WHERE code = 'dessert'");
		send(post(INTERESTS), admin, Map.of("interestCategoryId", 1, "code", "bubble_tea", "name", "버블티"))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("INTEREST_CODE_DUPLICATED"));
		jdbcTemplate.update("UPDATE interest SET name = '디저트' WHERE code = 'dessert'");
		send(post(INTERESTS), admin, Map.of("interestCategoryId", 999, "code", "bubble_tea", "name", "버블티"))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("INTEREST_CATEGORY_NOT_FOUND"));
		send(post(INTERESTS), admin, Map.of("interestCategoryId", 1, "code", "Bubble-Tea", "name", "버블티"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"))
				.andExpect(jsonPath("$.error.fields[0].field").value("code"));
		Map<String, Object> noCategory = new HashMap<>();
		noCategory.put("interestCategoryId", null);
		noCategory.put("code", "bubble_tea");
		noCategory.put("name", "버블티");
		send(post(INTERESTS), admin, noCategory)
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.fields[0].field").value("interestCategoryId"));

		assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM interest WHERE code = 'bubble_tea'", Long.class))
				.isZero();
	}

	@Test
	void 마이그레이션이_넣은_코드는_모두_다르고_앱의_코드와_같다() {
		// 199개 + 숨긴 기타언어 1개 + KAN-144 발라드 1개
		assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM interest", Long.class)).isEqualTo(201);
		assertThat(jdbcTemplate.queryForObject("SELECT COUNT(DISTINCT code) FROM interest", Long.class)).isEqualTo(201);
		// 이름으로 찾지 못해 id로 만든 코드가 없다
		assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM interest WHERE code LIKE 'interest\\_%'",
				Long.class)).isZero();
		assertThat(codeOf("맛집탐방")).isEqualTo("restaurant_tour");
		// 이름이 바뀐 관심사는 옛 코드를 그대로 쓴다(KAN-77 정한 것 11)
		assertThat(codeOf("카페")).isEqualTo("cafe_coffee");
		assertThat(codeOf("커피")).isEqualTo("coffee");
		assertThat(codeOf("헬스")).isEqualTo("fitness_yoga");
		assertThat(codeOf("기타언어")).isEqualTo("other_language");
		assertThat(codeOf("발라드")).isEqualTo("ballad");
	}

	private ResultActions send(MockHttpServletRequestBuilder request, Cookie caller, Map<String, Object> body)
			throws Exception {
		return mockMvc.perform(request.cookie(caller)
				.contentType(MediaType.APPLICATION_JSON)
				.content(jsonMapper.writeValueAsString(body)));
	}

	private String nameOf(long interestId) {
		steps.flush();
		return jdbcTemplate.queryForObject("SELECT name FROM interest WHERE id = ?", String.class, interestId);
	}

	private String codeOf(String name) {
		return jdbcTemplate.queryForObject("SELECT code FROM interest WHERE name = ?", String.class, name);
	}

}
