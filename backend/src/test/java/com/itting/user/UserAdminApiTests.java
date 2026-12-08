package com.itting.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;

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
import org.springframework.transaction.annotation.Transactional;

/**
 * 관리자의 사용자 조치: {@code GET /api/v1/admin/users/{userId}}, 정지, 해제, 그리고 신고 대상 목록의 {@code ownerId}.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
class UserAdminApiTests {

	static final String USERS = "/api/v1/admin/users";

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbcTemplate;

	@Autowired
	CommunitySteps steps;

	@Autowired
	TestUsers testUsers;

	long adminId;

	long target;

	long other;

	Cookie admin;

	@BeforeEach
	void setUp() throws Exception {
		adminId = steps.createMember("admin@example.com", "운영두더지");
		testUsers.makeAdmin(adminId);
		admin = steps.login(mockMvc, "admin@example.com");
		target = steps.createMember("target@example.com", "두더지왕");
		other = steps.createMember("other@example.com", "새벽산책");
	}

	@Test
	void 관리자가_아니면_403이고_없는_사람은_404다() throws Exception {
		Cookie user = steps.login(mockMvc, "other@example.com");

		mockMvc.perform(get(USERS + "/" + target).cookie(user))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
		suspend(user, target, "SPAM", null).andExpect(status().isForbidden());
		mockMvc.perform(get(USERS + "/999999").cookie(admin))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("USER_NOT_FOUND"));
		suspend(admin, 999999, "SPAM", null)
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("USER_NOT_FOUND"));
	}

	@Test
	void 사용자_정보는_지금_정지와_지난_이력을_주고_계정_정보는_주지_않는다() throws Exception {
		Instant now = Instant.now();
		testUsers.suspend(target, adminId, "스팸·홍보", now.minus(Duration.ofDays(30)), now.minus(Duration.ofDays(23)),
				null);
		testUsers.suspend(target, adminId, "기타: 도배", now.minus(Duration.ofDays(1)), now.plus(Duration.ofDays(6)),
				null);

		mockMvc.perform(get(USERS + "/" + target).cookie(admin))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.user.id").value(target))
				.andExpect(jsonPath("$.data.user.nickname").value("두더지왕"))
				.andExpect(jsonPath("$.data.user.email").doesNotExist())
				.andExpect(jsonPath("$.data.email").doesNotExist())
				.andExpect(jsonPath("$.data.isAdmin").value(false))
				.andExpect(jsonPath("$.data.currentSuspension.reason").value("기타: 도배"))
				.andExpect(jsonPath("$.data.currentSuspension.isActive").value(true))
				.andExpect(jsonPath("$.data.currentSuspension.imposedBy.nickname").value("운영두더지"))
				.andExpect(jsonPath("$.data.suspensions.length()").value(2))
				.andExpect(jsonPath("$.data.suspensions[0].reason").value("기타: 도배"))
				.andExpect(jsonPath("$.data.suspensions[1].reason").value("스팸·홍보"))
				.andExpect(jsonPath("$.data.suspensions[1].isActive").value(false));
		mockMvc.perform(get(USERS + "/" + other).cookie(admin))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.currentSuspension").doesNotExist())
				.andExpect(jsonPath("$.data.suspensions.length()").value(0));
		mockMvc.perform(get(USERS + "/" + adminId).cookie(admin))
				.andExpect(jsonPath("$.data.isAdmin").value(true));
		long gone = steps.createMember("gone@example.com", "떠난두더지");
		testUsers.withdraw(gone);
		mockMvc.perform(get(USERS + "/" + gone).cookie(admin))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.user.id").value(gone))
				.andExpect(jsonPath("$.data.user.isWithdrawn").value(true))
				.andExpect(jsonPath("$.data.user.nickname").doesNotExist());
	}

	@Test
	void 정지하면_7일_기록이_생기고_세션이_지워지며_로그인할_수_없다() throws Exception {
		Cookie session = steps.login(mockMvc, "target@example.com");
		mockMvc.perform(get("/api/v1/me").cookie(session)).andExpect(status().isOk());

		suspend(admin, target, "SPAM", "  외부 판매 링크 반복  ")
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.data.currentSuspension.reason").value("스팸·홍보: 외부 판매 링크 반복"))
				.andExpect(jsonPath("$.data.currentSuspension.isActive").value(true))
				.andExpect(jsonPath("$.data.suspensions.length()").value(1));

		var row = jdbcTemplate.queryForMap(
				"SELECT reason, starts_at, ends_at, imposed_by, lifted_at FROM user_suspension WHERE user_id = ?", target);
		assertThat(row).containsEntry("reason", "스팸·홍보: 외부 판매 링크 반복").containsEntry("imposed_by", adminId)
				.containsEntry("lifted_at", null);
		assertThat(Duration.between((LocalDateTime) row.get("starts_at"), (LocalDateTime) row.get("ends_at")))
				.isEqualTo(Duration.ofDays(7));
		assertThat(((LocalDateTime) row.get("starts_at")).toInstant(ZoneOffset.UTC))
				.isBetween(Instant.now().minusSeconds(60), Instant.now().plusSeconds(5));
		mockMvc.perform(get("/api/v1/me").cookie(session))
				.andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.error.code").value("UNAUTHENTICATED"));
		login("target@example.com")
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("ACCOUNT_SUSPENDED"))
				.andExpect(jsonPath("$.error.detail.reason").value("스팸·홍보: 외부 판매 링크 반복"));
		// 관리자의 세션은 그대로다
		mockMvc.perform(get(USERS + "/" + target).cookie(admin)).andExpect(status().isOk());
	}

	@Test
	void 세션이_남아_있어도_정지_중이면_요청이_401이고_그_세션이_지워진다() throws Exception {
		// 정지와 같은 순간에 로그인해 세션 삭제를 피한 경우: 정지 기록만 있고 세션은 살아 있다
		Cookie session = steps.login(mockMvc, "target@example.com");
		Cookie bystander = steps.login(mockMvc, "other@example.com");
		Instant now = Instant.now();
		testUsers.suspend(target, adminId, "스팸·홍보", now.minus(Duration.ofMinutes(1)), now.plus(Duration.ofDays(7)),
				null);

		mockMvc.perform(get("/api/v1/me").cookie(session))
				.andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.error.code").value("UNAUTHENTICATED"));
		// 정지가 끝나도 지워진 세션은 돌아오지 않는다
		jdbcTemplate.update("UPDATE user_suspension SET lifted_at = UTC_TIMESTAMP(6), lifted_by = ? WHERE user_id = ?",
				adminId, target);
		mockMvc.perform(get("/api/v1/me").cookie(session)).andExpect(status().isUnauthorized());
		// 다른 사람과 관리자의 요청은 그대로다
		mockMvc.perform(get("/api/v1/me").cookie(bystander)).andExpect(status().isOk());
		mockMvc.perform(get(USERS + "/" + target).cookie(admin)).andExpect(status().isOk());
	}

	@Test
	void 덧붙인_글이_없으면_고른_사유만_적는다() throws Exception {
		suspend(admin, target, "PRIVACY_EXPOSURE", " ")
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.data.currentSuspension.reason").value("개인정보 노출"));
	}

	@Test
	void 이미_정지_중이거나_자기_자신이거나_관리자거나_탈퇴했으면_정지할_수_없다() throws Exception {
		long otherAdmin = steps.createMember("admin2@example.com", "둘째운영");
		testUsers.makeAdmin(otherAdmin);
		long gone = steps.createMember("gone@example.com", "떠난두더지");
		testUsers.withdraw(gone);

		suspend(admin, target, "SPAM", null).andExpect(status().isCreated());
		suspend(admin, target, "ABUSE", null)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("USER_ALREADY_SUSPENDED"));
		suspend(admin, adminId, "SPAM", null)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("SUSPENSION_NOT_ALLOWED"));
		suspend(admin, otherAdmin, "SPAM", null)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("SUSPENSION_NOT_ALLOWED"));
		suspend(admin, gone, "SPAM", null)
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("USER_NOT_FOUND"));

		assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM user_suspension", Long.class)).isEqualTo(1);
	}

	@Test
	void 정지_요청의_사유가_없거나_목록에_없거나_덧붙인_글이_길면_400이다() throws Exception {
		mockMvc.perform(post(USERS + "/" + target + "/suspensions").cookie(admin)
						.contentType(MediaType.APPLICATION_JSON).content("{ \"note\": \"사유 없음\" }"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"))
				.andExpect(jsonPath("$.error.fields[0].field").value("reason"));
		suspend(admin, target, "BORING", null)
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"));
		suspend(admin, target, "ETC", "가".repeat(101))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.fields[0].field").value("note"));

		assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM user_suspension", Long.class)).isZero();
	}

	@Test
	void 해제하면_사유와_관리자가_남고_다시_로그인할_수_있다() throws Exception {
		suspend(admin, target, "SPAM", null).andExpect(status().isCreated());
		long suspensionId = jdbcTemplate.queryForObject("SELECT id FROM user_suspension WHERE user_id = ?", Long.class,
				target);

		lift(target, suspensionId, "  신고 내용을 다시 확인함  ")
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.currentSuspension").doesNotExist())
				.andExpect(jsonPath("$.data.suspensions[0].isActive").value(false))
				.andExpect(jsonPath("$.data.suspensions[0].liftReason").value("신고 내용을 다시 확인함"))
				.andExpect(jsonPath("$.data.suspensions[0].liftedBy.nickname").value("운영두더지"))
				.andExpect(jsonPath("$.data.suspensions[0].liftedAt").exists());

		login("target@example.com").andExpect(status().isCreated());
		// 해제한 뒤에는 다시 정지할 수 있다
		suspend(admin, target, "ABUSE", null).andExpect(status().isCreated());
	}

	@Test
	void 끝났거나_해제한_정지와_남의_정지_기록은_해제할_수_없다() throws Exception {
		Instant now = Instant.now();
		testUsers.suspend(target, adminId, "끝난 정지", now.minus(Duration.ofDays(10)), now.minus(Duration.ofDays(3)),
				null);
		long ended = jdbcTemplate.queryForObject("SELECT id FROM user_suspension WHERE user_id = ?", Long.class, target);
		suspend(admin, other, "SPAM", null).andExpect(status().isCreated());
		long active = jdbcTemplate.queryForObject("SELECT id FROM user_suspension WHERE user_id = ?", Long.class, other);

		lift(target, ended, "사유")
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("SUSPENSION_NOT_ACTIVE"));
		lift(target, active, "사유")
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("SUSPENSION_NOT_FOUND"));
		lift(other, active, " ")
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"));
		lift(other, active, "사유").andExpect(status().isOk());
		lift(other, active, "사유")
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("SUSPENSION_NOT_ACTIVE"));
	}

	@Test
	void 신고_대상_목록의_ownerId는_그_사람이_쓴_대상과_그_사람을_신고한_것만_준다() throws Exception {
		long mine = steps.insertPost(target, "FREE", "내 글", "본문", Instant.now());
		steps.insertReport(other, "POST", mine);
		long myComment = steps.comment(mine, target, null, "PUBLIC");
		steps.insertReport(other, "COMMENT", myComment);
		steps.insertReport(other, "MEMBER", target);
		long burrowId = steps.insertBurrow(other);
		long myEntry = steps.insertGuestbook(burrowId, target, "HIDDEN");
		steps.insertReport(other, "GUESTBOOK", myEntry);
		long theirs = steps.insertPost(other, "FREE", "남의 글", "본문", Instant.now());
		steps.insertReport(target, "POST", theirs);
		steps.insertReport(target, "MEMBER", other);

		mockMvc.perform(get("/api/v1/admin/report-targets").cookie(admin).param("ownerId", String.valueOf(target)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.totalItems").value(4))
				.andExpect(jsonPath("$.data.items[0].targetType").value("GUESTBOOK"))
				.andExpect(jsonPath("$.data.items[1].targetType").value("MEMBER"))
				.andExpect(jsonPath("$.data.items[1].targetId").value(target))
				.andExpect(jsonPath("$.data.items[2].targetType").value("COMMENT"))
				.andExpect(jsonPath("$.data.items[3].targetId").value(mine));
		mockMvc.perform(get("/api/v1/admin/report-targets").cookie(admin))
				.andExpect(jsonPath("$.data.totalItems").value(6));

		// 지운 방명록 글은 줄이 없어도 처리할 때 적어 둔 작성자로 찾는다
		mockMvc.perform(post("/api/v1/admin/report-targets/GUESTBOOK/" + myEntry + "/actions").cookie(admin)
						.contentType(MediaType.APPLICATION_JSON).content("{ \"action\": \"DELETE\", \"reason\": \"도배\" }"))
				.andExpect(status().isOk());
		steps.flush();
		mockMvc.perform(get("/api/v1/admin/report-targets").cookie(admin).param("status", "CLOSED")
						.param("ownerId", String.valueOf(target)))
				.andExpect(jsonPath("$.data.totalItems").value(1))
				.andExpect(jsonPath("$.data.items[0].targetType").value("GUESTBOOK"))
				.andExpect(jsonPath("$.data.items[0].targetState").value("DELETED"));
		mockMvc.perform(get("/api/v1/admin/report-targets").cookie(admin).param("status", "CLOSED")
						.param("ownerId", String.valueOf(other)))
				.andExpect(jsonPath("$.data.totalItems").value(0));
	}

	private ResultActions suspend(Cookie caller, long userId, String reason, String note) throws Exception {
		String body = note == null ? "{ \"reason\": \"%s\" }".formatted(reason)
				: "{ \"reason\": \"%s\", \"note\": \"%s\" }".formatted(reason, note);
		return mockMvc.perform(post(USERS + "/" + userId + "/suspensions").cookie(caller)
				.contentType(MediaType.APPLICATION_JSON).content(body));
	}

	private ResultActions lift(long userId, long suspensionId, String reason) throws Exception {
		return mockMvc.perform(put(USERS + "/" + userId + "/suspensions/" + suspensionId + "/lift").cookie(admin)
				.contentType(MediaType.APPLICATION_JSON).content("{ \"reason\": \"%s\" }".formatted(reason)));
	}

	private ResultActions login(String email) throws Exception {
		return mockMvc.perform(post("/api/v1/sessions").contentType(MediaType.APPLICATION_JSON)
				.content("{ \"email\": \"%s\", \"password\": \"%s\" }".formatted(email, CommunitySteps.PASSWORD)));
	}

}
