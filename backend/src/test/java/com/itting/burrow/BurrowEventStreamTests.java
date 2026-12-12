package com.itting.burrow;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.List;

import com.itting.realtime.service.EventStreamBus;
import com.itting.realtime.service.EventStreamConnections;
import com.itting.support.ChatSteps;
import com.itting.support.CommunitySteps;
import com.itting.support.EventStreamClient;
import com.itting.support.EventStreamMarker;
import com.itting.support.OnboardingSteps;
import com.itting.support.RealServer;
import com.itting.support.TestUsers;
import com.itting.support.TestcontainersConfiguration;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * 탐색의 실시간 소식 {@code FIELD_ENTRANCES_CHANGED}가 열어 둔 연결({@code GET /api/v1/me/event-stream})로 오는지 본다
 * ({@code docs/api/05-explore-visit.md}의 "실시간 소식"). 들판에 입구가 생기거나 사라지는 일(온보딩 확정, 내 정보의 층 변경, 새
 * 학기 이사, 탈퇴)을 실제 API로 일으킨다. 소식은 받는 사람을 고르지 않으므로, 그 들판에 땅굴이 없는 계정의 연결로 받는다.
 * 서버를 실제 포트로 띄워 HTTP로 부르므로 넣은 줄은 끝나고 지운다.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class BurrowEventStreamTests {

	private static final String PASSWORD = CommunitySteps.PASSWORD;

	private static final String CHANGED = "FIELD_ENTRANCES_CHANGED";

	private static final String WATCHER_EMAIL = "field-stream-watcher@example.com";

	@LocalServerPort
	int port;

	@Autowired
	TestUsers testUsers;

	@Autowired
	CommunitySteps community;

	@Autowired
	OnboardingSteps onboarding;

	@Autowired
	ChatSteps chat;

	@Autowired
	EventStreamMarker marker;

	@Autowired
	EventStreamConnections connections;

	@Autowired
	StringRedisTemplate redis;

	@Autowired
	JdbcTemplate jdbcTemplate;

	RealServer server;

	/** 들판을 보고 있는 계정. 온보딩은 마쳤지만 땅굴이 없어, 어느 들판에도 입구가 없다. */
	long watcher;

	String watcherCookie;

	long termId;

	long floor2;

	private final List<Long> userIds = new ArrayList<>();

	private final List<EventStreamClient> streams = new ArrayList<>();

	private Long oldTermId;

	@BeforeEach
	void setUp() throws Exception {
		server = new RealServer(port);
		onboarding.clearNicknameHolds();
		watcher = community.createMember(WATCHER_EMAIL, "들판보는이");
		userIds.add(watcher);
		watcherCookie = server.login(WATCHER_EMAIL, PASSWORD);
		termId = onboarding.currentTermId();
		floor2 = testUsers.seoulFloorId(2);
	}

	@AfterEach
	void cleanUp() {
		EventStreamClient.closeAll(streams, connections);
		for (Long userId : userIds) {
			jdbcTemplate.update("""
					DELETE FROM burrow_entrance WHERE burrow_id IN (SELECT id FROM burrow WHERE user_id = ?)
					""", userId);
			jdbcTemplate.update("DELETE FROM burrow WHERE user_id = ?", userId);
			jdbcTemplate.update("DELETE FROM user_answer WHERE user_id = ?", userId);
			jdbcTemplate.update("DELETE FROM user_withdrawal WHERE user_id = ?", userId);
		}
		chat.deleteAllOf(userIds.stream().mapToLong(Long::longValue).toArray());
		if (oldTermId != null) {
			jdbcTemplate.update("DELETE FROM term WHERE id = ?", oldTermId);
		}
		onboarding.clearNicknameHolds();
	}

	@Test
	void 온보딩을_확정하면_그_들판이_바뀌었다는_소식이_모든_연결에_온다() throws Exception {
		EventStreamClient tab = open(watcherCookie);
		EventStreamClient phone = open(server.login(WATCHER_EMAIL, PASSWORD));
		String cookie = signUp("field-stream-new@example.com");

		HttpResponse<String> completed = complete(cookie, "새로온두더지");

		assertThat(completed.statusCode()).isEqualTo(201);
		// 받는 계정은 그 들판에 땅굴이 없다. 받는 사람을 고르지 않고, 값은 어느 들판인지뿐이다.
		assertThat(tab.await(CHANGED).data()).isEqualTo(field(termId, floor2));
		assertThat(phone.await(CHANGED).data()).isEqualTo(field(termId, floor2));
		assertNoMore(tab);
	}

	@Test
	void 온보딩_확정이_실패하면_소식이_오지_않는다() throws Exception {
		EventStreamClient stream = open(watcherCookie);
		String cookie = signUp("field-stream-failed@example.com");

		// 이미 쓰는 닉네임이다.
		HttpResponse<String> duplicated = complete(cookie, "들판보는이");
		// 닉네임이 없다.
		HttpResponse<String> invalid = server.post("/api/v1/me/onboarding/complete", cookie, "{}");

		assertThat(duplicated.statusCode()).isEqualTo(409);
		assertThat(JsonPath.<String>read(duplicated.body(), "$.error.code")).isEqualTo("NICKNAME_DUPLICATED");
		assertThat(invalid.statusCode()).isEqualTo(400);
		assertNoMore(stream);
		assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM burrow WHERE user_id = ?", Integer.class,
				userIds.getLast())).isZero();
	}

	@Test
	void 내_정보에서_층을_바꾸면_떠난_들판과_옮겨_간_들판의_소식이_오고_그대로면_오지_않는다() throws Exception {
		String cookie = onboard("field-stream-floor@example.com", "층옮기는이");
		long floor5 = testUsers.seoulFloorId(5);
		EventStreamClient stream = open(watcherCookie);

		HttpResponse<String> moved = server.send("PATCH", "/api/v1/me/profile", cookie, profileBody("층옮기는이", floor5));

		assertThat(moved.statusCode()).isEqualTo(200);
		assertThat(List.of(stream.await(CHANGED).data(), stream.await(CHANGED).data()))
				.containsExactlyInAnyOrder(field(termId, floor2), field(termId, floor5));
		assertNoMore(stream);

		// 층을 바꾸지 않고 저장하면 입구가 그대로라 소식이 없다.
		HttpResponse<String> same = server.send("PATCH", "/api/v1/me/profile", cookie, profileBody("층옮기는이", floor5));

		assertThat(same.statusCode()).isEqualTo(200);
		assertNoMore(stream);
	}

	@Test
	void 새_학기로_이사하면_지난_학기_들판과_이번_학기_들판의_소식이_오고_다시_불러도_오지_않는다() throws Exception {
		String cookie = onboard("field-stream-term@example.com", "학기옮기는이");
		long oldTerm = moveEntranceToOldTerm("field-stream-term@example.com");
		long floor4 = testUsers.seoulFloorId(4);
		EventStreamClient stream = open(watcherCookie);

		HttpResponse<String> moved = server.post("/api/v1/me/burrow/move", cookie,
				"{\"campusFloorId\":%d}".formatted(floor4));

		assertThat(moved.statusCode()).isEqualTo(200);
		assertThat(List.of(stream.await(CHANGED).data(), stream.await(CHANGED).data()))
				.containsExactlyInAnyOrder(field(oldTerm, floor2), field(termId, floor4));
		assertNoMore(stream);

		// 이미 이사했으면 지금 값을 돌려줄 뿐 입구를 옮기지 않는다.
		HttpResponse<String> again = server.post("/api/v1/me/burrow/move", cookie,
				"{\"campusFloorId\":%d}".formatted(testUsers.seoulFloorId(6)));

		assertThat(again.statusCode()).isEqualTo(200);
		assertNoMore(stream);
	}

	@Test
	void 탈퇴하면_땅굴이_있던_들판의_소식이_온다() throws Exception {
		String cookie = onboard("field-stream-leave@example.com", "떠나는이");
		EventStreamClient stream = open(watcherCookie);

		HttpResponse<String> withdrawn = withdraw(cookie);

		assertThat(withdrawn.statusCode()).isEqualTo(200);
		assertThat(stream.await(CHANGED).data()).isEqualTo(field(termId, floor2));
		assertNoMore(stream);
	}

	@Test
	void 땅굴이_없는_계정이_탈퇴하면_소식이_오지_않는다() throws Exception {
		long leaver = community.createMember("field-stream-no-burrow@example.com", "땅굴없는이");
		userIds.add(leaver);
		String cookie = server.login("field-stream-no-burrow@example.com", PASSWORD);
		EventStreamClient stream = open(watcherCookie);

		HttpResponse<String> withdrawn = withdraw(cookie);

		assertThat(withdrawn.statusCode()).isEqualTo(200);
		assertNoMore(stream);
	}

	@Test
	void 다른_서버가_Redis에_실은_신호도_이_서버의_모든_연결로_간다() throws Exception {
		long other = community.createMember("field-stream-other@example.com", "다른보는이");
		userIds.add(other);
		EventStreamClient mine = open(watcherCookie);
		EventStreamClient others = open(server.login("field-stream-other@example.com", PASSWORD));

		redis.convertAndSend(EventStreamBus.CHANNEL,
				"{\"type\":\"" + CHANGED + "\",\"args\":{\"termId\":4,\"campusFloorId\":12}}");

		assertThat(mine.await(CHANGED).data()).isEqualTo(field(4, 12));
		assertThat(others.await(CHANGED).data()).isEqualTo(field(4, 12));
	}

	/** 소식의 값. 필드 순서는 {@code FieldEntrancesChangedEventResponse}의 순서다. */
	private static String field(long termId, long campusFloorId) {
		return "{\"termId\":" + termId + ",\"campusFloorId\":" + campusFloorId + "}";
	}

	/** 지금까지 일으킨 일의 소식이 모두 도착한 뒤에도 꺼내지 않은 들판 소식이 없는지 본다. */
	private void assertNoMore(EventStreamClient stream) throws Exception {
		marker.mark(watcher);
		stream.await(EventStreamMarker.NAME);
		assertThat(stream.pending()).noneMatch(event -> event.name().equals(CHANGED));
	}

	/** 가입만 하고 온보딩을 마치지 않은 계정(15기 · 서울 2층)으로 로그인한다. */
	private String signUp(String email) throws Exception {
		userIds.add(testUsers.createEmailUser(email, PASSWORD));
		return server.login(email, PASSWORD);
	}

	private HttpResponse<String> complete(String cookie, String nickname) throws Exception {
		return server.post("/api/v1/me/onboarding/complete", cookie, onboarding.completeBody(nickname));
	}

	/** 온보딩을 API로 마쳐 서울 2층 들판에 땅굴을 둔 계정으로 로그인한다. 연결을 열기 전에 부른다(이때의 소식은 받지 않는다). */
	private String onboard(String email, String nickname) throws Exception {
		String cookie = signUp(email);
		assertThat(complete(cookie, nickname).statusCode()).isEqualTo(201);
		return cookie;
	}

	/** 이 계정의 입구를 지금 학기보다 먼저 열린 학기로 돌려, 새 학기를 고르지 않은 상태로 만든다. */
	private long moveEntranceToOldTerm(String email) {
		jdbcTemplate.update("""
				INSERT INTO term (year, half, opened_at, created_at, updated_at)
				VALUES (2020, 1, '2020-01-01 00:00:00', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6))
				""");
		oldTermId = jdbcTemplate.queryForObject("SELECT id FROM term WHERE year = 2020 AND half = 1", Long.class);
		int updated = jdbcTemplate.update("""
				UPDATE burrow_entrance SET term_id = ?
				WHERE burrow_id IN (SELECT b.id FROM burrow b JOIN `user` u ON u.id = b.user_id WHERE u.email = ?)
				""", oldTermId, email);
		assertThat(updated).isEqualTo(1);
		return oldTermId;
	}

	private String profileBody(String nickname, long campusFloorId) {
		List<Long> interests = onboarding.interestIds(3);
		List<Long> questions = onboarding.questionIds(3);
		return """
				{
				  "nickname": "%s",
				  "campusFloorId": %d,
				  "interestIds": [%d, %d, %d],
				  "answers": [
				    { "introQuestionId": %d, "answer": "질문에 대한 새로 쓴 답변입니다" },
				    { "introQuestionId": %d, "answer": "질문에 대한 새로 쓴 답변입니다" },
				    { "introQuestionId": %d, "answer": "질문에 대한 새로 쓴 답변입니다" }
				  ],
				  "intro": null
				}
				""".formatted(nickname, campusFloorId, interests.get(0), interests.get(1), interests.get(2),
				questions.get(0), questions.get(1), questions.get(2));
	}

	private HttpResponse<String> withdraw(String cookie) throws Exception {
		return server.post("/api/v1/me/withdraw", cookie, """
				{ "password": "%s", "reason": "NOT_USING" }
				""".formatted(PASSWORD));
	}

	private EventStreamClient open(String cookie) throws Exception {
		EventStreamClient stream = server.eventStream(cookie);
		streams.add(stream);
		assertThat(stream.status()).isEqualTo(200);
		stream.awaitPings(1);
		return stream;
	}

}
