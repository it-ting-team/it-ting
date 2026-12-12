package com.itting.burrow;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.itting.support.Members;
import com.itting.support.Members.Member;
import com.itting.support.OnboardingSteps;
import com.itting.support.TestUsers;
import com.itting.support.TestcontainersConfiguration;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

/**
 * {@code PATCH /api/v1/me/burrow}와, 저장한 벽지를 주는 {@code GET /api/v1/me/burrow} ·
 * {@code GET /api/v1/users/{userId}/burrow}(KAN-161).
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
class BurrowWallpaperApiTests {

	private static final String MY_BURROW = "/api/v1/me/burrow";

	private static final String VISIT = "/api/v1/users/{userId}/burrow";

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbcTemplate;

	@Autowired
	TestUsers testUsers;

	@Autowired
	OnboardingSteps steps;

	/** 테스트 트랜잭션 안에서는 API가 커밋하지 않으므로, SQL로 확인하기 전에 JPA가 미뤄 둔 변경을 DB에 쓴다. */
	@PersistenceContext
	EntityManager entityManager;

	Members members;

	@BeforeEach
	void setUp() {
		steps.clearNicknameHolds();
		members = new Members(mockMvc, testUsers, steps, jdbcTemplate);
	}

	@Test
	void 벽지를_고르지_않은_계정은_내_땅굴과_남이_보는_땅굴에서_wallpaper가_null이다() throws Exception {
		Member mole = members.onboard("mole@example.com", "두더지왕");
		Member visitor = members.onboard("visitor@example.com", "새벽산책");

		mockMvc.perform(get(MY_BURROW).cookie(mole.session()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.wallpaper").isEmpty());
		mockMvc.perform(get(VISIT, mole.userId()).cookie(visitor.session()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.wallpaper").isEmpty());
		assertThat(wallpaperOf(mole)).isNull();
	}

	@Test
	void 벽지를_저장하면_200과_저장한_값을_주고_바꾼_시각을_새로_쓴다() throws Exception {
		Member mole = members.onboard("mole@example.com", "두더지왕");
		entityManager.flush();
		entityManager.clear();
		jdbcTemplate.update("UPDATE burrow SET updated_at = '2026-01-01 00:00:00' WHERE id = ?", mole.burrowId());

		changeWallpaper(mole.session(), """
				{ "wallpaper": "WALLPAPER_02_STARS" }
				""")
				.andExpect(status().isOk())
				.andExpect(content().json("""
						{
						  "success": true,
						  "data": { "wallpaper": "WALLPAPER_02_STARS" },
						  "error": null
						}
						""", JsonCompareMode.STRICT));
		entityManager.flush();

		assertThat(wallpaperOf(mole)).isEqualTo("WALLPAPER_02_STARS");
		assertThat(jdbcTemplate.queryForObject(
				"SELECT COUNT(*) FROM burrow WHERE id = ? AND updated_at > '2026-06-01 00:00:00'", Integer.class,
				mole.burrowId())).isEqualTo(1);
		mockMvc.perform(get(MY_BURROW).cookie(mole.session()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.wallpaper").value("WALLPAPER_02_STARS"));
	}

	@Test
	void 같은_벽지를_다시_저장해도_200이다() throws Exception {
		Member mole = members.onboard("mole@example.com", "두더지왕");
		String body = """
				{ "wallpaper": "WALLPAPER_07_FOREST" }
				""";

		changeWallpaper(mole.session(), body).andExpect(status().isOk());
		changeWallpaper(mole.session(), body)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.wallpaper").value("WALLPAPER_07_FOREST"));
		entityManager.flush();

		assertThat(wallpaperOf(mole)).isEqualTo("WALLPAPER_07_FOREST");
	}

	@Test
	void null을_저장하면_고른_벽지를_비운다() throws Exception {
		Member mole = members.onboard("mole@example.com", "두더지왕");
		changeWallpaper(mole.session(), """
				{ "wallpaper": "WALLPAPER_05_CHECK" }
				""").andExpect(status().isOk());

		changeWallpaper(mole.session(), """
				{ "wallpaper": null }
				""")
				.andExpect(status().isOk())
				.andExpect(content().json("""
						{
						  "success": true,
						  "data": { "wallpaper": null },
						  "error": null
						}
						""", JsonCompareMode.STRICT));
		entityManager.flush();

		assertThat(wallpaperOf(mole)).isNull();
		mockMvc.perform(get(MY_BURROW).cookie(mole.session()))
				.andExpect(jsonPath("$.data.wallpaper").isEmpty());
	}

	@Test
	void 주인이_저장한_벽지를_방문자가_받고_방문자의_땅굴은_바뀌지_않는다() throws Exception {
		Member owner = members.onboard("owner@example.com", "두더지왕");
		Member visitor = members.onboard("visitor@example.com", "새벽산책");

		changeWallpaper(owner.session(), """
				{ "wallpaper": "WALLPAPER_08_STRIPE" }
				""").andExpect(status().isOk());
		entityManager.flush();

		mockMvc.perform(get(VISIT, owner.userId()).cookie(visitor.session()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.isMine").value(false))
				.andExpect(jsonPath("$.data.wallpaper").value("WALLPAPER_08_STRIPE"));
		mockMvc.perform(get(VISIT, owner.userId()).cookie(owner.session()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.isMine").value(true))
				.andExpect(jsonPath("$.data.wallpaper").value("WALLPAPER_08_STRIPE"));
		mockMvc.perform(get(MY_BURROW).cookie(visitor.session()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.wallpaper").isEmpty());
		assertThat(wallpaperOf(owner)).isEqualTo("WALLPAPER_08_STRIPE");
		assertThat(wallpaperOf(visitor)).isNull();
	}

	@Test
	void wallpaper_키가_빠지면_400과_fields를_주고_저장하지_않는다() throws Exception {
		Member mole = members.onboard("mole@example.com", "두더지왕");
		changeWallpaper(mole.session(), """
				{ "wallpaper": "WALLPAPER_03_FLOWER" }
				""").andExpect(status().isOk());

		changeWallpaper(mole.session(), "{}")
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.success").value(false))
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"))
				.andExpect(jsonPath("$.error.fields[*].field").value(contains("wallpaper")));
		entityManager.flush();

		assertThat(wallpaperOf(mole)).isEqualTo("WALLPAPER_03_FLOWER");
	}

	@Test
	void 벽지_코드의_모양이_틀리면_400과_fields를_준다() throws Exception {
		Member mole = members.onboard("mole@example.com", "두더지왕");

		for (String wrong : new String[] { "wallpaper_02_stars", "WALLPAPER-02", "", "A".repeat(31) }) {
			changeWallpaper(mole.session(), "{ \"wallpaper\": \"%s\" }".formatted(wrong))
					.andExpect(status().isBadRequest())
					.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"))
					.andExpect(jsonPath("$.error.fields[*].field").value(contains("wallpaper")))
					.andExpect(jsonPath("$.error.fields[0].message").value("영어 대문자, 숫자, 밑줄로 30자 이하여야 합니다."));
		}
		entityManager.flush();

		assertThat(wallpaperOf(mole)).isNull();
	}

	@Test
	void 모양만_맞으면_목록에_없는_코드도_저장한다() throws Exception {
		Member mole = members.onboard("mole@example.com", "두더지왕");

		changeWallpaper(mole.session(), "{ \"wallpaper\": \"%s\" }".formatted("A".repeat(30)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.wallpaper").value("A".repeat(30)));
	}

	@Test
	void 로그인하지_않으면_401이다() throws Exception {
		mockMvc.perform(patch(MY_BURROW)
						.contentType(MediaType.APPLICATION_JSON)
						.content("""
								{ "wallpaper": "WALLPAPER_02_STARS" }
								"""))
				.andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.error.code").value("UNAUTHENTICATED"));
	}

	@Test
	void 온보딩을_마치지_않았으면_403이다() throws Exception {
		testUsers.createEmailUser("mole@example.com", Members.PASSWORD);

		changeWallpaper(members.login("mole@example.com"), """
				{ "wallpaper": "WALLPAPER_02_STARS" }
				""")
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("ONBOARDING_INCOMPLETE"));
	}

	@Test
	void 새_학기를_고르지_않았으면_403이고_저장하지_않는다() throws Exception {
		Member mole = members.onboard("mole@example.com", "두더지왕");
		steps.openNewTerm();

		changeWallpaper(mole.session(), """
				{ "wallpaper": "WALLPAPER_02_STARS" }
				""")
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("NEW_TERM_INCOMPLETE"));
		entityManager.flush();

		assertThat(wallpaperOf(mole)).isNull();
	}

	private String wallpaperOf(Member member) {
		return jdbcTemplate.queryForObject("SELECT wallpaper FROM burrow WHERE id = ?", String.class,
				member.burrowId());
	}

	private ResultActions changeWallpaper(Cookie session, String body) throws Exception {
		return mockMvc.perform(patch(MY_BURROW)
				.cookie(session)
				.contentType(MediaType.APPLICATION_JSON)
				.content(body));
	}

}
