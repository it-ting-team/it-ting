package com.itting.burrow;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;

import com.itting.burrow.service.BurrowVisitCleanupJob;
import com.itting.support.Members;
import com.itting.support.Members.Member;
import com.itting.support.MutableClock;
import com.itting.support.MutableClockConfiguration;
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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

/**
 * 땅굴 방문 남기기({@code POST /api/v1/burrows/{burrowId}/visits})와 내 땅굴 오늘 방문자 수
 * ({@code GET /api/v1/me/burrow/today-visitors}), 방문 기록 정리 작업(KAN-141).
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import({ TestcontainersConfiguration.class, MutableClockConfiguration.class })
@Transactional
class BurrowVisitApiTests {

	private static final String VISITS = "/api/v1/burrows/{burrowId}/visits";
	private static final String COUNT = "/api/v1/me/burrow/today-visitors";
	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

	@Autowired
	MockMvc mockMvc;
	@Autowired
	JdbcTemplate jdbc;
	@Autowired
	TestUsers testUsers;
	@Autowired
	OnboardingSteps steps;
	@Autowired
	MutableClock clock;
	@Autowired
	BurrowVisitCleanupJob cleanupJob;
	@PersistenceContext
	EntityManager entityManager;

	private Members members;

	@BeforeEach
	void setUp() {
		clock.setNow(Instant.now().truncatedTo(ChronoUnit.SECONDS));
		steps.clearNicknameHolds();
		members = new Members(mockMvc, testUsers, steps, jdbc);
	}

	// POST /api/v1/burrows/{burrowId}/visits, GET /api/v1/me/burrow/today-visitors: 정상

	@Test
	void 방문을_남기면_주인의_오늘_수가_오르고_같은_사람은_하루에_한_번만_센다() throws Exception {
		Member owner = members.onboard("visit-owner@example.com", "방문주인");
		Member first = members.onboard("visit-first@example.com", "첫손님");
		Member second = members.onboard("visit-second@example.com", "둘째손님");

		assertCount(owner, 0);
		visit(first, owner.burrowId())
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.success").value(true))
				.andExpect(jsonPath("$.data").doesNotExist())
				.andExpect(jsonPath("$.error").doesNotExist());
		assertCount(owner, 1);

		visit(first, owner.burrowId()).andExpect(status().isOk());
		assertCount(owner, 1);

		visit(second, owner.burrowId()).andExpect(status().isOk());
		assertCount(owner, 2);
		assertThat(rows(owner.burrowId())).isEqualTo(2);
	}

	@Test
	void 내_땅굴에_남기면_성공하지만_세지_않는다() throws Exception {
		Member owner = members.onboard("visit-self@example.com", "혼자방문");

		visit(owner, owner.burrowId()).andExpect(status().isOk()).andExpect(jsonPath("$.success").value(true));

		assertCount(owner, 0);
		assertThat(rows(owner.burrowId())).isZero();
	}

	@Test
	void 수는_내_땅굴의_것만_준다() throws Exception {
		Member owner = members.onboard("visit-mine-owner@example.com", "내수주인");
		Member visitor = members.onboard("visit-mine-visitor@example.com", "내수손님");

		visit(visitor, owner.burrowId()).andExpect(status().isOk());

		// 방문자가 부르면 방문자 자신의 땅굴 수가 온다. 주소에 id가 없어 남의 수를 부를 방법이 없다.
		assertCount(owner, 1);
		assertCount(visitor, 0);
	}

	@Test
	void 한국_시간으로_날이_바뀌면_0부터_다시_센다() throws Exception {
		Member owner = members.onboard("visit-day-owner@example.com", "날바뀜주인");
		Member visitor = members.onboard("visit-day-visitor@example.com", "날바뀜손님");
		LocalDate today = LocalDate.now(SEOUL);
		clock.setNow(today.atTime(23, 59).atZone(SEOUL).toInstant());

		visit(visitor, owner.burrowId()).andExpect(status().isOk());
		assertCount(owner, 1);
		assertThat(jdbc.queryForObject("SELECT visited_on FROM burrow_visit WHERE burrow_id = ?", LocalDate.class,
				owner.burrowId())).isEqualTo(today);

		clock.advance(Duration.ofMinutes(1));
		assertCount(owner, 0);

		visit(visitor, owner.burrowId()).andExpect(status().isOk());
		assertCount(owner, 1);
		assertThat(rows(owner.burrowId())).isEqualTo(2);
	}

	@Test
	void 남의_땅굴_조회는_방문을_남기지_않는다() throws Exception {
		Member owner = members.onboard("visit-get-owner@example.com", "조회주인");
		Member visitor = members.onboard("visit-get-visitor@example.com", "조회손님");

		mockMvc.perform(get("/api/v1/users/{userId}/burrow", owner.userId()).cookie(visitor.session()))
				.andExpect(status().isOk());

		assertThat(rows(owner.burrowId())).isZero();
		assertCount(owner, 0);
	}

	// 실패

	@Test
	void 없는_땅굴이면_404이고_아무것도_남기지_않는다() throws Exception {
		Member visitor = members.onboard("visit-missing@example.com", "없는땅굴");

		visit(visitor, Long.MAX_VALUE)
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.success").value(false))
				.andExpect(jsonPath("$.error.code").value("BURROW_NOT_FOUND"));

		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM burrow_visit WHERE visitor_user_id = ?", Integer.class,
				visitor.userId())).isZero();
	}

	@Test
	void 주인이_탈퇴한_땅굴이면_404이다() throws Exception {
		Member owner = members.onboard("visit-gone-owner@example.com", "떠난주인");
		Member visitor = members.onboard("visit-gone-visitor@example.com", "남은손님");
		// 탈퇴는 땅굴 줄도 지우지만, 땅굴이 남아 있어도 주인이 탈퇴 상태면 없는 땅굴로 본다.
		entityManager.flush(); // 아래의 clear()가 온보딩에서 아직 쓰지 않은 변경을 버리지 않게
		testUsers.withdraw(owner.userId());

		visit(visitor, owner.burrowId())
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("BURROW_NOT_FOUND"));
		assertThat(rows(owner.burrowId())).isZero();
	}

	@Test
	void 로그인하지_않으면_둘_다_401이다() throws Exception {
		Member owner = members.onboard("visit-anon-owner@example.com", "익명주인");

		mockMvc.perform(post(VISITS, owner.burrowId()))
				.andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.error.code").value("UNAUTHENTICATED"));
		mockMvc.perform(get(COUNT))
				.andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.error.code").value("UNAUTHENTICATED"));
		assertThat(rows(owner.burrowId())).isZero();
	}

	@Test
	void 온보딩을_마치지_않았으면_둘_다_403이다() throws Exception {
		Member owner = members.onboard("visit-onb-owner@example.com", "온보딩주인");
		testUsers.createEmailUser("visit-onb@example.com", Members.PASSWORD);
		Cookie session = members.login("visit-onb@example.com");

		mockMvc.perform(post(VISITS, owner.burrowId()).cookie(session))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("ONBOARDING_INCOMPLETE"));
		mockMvc.perform(get(COUNT).cookie(session))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("ONBOARDING_INCOMPLETE"));
		assertThat(rows(owner.burrowId())).isZero();
	}

	@Test
	void 새_학기를_고르지_않았으면_둘_다_403이다() throws Exception {
		Member owner = members.onboard("visit-term-owner@example.com", "새학기주인");
		Member visitor = members.onboard("visit-term-visitor@example.com", "새학기손님");
		steps.openNewTerm();

		visit(visitor, owner.burrowId())
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("NEW_TERM_INCOMPLETE"));
		mockMvc.perform(get(COUNT).cookie(owner.session()))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("NEW_TERM_INCOMPLETE"));
		assertThat(rows(owner.burrowId())).isZero();
	}

	// 정리 작업

	@Test
	void 정리_작업은_오늘을_포함한_7일보다_앞선_줄만_지운다() throws Exception {
		Member owner = members.onboard("visit-clean-owner@example.com", "정리주인");
		Member visitor = members.onboard("visit-clean-visitor@example.com", "정리손님");
		LocalDate today = LocalDate.of(2026, 12, 11);
		clock.setNow(today.atTime(4, 50).atZone(SEOUL).toInstant());
		for (int daysAgo : new int[] { 0, 6, 7, 30 }) {
			insertRow(owner.burrowId(), visitor.userId(), today.minusDays(daysAgo));
		}

		assertThat(cleanupJob.deleteExpired()).isEqualTo(2);

		assertThat(jdbc.queryForList("SELECT visited_on FROM burrow_visit WHERE burrow_id = ? ORDER BY visited_on",
				LocalDate.class, owner.burrowId())).containsExactly(today.minusDays(6), today);
	}

	private ResultActions visit(Member visitor, long burrowId) throws Exception {
		return mockMvc.perform(post(VISITS, burrowId).cookie(visitor.session()));
	}

	private void assertCount(Member owner, long expected) throws Exception {
		mockMvc.perform(get(COUNT).cookie(owner.session()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.success").value(true))
				.andExpect(jsonPath("$.data.count").value(expected))
				.andExpect(jsonPath("$.error").doesNotExist());
	}

	private int rows(long burrowId) {
		return jdbc.queryForObject("SELECT COUNT(*) FROM burrow_visit WHERE burrow_id = ?", Integer.class, burrowId);
	}

	private void insertRow(long burrowId, long visitorId, LocalDate visitedOn) {
		jdbc.update("""
				INSERT INTO burrow_visit (burrow_id, visited_on, visitor_user_id, created_at) VALUES (?, ?, ?, ?)
				""", burrowId, visitedOn, visitorId, LocalDateTime.ofInstant(clock.instant(), ZoneOffset.UTC));
	}

}
