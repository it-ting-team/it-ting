package com.itting.generation;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.itting.support.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/**
 * {@code GET /api/v1/generations}. 기수는 DB의 {@code generation}에서 온다.
 * 테스트 DB에는 15 ~ 21이 켜진 채로 있다({@link TestcontainersConfiguration#generationSeeder}).
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
class GenerationApiTests {

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbcTemplate;

	@Test
	void 로그인_없이_등록된_기수를_큰_것부터_주고_꺼진_기수는_canVerify가_false다() throws Exception {
		jdbcTemplate.update("DELETE FROM mattermost_webhook");
		jdbcTemplate.update("DELETE FROM generation WHERE number NOT IN (15, 16)");
		jdbcTemplate.update("UPDATE generation SET verification_enabled_at = NULL WHERE number = 15");

		mockMvc.perform(get("/api/v1/generations"))
				.andExpect(status().isOk())
				.andExpect(content().json("""
						{
						  "success": true,
						  "data": {
						    "items": [
						      { "generation": 16, "canVerify": true },
						      { "generation": 15, "canVerify": false }
						    ]
						  },
						  "error": null
						}
						""", JsonCompareMode.STRICT));
	}

	@Test
	void 기수가_없으면_빈_목록을_준다() throws Exception {
		jdbcTemplate.update("DELETE FROM mattermost_webhook");
		jdbcTemplate.update("DELETE FROM generation");

		mockMvc.perform(get("/api/v1/generations"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.items").isEmpty());
	}

	@Test
	void 조회_말고_다른_메서드는_405_METHOD_NOT_ALLOWED다() throws Exception {
		mockMvc.perform(post("/api/v1/generations"))
				.andExpect(status().isMethodNotAllowed())
				.andExpect(jsonPath("$.error.code").value("METHOD_NOT_ALLOWED"));
	}

}
