package com.itting.dashboard;

import static com.itting.support.SignupSteps.newEmail;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import com.itting.dashboard.domain.WeeklyMetricValue;
import com.itting.dashboard.repository.WeeklyMetricQueryRepository;
import com.itting.support.Members;
import com.itting.support.OnboardingSteps;
import com.itting.support.TestUsers;
import com.itting.support.TestcontainersConfiguration;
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
 * 주간 지표의 집계와 관리자 API({@code /api/v1/admin/weekly-metrics}).
 * 세는 법은 다른 테스트의 계정과 섞이지 않게 오래전의 한 주(2025-03-03 ~ 09)에 자료를 넣어 본다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
class WeeklyMetricApiTests {

	static final String METRICS = "/api/v1/admin/weekly-metrics";

	static final LocalDate WEEK = LocalDate.of(2025, 3, 3);

	/** 모든 관찰 기간이 끝난 뒤. */
	static final Instant LATER = Instant.parse("2025-04-15T00:00:00Z");

	static final String V1 = "11111111-1111-4111-8111-111111111111";

	static final String V2 = "22222222-2222-4222-8222-222222222222";

	static final String V3 = "33333333-3333-4333-8333-333333333333";

	@Autowired
	MockMvc mockMvc;

	@Autowired
	TestUsers testUsers;

	@Autowired
	OnboardingSteps onboardingSteps;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	WeeklyMetricQueryRepository queryRepository;

	Members members;

	@BeforeEach
	void setUp() {
		members = new Members(mockMvc, testUsers, onboardingSteps, jdbc);
		// 실제 서버를 띄우는 다른 테스트가 그 주에 남긴 줄이 없게 한다. 이 테스트의 트랜잭션과 함께 되돌려진다.
		jdbc.update("DELETE FROM activity_event WHERE created_at < '2025-06-01'");
		jdbc.update("DELETE FROM user_visit WHERE visited_on < '2025-06-01'");
	}

	@Test
	void 활성_사용자와_재방문과_잔존을_세고_관리자는_뺀다() {
		long a = user("2025-03-04 03:00:00", "2025-03-05 03:00:00");
		long b = user("2025-03-05 03:00:00", null);
		long admin = user("2025-03-04 03:00:00", "2025-03-04 04:00:00");
		testUsers.makeAdmin(admin);
		visit(a, "2025-03-03", "2025-03-04", "2025-03-12");
		visit(b, "2025-03-06", "2025-03-20");
		visit(admin, "2025-03-03", "2025-03-04");

		Map<String, WeeklyMetricValue> m = calculate();

		assertThat(m.get("active_users").numerator()).isEqualTo(2);
		assertThat(m.get("dau_avg").value()).isEqualByComparingTo(new BigDecimal("0.43"));
		assertThat(m.get("signups").numerator()).isEqualTo(2);
		assertRatio(m.get("onboarded_7d"), 1, 2);
		assertThat(m.get("usage_days_1").numerator()).isEqualTo(1);
		assertThat(m.get("usage_days_2_3").numerator()).isEqualTo(1);
		assertThat(m.get("usage_days_4plus").numerator()).isZero();
		assertThat(m.get("active_new").numerator()).isEqualTo(2);
		assertThat(m.get("active_returning").numerator()).isZero();
		// a는 다음 날 다시 왔고, b는 14일 뒤에야 왔다(7일 안 재방문 없음)
		assertRatio(m.get("revisit_d1"), 1, 2);
		assertRatio(m.get("revisit_d2_3"), 0, 2);
		assertRatio(m.get("revisit_none"), 1, 2);
		assertRatio(m.get("retention_w2"), 1, 2);
		assertRatio(m.get("retention_w3"), 1, 2);
		assertRatio(m.get("retention_w4"), 0, 2);
		// 최근 30일 활성 사용자는 접속 기록을 모은 지 30일이 안 돼 집계 중이다
		assertThat(m.get("mau").complete()).isFalse();
		assertThat(m.values()).filteredOn(value -> !value.metric().equals("mau"))
			.allSatisfy(value -> assertThat(value.complete()).as(value.metric()).isTrue());
	}

	@Test
	void 그_다음_주에는_지난주에도_온_계정과_쉬었다_돌아온_계정을_가른다() {
		long a = user("2025-02-01 03:00:00", null);
		long b = user("2025-02-01 03:00:00", null);
		long c = user("2025-03-11 03:00:00", null);
		visit(a, "2025-03-04", "2025-03-11");
		visit(b, "2025-02-20", "2025-03-12");
		visit(c, "2025-03-11");

		Map<String, WeeklyMetricValue> m = byName(queryRepository.calculate(WEEK.plusWeeks(1), LATER));

		assertThat(m.get("active_new").numerator()).isEqualTo(1);
		assertThat(m.get("active_returning").numerator()).isEqualTo(1);
		assertThat(m.get("active_resurrected").numerator()).isEqualTo(1);
	}

	@Test
	void 로그인과_가입_단계는_방문_흐름으로_세고_버튼은_노출과_클릭을_센다() {
		long a = user("2025-01-01 03:00:00", null);
		event("SCREEN_VIEW", null, V1, "/login", null, "2025-03-04 03:00:00");
		event("SCREEN_VIEW", null, V2, "/login", null, "2025-03-04 03:00:00");
		event("LOGIN_FAILURE", null, V1, "EMAIL", null, "2025-03-04 03:01:00");
		event("LOGIN_SUCCESS", a, V1, "EMAIL", null, "2025-03-04 03:02:00");
		event("EMAIL_CODE_SENT", null, V3, null, null, "2025-03-04 03:00:00");
		event("EMAIL_CODE_SENT", null, V3, null, null, "2025-03-04 03:03:00");
		event("EMAIL_CODE_MISMATCH", null, V3, null, null, "2025-03-04 03:04:00");
		event("MAIL_SENT", null, V3, "VERIFICATION", null, "2025-03-04 03:00:00");
		event("MAIL_SENT", null, V3, "VERIFICATION", null, "2025-03-04 03:03:00");
		event("MAIL_SENT", null, null, "PASSWORD_RESET", null, "2025-03-05 03:00:00");
		event("IMPRESSION", null, V1, "landing.signup", null, "2025-03-04 03:00:00");
		event("IMPRESSION", null, V2, "landing.signup", null, "2025-03-04 03:00:00");
		event("CLICK", null, V1, "landing.signup", null, "2025-03-04 03:00:05");
		event("CLICK", null, V1, "landing.signup", null, "2025-03-04 03:00:06");
		// 다른 주의 줄은 세지 않는다
		event("SCREEN_VIEW", null, V3, "/login", null, "2025-03-10 03:00:00");

		List<WeeklyMetricValue> values = queryRepository.calculate(WEEK, LATER);
		Map<String, WeeklyMetricValue> m = byName(values);

		assertThat(m.get("login_view").numerator()).isEqualTo(2);
		assertThat(m.get("login_attempt").numerator()).isEqualTo(1);
		assertThat(m.get("login_success").numerator()).isEqualTo(1);
		assertThat(m.get("email_code_sent").numerator()).isEqualTo(1);
		assertThat(m.get("code_resent").numerator()).isEqualTo(1);
		assertThat(m.get("code_mismatch").numerator()).isEqualTo(1);
		assertThat(m.get("mail_sent").numerator()).isEqualTo(3);
		assertThat(m.get("mail_sent_day_max").numerator()).isEqualTo(2);
		assertThat(values).filteredOn(value -> value.metric().equals("button")).singleElement().satisfies(button -> {
			assertThat(button.dimension()).isEqualTo("landing.signup");
			assertRatio(button, 1, 2);
			assertThat(button.value()).isEqualByComparingTo(new BigDecimal("2"));
		});
	}

	@Test
	void 모임_신청_처리_시간과_방명록_답방을_이력으로_센다() {
		long host = user("2025-01-01 03:00:00", null);
		long guest = user("2025-01-01 03:00:00", null);
		jdbc.update("""
				INSERT INTO meetup (host_id, category, title, capacity, accepts_message, starts_at, mode, place,
				                    created_at, updated_at)
				VALUES (?, 'STUDY', '지표 모임', 4, FALSE, '2025-03-07 10:00:00', 'OFFLINE', '서울',
				        '2025-03-03 01:00:00', '2025-03-03 01:00:00')
				""", host);
		long meetupId = jdbc.queryForObject("SELECT MAX(id) FROM meetup WHERE host_id = ?", Long.class, host);
		jdbc.update("""
				INSERT INTO meetup_application (meetup_id, user_id, status, created_at, status_changed_at)
				VALUES (?, ?, 'CONFIRMED', '2025-03-03 10:00:00', '2025-03-03 13:00:00')
				""", meetupId, guest);
		long applicationId = jdbc.queryForObject("SELECT MAX(id) FROM meetup_application WHERE meetup_id = ?",
				Long.class, meetupId);
		history(applicationId, "PENDING", "2025-03-03 10:00:00");
		history(applicationId, "CONFIRMED", "2025-03-03 13:00:00");
		// host가 guest에게 쓰고 guest가 이틀 뒤 답방했다. guest가 쓴 것에는 답방이 없다.
		event("GUESTBOOK_WRITTEN", host, null, null, guest, "2025-03-04 03:00:00");
		event("GUESTBOOK_WRITTEN", guest, null, null, host, "2025-03-06 03:00:00");
		event("POST_LIKED", guest, null, null, 1L, "2025-03-06 03:00:00");
		event("REGULAR_ADDED", guest, null, null, host, "2025-03-06 03:00:00");
		// 관리자가 한 일은 어느 숫자도 바꾸지 않는다: 모임을 열고, 신청해 수락받고, 방명록 · 좋아요 · 단골 · 버튼을 눌렀다
		long admin = user("2025-01-01 03:00:00", null);
		testUsers.makeAdmin(admin);
		jdbc.update("""
				INSERT INTO meetup (host_id, category, title, capacity, accepts_message, starts_at, mode, place,
				                    created_at, updated_at)
				VALUES (?, 'STUDY', '관리자 모임', 4, FALSE, '2025-03-07 10:00:00', 'OFFLINE', '서울',
				        '2025-03-03 01:00:00', '2025-03-03 01:00:00')
				""", admin);
		jdbc.update("""
				INSERT INTO meetup_application (meetup_id, user_id, status, created_at, status_changed_at)
				VALUES (?, ?, 'CANCELED', '2025-03-03 10:00:00', '2025-03-05 10:00:00')
				""", meetupId, admin);
		long adminApplication = jdbc.queryForObject(
				"SELECT id FROM meetup_application WHERE meetup_id = ? AND user_id = ?", Long.class, meetupId, admin);
		history(adminApplication, "PENDING", "2025-03-03 10:00:00");
		history(adminApplication, "CONFIRMED", "2025-03-04 10:00:00");
		history(adminApplication, "CANCELED", "2025-03-05 10:00:00");
		event("GUESTBOOK_WRITTEN", admin, null, null, guest, "2025-03-04 03:00:00");
		event("GUESTBOOK_WRITTEN", guest, null, null, admin, "2025-03-05 03:00:00");
		event("POST_LIKED", admin, null, null, 1L, "2025-03-06 03:00:00");
		event("COMMENT_LIKED", admin, null, null, 1L, "2025-03-06 03:00:00");
		event("REGULAR_ADDED", admin, null, null, host, "2025-03-06 03:00:00");
		event("CLICK", admin, "33333333-3333-4333-8333-333333333333", "meetup.apply", null, "2025-03-06 03:00:00");

		Map<String, WeeklyMetricValue> m = calculate();

		assertThat(m).doesNotContainKey("button");
		assertThat(m.get("comment_likes").numerator()).isZero();
		assertThat(m.get("meetup_doers").numerator()).isEqualTo(2);
		assertThat(m.get("meetup_decision_hours").numerator()).isEqualTo(1);
		assertThat(m.get("meetup_decision_hours").value()).isEqualByComparingTo(new BigDecimal("3.00"));
		assertRatio(m.get("meetup_success_rate"), 1, 1);
		assertRatio(m.get("meetup_cancel_after_confirm"), 0, 1);
		assertThat(m.get("guestbook_writers").numerator()).isEqualTo(2);
		assertThat(m.get("guestbook_writers").value()).isEqualByComparingTo(new BigDecimal("3"));
		// guest가 관리자에게 쓴 방명록은 답방을 세는 쌍에 넣지 않는다
		assertRatio(m.get("guestbook_return_rate"), 1, 2);
		assertThat(m.get("post_likes").numerator()).isEqualTo(1);
		assertThat(m.get("regular_adders").numerator()).isEqualTo(1);
	}

	@Test
	void 관찰_기간이_끝나지_않은_지표는_집계_중으로_준다() {
		// 그 주의 목요일에 센다
		Map<String, WeeklyMetricValue> m = byName(
				queryRepository.calculate(WEEK, Instant.parse("2025-03-06T03:00:00Z")));

		assertThat(m.get("active_users").complete()).isFalse();
		assertThat(m.get("revisit_d1").complete()).isFalse();
		assertThat(m.get("retention_w4").complete()).isFalse();

		// 그 주가 끝난 직후: 주간 수는 끝났지만 7일 재방문은 아직이다
		m = byName(queryRepository.calculate(WEEK, Instant.parse("2025-03-10T03:00:00Z")));
		assertThat(m.get("active_users").complete()).isTrue();
		assertThat(m.get("revisit_d1").complete()).isFalse();
		assertThat(m.get("guestbook_return_rate").complete()).isFalse();
	}

	@Test
	void 다시_집계하면_저장되고_조회는_이번_주부터_거슬러_준다() throws Exception {
		Cookie admin = admin();
		LocalDate thisWeek = LocalDate.now(ZoneId.of("Asia/Seoul"))
			.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));

		mockMvc.perform(post(METRICS + "/refresh").cookie(admin))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.success").value(true))
			.andExpect(jsonPath("$.data").isEmpty());

		String body = mockMvc.perform(get(METRICS).param("weeks", "3").cookie(admin))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.data.weeks.length()").value(3))
			.andExpect(jsonPath("$.data.weeks[0]").value(thisWeek.toString()))
			.andExpect(jsonPath("$.data.weeks[2]").value(thisWeek.minusWeeks(2).toString()))
			.andExpect(jsonPath("$.data.computedAt").isNotEmpty())
			.andReturn().getResponse().getContentAsString();
		List<Map<String, Object>> current = JsonPath.read(body,
				"$.data.items[?(@.weekStart == '%s' && @.metric == 'active_users')]".formatted(thisWeek));
		assertThat(current).singleElement().satisfies(item -> {
			assertThat(item.get("complete")).isEqualTo(false);
			assertThat(item.get("dimension")).isEqualTo("");
			assertThat(item.get("denominator")).isNull();
		});
		// 두 번 집계해도 한 주에 지표마다 한 줄이다
		mockMvc.perform(post(METRICS + "/refresh").cookie(admin)).andExpect(status().isOk());
		assertThat(jdbc.queryForObject(
				"SELECT COUNT(*) FROM weekly_metric WHERE week_start = ? AND metric = 'active_users'", Integer.class,
				thisWeek.toString())).isEqualTo(1);
	}

	@Test
	void 주의_수가_범위를_벗어나면_400이다() throws Exception {
		Cookie admin = admin();

		mockMvc.perform(get(METRICS).param("weeks", "0").cookie(admin))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"));
		mockMvc.perform(get(METRICS).param("weeks", "27").cookie(admin)).andExpect(status().isBadRequest());
	}

	@Test
	void 관리자가_아니면_403이고_로그인하지_않았으면_401이다() throws Exception {
		Cookie user = members.onboard(newEmail(), "지표일반두더지").session();

		mockMvc.perform(get(METRICS).cookie(user))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
		mockMvc.perform(post(METRICS + "/refresh").cookie(user)).andExpect(status().isForbidden());
		mockMvc.perform(get(METRICS)).andExpect(status().isUnauthorized());
		mockMvc.perform(post(METRICS + "/refresh")).andExpect(status().isUnauthorized());
	}

	// 도우미

	private Cookie admin() throws Exception {
		String email = newEmail();
		long adminId = members.onboard(email, "지표관리자").userId();
		testUsers.makeAdmin(adminId);
		return members.login(email);
	}

	private Map<String, WeeklyMetricValue> calculate() {
		return byName(queryRepository.calculate(WEEK, LATER));
	}

	private static Map<String, WeeklyMetricValue> byName(List<WeeklyMetricValue> values) {
		return values.stream()
			.filter(value -> value.dimension().isEmpty())
			.collect(Collectors.toMap(WeeklyMetricValue::metric, Function.identity()));
	}

	private static void assertRatio(WeeklyMetricValue value, long numerator, long denominator) {
		assertThat(value.numerator()).as(value.metric() + " 분자").isEqualTo(numerator);
		assertThat(value.denominator()).as(value.metric() + " 분모").isEqualTo(denominator);
	}

	/** 가입한 시각과 온보딩을 마친 시각(UTC)을 정해 계정을 만든다. */
	private long user(String createdAt, String onboardedAt) {
		long id = testUsers.createEmailUser(newEmail(), Members.PASSWORD);
		jdbc.update("UPDATE `user` SET created_at = ?, onboarded_at = ? WHERE id = ?", createdAt, onboardedAt, id);
		return id;
	}

	private void visit(long userId, String... days) {
		for (String day : days) {
			jdbc.update("INSERT INTO user_visit (user_id, visited_on, created_at) VALUES (?, ?, UTC_TIMESTAMP(6))",
					userId, day);
		}
	}

	private void event(String name, Long userId, String visitId, String target, Long subjectId, String createdAt) {
		jdbc.update("""
				INSERT INTO activity_event (name, source, user_id, visit_id, target, subject_id, created_at)
				VALUES (?, 'SERVER', ?, ?, ?, ?, ?)
				""", name, userId, visitId, target, subjectId, createdAt);
	}

	private void history(long applicationId, String status, String changedAt) {
		jdbc.update("INSERT INTO meetup_application_history (application_id, status, changed_at) VALUES (?, ?, ?)",
				applicationId, status, changedAt);
	}

}
