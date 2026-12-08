package com.itting.term;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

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
import org.springframework.transaction.annotation.Transactional;

/**
 * 관리자의 새 학기 열기({@code POST /api/v1/admin/terms}). 테스트 DB의 지금 학기는 2026 하반기다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
class TermAdminApiTests {

	static final String TERMS = "/api/v1/admin/terms";

	@Autowired
	MockMvc mockMvc;

	@Autowired
	TestUsers testUsers;

	@Autowired
	OnboardingSteps onboardingSteps;

	@Autowired
	JdbcTemplate jdbcTemplate;

	Members members;

	/** 땅굴이 없는 관리자. 새 학기가 열려도 캠퍼스 · 층을 고를 일이 없어 관리자 API를 계속 부를 수 있다. */
	Cookie admin;

	@BeforeEach
	void setUp() throws Exception {
		members = new Members(mockMvc, testUsers, onboardingSteps, jdbcTemplate);
		String email = newEmail();
		long adminId = testUsers.createEmailUser(email, Members.PASSWORD);
		testUsers.markOnboarded(adminId);
		testUsers.makeAdmin(adminId);
		admin = members.login(email);
	}

	@Test
	void 다음_학기를_열면_이번_학기가_바뀌고_땅굴이_있는_사용자는_새_학기를_골라야_한다() throws Exception {
		Cookie user = members.onboard(newEmail(), "학기두더지").session();
		mockMvc.perform(get("/api/v1/me/burrow").cookie(user)).andExpect(status().isOk());

		open(admin, 2027, 1)
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.data.year").value(2027))
				.andExpect(jsonPath("$.data.half").value(1))
				.andExpect(jsonPath("$.data.isCurrent").value(true));

		mockMvc.perform(get("/api/v1/terms").cookie(user))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.items[0].year").value(2027))
				.andExpect(jsonPath("$.data.items[0].half").value(1))
				.andExpect(jsonPath("$.data.items[0].isCurrent").value(true))
				.andExpect(jsonPath("$.data.items[1].year").value(2026))
				.andExpect(jsonPath("$.data.items[1].isCurrent").value(false));
		mockMvc.perform(get("/api/v1/me/burrow").cookie(user))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("NEW_TERM_INCOMPLETE"));
	}

	@Test
	void 같은_학기를_두_번_열_수_없고_다음_학기가_아니면_409_TERM_NOT_NEXT다() throws Exception {
		// 한 학기를 건너뛴 값
		open(admin, 2027, 2)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("TERM_NOT_NEXT"));
		// 지금 학기
		open(admin, 2026, 2).andExpect(status().isConflict());

		open(admin, 2027, 1).andExpect(status().isCreated());
		// 같은 요청이 한 번 더 온 경우(두 번 누름, 다른 관리자가 먼저 엶)
		open(admin, 2027, 1)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("TERM_NOT_NEXT"));
		assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM term WHERE year = 2027", Long.class)).isEqualTo(1);

		// 그다음 학기는 열 수 있다
		open(admin, 2027, 2).andExpect(status().isCreated()).andExpect(jsonPath("$.data.half").value(2));
	}

	@Test
	void 앞으로_열리게_넣어_둔_학기와_겹치면_409다() throws Exception {
		jdbcTemplate.update("""
				INSERT INTO term (year, half, opened_at, created_at, updated_at)
				VALUES (2027, 1, UTC_TIMESTAMP(6) + INTERVAL 30 DAY, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6))
				""");

		open(admin, 2027, 1)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("TERM_NOT_NEXT"));
	}

	@Test
	void 값이_틀리면_400_INVALID_INPUT이다() throws Exception {
		open(admin, 2027, 3)
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"))
				.andExpect(jsonPath("$.error.fields[0].field").value("half"));
		mockMvc.perform(post(TERMS).cookie(admin).contentType(MediaType.APPLICATION_JSON).content("{}"))
				.andExpect(status().isBadRequest());
	}

	@Test
	void 관리자가_아니면_403_FORBIDDEN이고_로그인하지_않았으면_401이다() throws Exception {
		Cookie user = members.onboard(newEmail(), "일반두더지").session();

		open(user, 2027, 1)
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
		mockMvc.perform(post(TERMS).contentType(MediaType.APPLICATION_JSON).content(body(2027, 1)))
				.andExpect(status().isUnauthorized());
		assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM term WHERE year = 2027", Long.class)).isZero();
	}

	@Test
	void 땅굴이_있는_관리자는_학기를_연_뒤_새_학기를_고르기_전까지_관리자_API가_막힌다() throws Exception {
		String email = newEmail();
		long id = members.onboard(email, "관리자두더지").userId();
		testUsers.makeAdmin(id);
		Cookie burrowAdmin = members.login(email);

		open(burrowAdmin, 2027, 1).andExpect(status().isCreated());
		open(burrowAdmin, 2027, 2)
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("NEW_TERM_INCOMPLETE"));
	}

	private ResultActions open(Cookie session, int year, int half) throws Exception {
		return mockMvc.perform(post(TERMS).cookie(session).contentType(MediaType.APPLICATION_JSON)
				.content(body(year, half)));
	}

	private static String body(int year, int half) {
		return """
				{ "year": %d, "half": %d }
				""".formatted(year, half);
	}

	private static String newEmail() {
		return "term-" + UUID.randomUUID() + "@example.com";
	}

}
