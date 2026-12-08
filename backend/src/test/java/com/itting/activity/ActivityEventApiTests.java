package com.itting.activity;

import static com.itting.support.SignupSteps.newEmail;
import static com.itting.support.TestUsers.sessionCookie;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import com.itting.activity.service.ActivityEventCleanupJob;
import com.itting.activity.service.VisitId;
import com.itting.support.FakeGoogle;
import com.itting.support.FakeMattermost;
import com.itting.support.GoogleSteps;
import com.itting.support.Mailpit;
import com.itting.support.MutableClock;
import com.itting.support.MutableClockConfiguration;
import com.itting.support.SignupSteps;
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
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

/**
 * {@code POST /api/v1/activity-events}와, 서버가 로그인 · 가입 인증 단계에서 남기는 행동 기록.
 * 줄은 테스트마다 트랜잭션 안에서 넣고 끝나면 되돌린다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import({ TestcontainersConfiguration.class, MutableClockConfiguration.class })
@Transactional
class ActivityEventApiTests {

	private static final String VISIT = "3f2b8c1e-7a4d-4e5f-9b6a-0c1d2e3f4a5b";

	private static final String PASSWORD = "mole1234!";

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	TestUsers testUsers;

	@Autowired
	Mailpit mailpit;

	@Autowired
	FakeMattermost fakeMattermost;

	@Autowired
	FakeGoogle fakeGoogle;

	@Autowired
	MutableClock clock;

	@Autowired
	ActivityEventCleanupJob cleanupJob;

	Instant now;

	@BeforeEach
	void setUp() {
		now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
		clock.setNow(now);
		// 다른 테스트(실제 서버를 띄우는 것)가 남긴 줄을 치운다. 이 테스트의 트랜잭션과 함께 되돌려진다.
		jdbc.update("DELETE FROM activity_event");
	}

	@Test
	void 로그인하지_않고_보내면_방문_식별자와_함께_계정_없이_남는다() throws Exception {
		send("""
				{ "visitId": "%s", "events": [
				  { "name": "SCREEN_VIEW", "target": "/" },
				  { "name": "IMPRESSION", "target": "landing.signup" },
				  { "name": "CLICK", "target": "landing.signup" } ] }
				""".formatted(VISIT))
			.andExpect(status().isOk())
			.andExpect(content().json("""
					{ "success": true, "data": null, "error": null }
					""", JsonCompareMode.STRICT));

		List<Map<String, Object>> rows = rows();
		assertThat(rows).extracting(row -> row.get("name")).containsExactly("SCREEN_VIEW", "IMPRESSION", "CLICK");
		assertThat(rows).extracting(row -> row.get("target")).containsExactly("/", "landing.signup", "landing.signup");
		assertThat(rows).allSatisfy(row -> {
			assertThat(row.get("source")).isEqualTo("CLIENT");
			assertThat(row.get("user_id")).isNull();
			assertThat(row.get("visit_id")).isEqualTo(VISIT);
			assertThat(row.get("created_at")).isEqualTo(LocalDateTime.ofInstant(now, ZoneOffset.UTC));
		});
	}

	@Test
	void 로그인하고_보내면_계정과_함께_남는다() throws Exception {
		long userId = testUsers.createEmailUser("mole@example.com", PASSWORD);
		Cookie session = sessionCookie(login("mole@example.com", PASSWORD).andReturn().getResponse());

		mockMvc.perform(post("/api/v1/activity-events").cookie(session)
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{ "visitId": "%s", "events": [ { "name": "SCREEN_VIEW", "target": "/meetups/[id]" } ] }
					""".formatted(VISIT))).andExpect(status().isOk());

		assertThat(rows("SCREEN_VIEW")).singleElement().satisfies(row -> {
			assertThat(((Number) row.get("user_id")).longValue()).isEqualTo(userId);
			assertThat(row.get("target")).isEqualTo("/meetups/[id]");
		});
	}

	@Test
	void 서버만_남기는_종류를_보내면_400이고_아무것도_남지_않는다() throws Exception {
		send("""
				{ "visitId": "%s", "events": [
				  { "name": "CLICK", "target": "landing.login" },
				  { "name": "LOGIN_SUCCESS", "target": "email" } ] }
				""".formatted(VISIT))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"))
			.andExpect(jsonPath("$.error.fields[0].field").value("events[1].name"));

		assertThat(rows()).isEmpty();
	}

	@Test
	void 방문_식별자가_없거나_대상에_다른_글자가_있거나_20개를_넘으면_400이다() throws Exception {
		send("""
				{ "events": [ { "name": "CLICK", "target": "landing.login" } ] }
				""").andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.fields[0].field").value("visitId"));
		send("""
				{ "visitId": "%s", "events": [ { "name": "SCREEN_VIEW", "target": "/burrow/두더지@example.com" } ] }
				""".formatted(VISIT))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.error.fields[0].field").value("events[0].target"));
		String many = IntStream.range(0, 21)
			.mapToObj(i -> "{ \"name\": \"CLICK\", \"target\": \"a\" }")
			.collect(Collectors.joining(","));
		send("{ \"visitId\": \"%s\", \"events\": [ %s ] }".formatted(VISIT, many)).andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.error.fields[0].field").value("events"));
		send("{ \"visitId\": \"%s\", \"events\": [] }".formatted(VISIT)).andExpect(status().isBadRequest());

		assertThat(rows()).isEmpty();
	}

	@Test
	void 로그인_성공과_실패가_요청의_방문_식별자와_함께_남는다() throws Exception {
		long userId = testUsers.createEmailUser("mole@example.com", PASSWORD);

		login("mole@example.com", "wrong-password!").andExpect(status().isUnauthorized());
		login("mole@example.com", PASSWORD).andExpect(status().isCreated());

		assertThat(rows("LOGIN_FAILURE")).singleElement().satisfies(row -> {
			assertThat(row.get("user_id")).isNull();
			assertThat(row.get("visit_id")).isEqualTo(VISIT);
			assertThat(row.get("source")).isEqualTo("SERVER");
		});
		assertThat(rows("LOGIN_SUCCESS")).singleElement().satisfies(row -> {
			assertThat(((Number) row.get("user_id")).longValue()).isEqualTo(userId);
			assertThat(row.get("target")).isEqualTo("EMAIL");
			assertThat(row.get("visit_id")).isEqualTo(VISIT);
		});
	}

	@Test
	void Google_로그인_성공은_시작할_때_받은_방문_식별자와_함께_남는다() throws Exception {
		GoogleSteps google = new GoogleSteps(mockMvc, fakeGoogle);
		long userId = testUsers.createGoogleOnlyUser("mole.google@example.com");

		// 콜백은 Google에서 돌아오는 브라우저 이동이라 헤더가 없다. 시작 주소의 visit으로 받는다.
		GoogleSteps.Attempt attempt = google.startLogin(VISIT);
		google.callback(attempt, google.codeFor(attempt, TestUsers.googleSub("mole.google@example.com"), "mole.google@example.com"))
			.andExpect(status().isFound());
		// 모양이 다른 값은 버린다.
		GoogleSteps.Attempt broken = google.startLogin("not-a-uuid");
		google.callback(broken, google.codeFor(broken, TestUsers.googleSub("mole.google@example.com"), "mole.google@example.com"))
			.andExpect(status().isFound());

		List<Map<String, Object>> rows = rows("LOGIN_SUCCESS");
		assertThat(rows).hasSize(2).allSatisfy(row -> {
			assertThat(((Number) row.get("user_id")).longValue()).isEqualTo(userId);
			assertThat(row.get("target")).isEqualTo("GOOGLE");
		});
		assertThat(rows.get(0).get("visit_id")).isEqualTo(VISIT);
		assertThat(rows.get(1).get("visit_id")).isNull();
	}

	@Test
	void 이메일_인증의_발송과_틀림과_맞힘이_남고_이메일은_남지_않는다() throws Exception {
		SignupSteps steps = new SignupSteps(mockMvc, mailpit, fakeMattermost);
		String email = newEmail();

		steps.sendEmailCode(email).andExpect(status().isCreated());
		String code = mailpit.latestTo(email).code();
		String wrong = code.equals("000000") ? "000001" : "000000";
		steps.checkEmailCode(email, wrong).andExpect(status().isBadRequest());
		steps.checkEmailCode(email, code).andExpect(status().isOk());

		assertThat(rows("EMAIL_CODE_SENT")).hasSize(1);
		assertThat(rows("MAIL_SENT")).singleElement()
			.satisfies(row -> assertThat(row.get("target")).isEqualTo("VERIFICATION"));
		assertThat(rows("EMAIL_CODE_MISMATCH")).hasSize(1);
		assertThat(rows("EMAIL_CODE_VERIFIED")).hasSize(1);
		assertThat(rows()).allSatisfy(row -> assertThat(String.valueOf(row.get("target"))).doesNotContain("@"));
	}

	@Test
	void 일_년이_지난_줄만_지운다() {
		insert("CLICK", now.minus(ActivityEventCleanupJob.RETENTION).minus(Duration.ofMinutes(1)));
		insert("SCREEN_VIEW", now.minus(ActivityEventCleanupJob.RETENTION).plus(Duration.ofMinutes(1)));

		assertThat(cleanupJob.deleteExpired()).isEqualTo(1);

		assertThat(rows()).extracting(row -> row.get("name")).containsExactly("SCREEN_VIEW");
	}

	// 도우미

	private ResultActions send(String body) throws Exception {
		return mockMvc.perform(post("/api/v1/activity-events").contentType(MediaType.APPLICATION_JSON).content(body));
	}

	private ResultActions login(String email, String password) throws Exception {
		return mockMvc.perform(post("/api/v1/sessions").header(VisitId.HEADER, VISIT)
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{ "email": "%s", "password": "%s" }
					""".formatted(email, password)));
	}

	private List<Map<String, Object>> rows() {
		return jdbc.queryForList("SELECT * FROM activity_event ORDER BY id");
	}

	private List<Map<String, Object>> rows(String name) {
		return jdbc.queryForList("SELECT * FROM activity_event WHERE name = ? ORDER BY id", name);
	}

	private void insert(String name, Instant createdAt) {
		jdbc.update("INSERT INTO activity_event (name, source, created_at) VALUES (?, 'CLIENT', ?)", name,
				LocalDateTime.ofInstant(createdAt, ZoneOffset.UTC));
	}

}
