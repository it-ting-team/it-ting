package com.itting.question;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.HashMap;
import java.util.Map;

import com.itting.support.CommunitySteps;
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
 * 관리자의 자기소개 질문: {@code POST /api/v1/admin/intro-questions},
 * {@code PUT /api/v1/admin/intro-questions/{introQuestionId}}.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
class IntroQuestionAdminApiTests {

	static final String QUESTIONS = "/api/v1/admin/intro-questions";

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbcTemplate;

	@Autowired
	CommunitySteps steps;

	@Autowired
	TestUsers testUsers;

	@Autowired
	JsonMapper jsonMapper;

	Cookie admin;

	Cookie memberSession;

	@BeforeEach
	void setUp() throws Exception {
		long adminId = steps.createMember("admin@example.com", "운영두더지");
		testUsers.makeAdmin(adminId);
		admin = steps.login(mockMvc, "admin@example.com");
		steps.createMember("member@example.com", "두더지왕");
		memberSession = steps.login(mockMvc, "member@example.com");
	}

	@Test
	void 관리자가_아니면_403이다() throws Exception {
		long before = count();

		send(post(QUESTIONS), memberSession, body("TMI", null, "요즘 빠진 것은?"))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
		send(put(QUESTIONS + "/1"), memberSession, body("TMI", null, "요즘 빠진 것은?"))
				.andExpect(status().isForbidden());

		assertThat(count()).isEqualTo(before);
	}

	@Test
	void 관심사_질문과_TMI_질문을_더하면_목록에_보인다() throws Exception {
		long interest = id(send(post(QUESTIONS), admin, body("INTEREST", 2L, "  가장 좋아하는 운동은?  "))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.data.type").value("INTEREST"))
				.andExpect(jsonPath("$.data.interestCategoryId").value(2))
				.andExpect(jsonPath("$.data.content").value("가장 좋아하는 운동은?")));
		long tmi = id(send(post(QUESTIONS), admin, body("TMI", null, "잠들기 전에 꼭 하는 일은?"))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.data.type").value("TMI"))
				.andExpect(jsonPath("$.data.interestCategoryId").value(nullValue())));

		mockMvc.perform(get("/api/v1/intro-questions").param("type", "INTEREST").cookie(memberSession))
				.andExpect(jsonPath("$.data.items[-1:].id").value(Math.toIntExact(interest)))
				.andExpect(jsonPath("$.data.items[-1:].content").value("가장 좋아하는 운동은?"));
		mockMvc.perform(get("/api/v1/intro-questions").param("type", "TMI").cookie(memberSession))
				.andExpect(jsonPath("$.data.items[-1:].id").value(Math.toIntExact(tmi)));
	}

	@Test
	void 종류와_대분류의_짝이_맞지_않거나_문구가_틀리거나_없는_대분류면_더할_수_없다() throws Exception {
		long before = count();

		send(post(QUESTIONS), admin, body("INTEREST", null, "가장 좋아하는 운동은?"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"))
				.andExpect(jsonPath("$.error.fields[0].field").value("interestCategoryId"));
		send(post(QUESTIONS), admin, body("TMI", 2L, "잠들기 전에 꼭 하는 일은?"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.fields[0].field").value("interestCategoryId"));
		send(post(QUESTIONS), admin, body("TMI", null, " "))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.fields[0].field").value("content"));
		send(post(QUESTIONS), admin, body("TMI", null, "가".repeat(101)))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.fields[0].field").value("content"));
		send(post(QUESTIONS), admin, body("QUIZ", null, "문구"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"));
		send(post(QUESTIONS), admin, body("INTEREST", 999L, "가장 좋아하는 운동은?"))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("INTEREST_CATEGORY_NOT_FOUND"));

		assertThat(count()).isEqualTo(before);
	}

	@Test
	void 고치면_문구와_종류와_대분류가_바뀐다() throws Exception {
		long questionId = id(send(post(QUESTIONS), admin, body("INTEREST", 2L, "가장 좋아하는 운동은?"))
				.andExpect(status().isCreated()));

		send(put(QUESTIONS + "/" + questionId), admin, body("INTEREST", 3L, "요즘 본 전시는?"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.id").value(questionId))
				.andExpect(jsonPath("$.data.interestCategoryId").value(3))
				.andExpect(jsonPath("$.data.content").value("요즘 본 전시는?"));
		send(put(QUESTIONS + "/" + questionId), admin, body("TMI", null, "요즘 빠진 것은?"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.type").value("TMI"))
				.andExpect(jsonPath("$.data.interestCategoryId").value(nullValue()));

		steps.flush();
		assertThat(jdbcTemplate.queryForMap(
				"SELECT type, interest_category_id, content FROM intro_question WHERE id = ?", questionId))
				.containsEntry("type", "TMI")
				.containsEntry("interest_category_id", null)
				.containsEntry("content", "요즘 빠진 것은?");
	}

	@Test
	void 없는_질문이거나_짝이_맞지_않으면_고칠_수_없다() throws Exception {
		long questionId = id(send(post(QUESTIONS), admin, body("TMI", null, "요즘 빠진 것은?"))
				.andExpect(status().isCreated()));

		send(put(QUESTIONS + "/999999"), admin, body("TMI", null, "없는 질문"))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("INTRO_QUESTION_NOT_FOUND"));
		send(put(QUESTIONS + "/" + questionId), admin, body("INTEREST", null, "대분류가 없는 관심사 질문"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.fields[0].field").value("interestCategoryId"));
		send(put(QUESTIONS + "/" + questionId), admin, body("INTEREST", 999L, "없는 대분류"))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("INTEREST_CATEGORY_NOT_FOUND"));

		steps.flush();
		assertThat(jdbcTemplate.queryForObject("SELECT content FROM intro_question WHERE id = ?", String.class,
				questionId)).isEqualTo("요즘 빠진 것은?");
	}

	private static Map<String, Object> body(String type, Long interestCategoryId, String content) {
		Map<String, Object> body = new HashMap<>();
		body.put("type", type);
		body.put("interestCategoryId", interestCategoryId);
		body.put("content", content);
		return body;
	}

	private ResultActions send(MockHttpServletRequestBuilder request, Cookie caller, Map<String, Object> body)
			throws Exception {
		return mockMvc.perform(request.cookie(caller)
				.contentType(MediaType.APPLICATION_JSON)
				.content(jsonMapper.writeValueAsString(body)));
	}

	private long id(ResultActions result) throws Exception {
		return jsonMapper.readTree(result.andReturn().getResponse().getContentAsString()).at("/data/id").asLong();
	}

	private long count() {
		steps.flush();
		return jdbcTemplate.queryForObject("SELECT COUNT(*) FROM intro_question", Long.class);
	}

}
