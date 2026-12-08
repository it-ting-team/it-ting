package com.itting.dashboard;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.UUID;

import com.itting.support.Members;
import com.itting.support.OnboardingSteps;
import com.itting.support.TestUsers;
import com.itting.support.TestcontainersConfiguration;
import com.itting.user.repository.UserVisitRepository;
import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/**
 * 관리자 현황({@code GET /api/v1/admin/dashboard})과 접속한 날 기록.
 * 다른 테스트가 남긴 계정이 있을 수 있어, 숫자는 계정을 만들기 전과 뒤의 차이로 본다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
class DashboardAdminApiTests {

	static final String DASHBOARD = "/api/v1/admin/dashboard";

	static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

	@Autowired
	MockMvc mockMvc;

	@Autowired
	TestUsers testUsers;

	@Autowired
	OnboardingSteps onboardingSteps;

	@Autowired
	JdbcTemplate jdbcTemplate;

	@Autowired
	UserVisitRepository userVisitRepository;

	Members members;

	Cookie admin;

	long adminId;

	@BeforeEach
	void setUp() throws Exception {
		members = new Members(mockMvc, testUsers, onboardingSteps, jdbcTemplate);
		String email = newEmail();
		adminId = members.onboard(email, "관리자두더지").userId();
		testUsers.makeAdmin(adminId);
		admin = members.login(email);
	}

	@Test
	void 가입자와_방문자와_캠퍼스_기수별_수를_준다_관리자와_탈퇴한_계정은_뺀다() throws Exception {
		LocalDate today = LocalDate.now(SEOUL);
		LocalDate monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
		String before = dashboard();

		long a = members.onboard(newEmail(), "현황두더지A").userId();
		long b = members.onboard(newEmail(), "현황두더지B").userId();
		long gone = members.onboard(newEmail(), "현황두더지C").userId();
		testUsers.withdraw(gone);
		// 어제 가입한 계정은 오늘 가입 수에 들지 않는다
		long old = members.onboard(newEmail(), "현황두더지D").userId();
		jdbcTemplate.update("UPDATE `user` SET created_at = created_at - INTERVAL 2 DAY WHERE id = ?", old);
		// 접속한 날을 정해 둔다: a는 오늘, b는 이번 주 월요일, old는 지난주, 관리자는 오늘
		jdbcTemplate.update("DELETE FROM user_visit WHERE user_id IN (?, ?, ?, ?, ?)", a, b, gone, old, adminId);
		userVisitRepository.saveIfAbsent(a, today, Instant.now());
		userVisitRepository.saveIfAbsent(b, monday, Instant.now());
		userVisitRepository.saveIfAbsent(old, monday.minusDays(1), Instant.now());
		userVisitRepository.saveIfAbsent(adminId, today, Instant.now());

		String after = dashboard();

		assertThat(diff(before, after, "$.data.totalUsers")).isEqualTo(3);
		assertThat(diff(before, after, "$.data.newUsersToday")).isEqualTo(2);
		assertThat(diff(before, after, "$.data.visitorsToday")).isEqualTo(monday.equals(today) ? 2 : 1);
		assertThat(diff(before, after, "$.data.visitorsThisWeek")).isEqualTo(2);
		// 테스트 계정은 15기 · 서울이다
		assertThat(diff(before, after, "$.data.campuses[?(@.name == '서울')].userCount")).isEqualTo(3);
		assertThat(diff(before, after, "$.data.generations[?(@.generation == 15)].userCount")).isEqualTo(3);
		// 사람이 없는 캠퍼스 · 기수도 0으로 온다
		List<String> campuses = JsonPath.read(after, "$.data.campuses[*].name");
		assertThat(campuses).hasSize(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM campus WHERE deleted_at IS NULL",
				Integer.class));
		List<Integer> generations = JsonPath.read(after, "$.data.generations[*].generation");
		assertThat(generations).hasSize(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM generation", Integer.class))
			.isSortedAccordingTo((x, y) -> y - x);
	}

	@Test
	void 처리_안_된_신고_대상_수는_신고_처리_목록의_수와_같다() throws Exception {
		String targets = mockMvc.perform(get("/api/v1/admin/report-targets").param("status", "OPEN").cookie(admin))
				.andExpect(status().isOk())
				.andReturn().getResponse().getContentAsString();

		assertThat(number(dashboard(), "$.data.openReportTargets")).isEqualTo(number(targets, "$.data.totalItems"));
	}

	@Test
	void 관리자가_아니면_403_FORBIDDEN이고_로그인하지_않았으면_401이다() throws Exception {
		Cookie user = members.onboard(newEmail(), "일반두더지").session();

		mockMvc.perform(get(DASHBOARD).cookie(user))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
		mockMvc.perform(get(DASHBOARD)).andExpect(status().isUnauthorized());
	}

	@Test
	void 로그인한_계정이_API를_부르면_그_날의_접속이_한_줄만_남는다() throws Exception {
		String email = newEmail();
		long userId = testUsers.createEmailUser(email, Members.PASSWORD);
		assertThat(visits(userId)).isZero();
		// 로그인 요청은 아직 로그인하지 않은 요청이라 남기지 않는다
		Cookie session = members.login(email);
		assertThat(visits(userId)).isZero();
		mockMvc.perform(get("/api/v1/terms")).andExpect(status().isUnauthorized());
		assertThat(visits(userId)).isZero();

		mockMvc.perform(get("/api/v1/terms").cookie(session)).andExpect(status().isOk());
		mockMvc.perform(get("/api/v1/terms").cookie(session)).andExpect(status().isOk());

		assertThat(visits(userId)).isEqualTo(1);
		assertThat(jdbcTemplate.queryForObject("SELECT visited_on FROM user_visit WHERE user_id = ?", LocalDate.class,
				userId)).isEqualTo(LocalDate.now(SEOUL));
	}

	@Test
	void 접속은_계정과_날마다_한_줄이다() {
		long userId = testUsers.createEmailUser(newEmail(), Members.PASSWORD);
		LocalDate day = LocalDate.of(2026, 12, 1);

		userVisitRepository.saveIfAbsent(userId, day, Instant.now());
		userVisitRepository.saveIfAbsent(userId, day, Instant.now());
		userVisitRepository.saveIfAbsent(userId, day.plusDays(1), Instant.now());

		assertThat(visits(userId)).isEqualTo(2);
		assertThat(userVisitRepository.countVisitors(day, day)).isEqualTo(1);
	}

	private String dashboard() throws Exception {
		return mockMvc.perform(get(DASHBOARD).cookie(admin))
				.andExpect(status().isOk())
				.andReturn().getResponse().getContentAsString();
	}

	private long visits(long userId) {
		return jdbcTemplate.queryForObject("SELECT COUNT(*) FROM user_visit WHERE user_id = ?", Long.class, userId);
	}

	private static long diff(String before, String after, String path) {
		return number(after, path) - number(before, path);
	}

	/** 숫자 하나. 조건으로 고른 경로는 목록으로 오므로 첫 값을 쓴다. */
	private static long number(String json, String path) {
		Object value = JsonPath.read(json, path);
		if (value instanceof List<?> list) {
			value = list.get(0);
		}
		return ((Number) value).longValue();
	}

	private static String newEmail() {
		return "dash-" + UUID.randomUUID() + "@example.com";
	}

}
