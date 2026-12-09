package com.itting.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;

import com.itting.support.CommunitySteps;
import com.itting.support.TestUsers;
import com.itting.support.TestcontainersConfiguration;
import jakarta.persistence.EntityManager;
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
 * 관리자의 운영자 관리: {@code GET /api/v1/admin/operators}, 계정 찾기, 지정, 빼기.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
class OperatorAdminApiTests {

	static final String OPERATORS = "/api/v1/admin/operators";

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbcTemplate;

	@Autowired
	CommunitySteps steps;

	@Autowired
	TestUsers testUsers;

	@Autowired
	EntityManager entityManager;

	long adminId;

	long target;

	Cookie admin;

	@BeforeEach
	void setUp() throws Exception {
		adminId = steps.createMember("admin@example.com", "운영두더지");
		testUsers.makeAdmin(adminId);
		admin = steps.login(mockMvc, "admin@example.com");
		target = steps.createMember("target@example.com", "두더지왕");
	}

	@Test
	void 운영자가_아니면_403이고_로그인하지_않으면_401이다() throws Exception {
		Cookie user = steps.login(mockMvc, "target@example.com");

		mockMvc.perform(get(OPERATORS).cookie(user))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
		candidate(user, "admin@example.com").andExpect(status().isForbidden());
		grant(user, target).andExpect(status().isForbidden());
		mockMvc.perform(delete(OPERATORS + "/" + adminId).cookie(user)).andExpect(status().isForbidden());
		mockMvc.perform(get(OPERATORS))
				.andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.error.code").value("UNAUTHENTICATED"));
		assertThat(roleOf(target)).isEqualTo("USER");
		assertThat(roleOf(adminId)).isEqualTo("ADMIN");
	}

	@Test
	void 목록은_운영자만_주고_화면에서_지정한_운영자에게만_지정한_사람이_있다() throws Exception {
		steps.createMember("other@example.com", "새벽산책");
		grant(admin, target).andExpect(status().isCreated());
		long gone = steps.createMember("gone@example.com", "떠난두더지");
		testUsers.makeAdmin(gone);
		testUsers.withdraw(gone);

		mockMvc.perform(get(OPERATORS).cookie(admin))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.operators[?(@.user.id == %d)]".formatted(gone)).isEmpty())
				.andExpect(jsonPath("$.data.operators[?(@.user.nickname == '새벽산책')]").isEmpty())
				.andExpect(jsonPath("$.data.operators[?(@.user.id == %d)].email".formatted(adminId))
						.value("admin@example.com"))
				.andExpect(jsonPath("$.data.operators[?(@.user.id == %d)].isMe".formatted(adminId)).value(true))
				.andExpect(jsonPath("$.data.operators[?(@.user.id == %d)].grantedBy".formatted(adminId))
						.value((Object) null))
				.andExpect(jsonPath("$.data.operators[?(@.user.id == %d)].grantedAt".formatted(adminId))
						.value((Object) null))
				.andExpect(jsonPath("$.data.operators[?(@.user.id == %d)].user.nickname".formatted(target))
						.value("두더지왕"))
				.andExpect(jsonPath("$.data.operators[?(@.user.id == %d)].isMe".formatted(target)).value(false))
				.andExpect(jsonPath("$.data.operators[?(@.user.id == %d)].grantedBy.id".formatted(target))
						.value((int) adminId))
				.andExpect(jsonPath("$.data.operators[?(@.user.id == %d)].grantedBy.nickname".formatted(target))
						.value("운영두더지"))
				.andExpect(jsonPath("$.data.operators[?(@.user.id == %d)].grantedAt".formatted(target)).isNotEmpty());
	}

	@Test
	void 계정_찾기는_가입_이메일과_Google_이메일이_정확히_같은_계정을_준다() throws Exception {
		long google = testUsers.createGoogleOnlyUser("mole@gmail.com");
		jdbcTemplate.update("UPDATE user_profile SET nickname = '구글두더지' WHERE user_id = ?", google);
		testUsers.markOnboarded(google);

		candidate(admin, "  Target@Example.com ")
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.userId").value(target))
				.andExpect(jsonPath("$.data.user.nickname").value("두더지왕"))
				.andExpect(jsonPath("$.data.email").value("target@example.com"))
				.andExpect(jsonPath("$.data.isOperator").value(false))
				.andExpect(jsonPath("$.data.canGrant").value(true));
		candidate(admin, "mole@gmail.com")
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.userId").value(google))
				.andExpect(jsonPath("$.data.email").value("mole@gmail.com"))
				.andExpect(jsonPath("$.data.canGrant").value(true));
		candidate(admin, "admin@example.com")
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.isOperator").value(true))
				.andExpect(jsonPath("$.data.canGrant").value(false));
	}

	@Test
	void 계정_찾기는_없거나_일부만_적은_이메일에_404이고_모양이_틀리면_400이다() throws Exception {
		long gone = steps.createMember("gone@example.com", "떠난두더지");
		testUsers.withdraw(gone);

		candidate(admin, "nobody@example.com")
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("OPERATOR_CANDIDATE_NOT_FOUND"));
		candidate(admin, "target@example.co").andExpect(status().isNotFound());
		candidate(admin, "arget@example.com").andExpect(status().isNotFound());
		// DB의 정렬 규칙은 악센트를 가리지 않지만, 글자가 다르면 다른 이메일이다
		candidate(admin, "tárget@example.com").andExpect(status().isNotFound());
		candidate(admin, "gone@example.com").andExpect(status().isNotFound());
		candidate(admin, "target")
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"))
				.andExpect(jsonPath("$.error.fields[0].field").value("email"));
		candidate(admin, "").andExpect(status().isBadRequest());
	}

	@Test
	void 지정하면_역할과_기록이_생기고_다시_로그인해야_관리자_API를_부를_수_있다() throws Exception {
		Cookie before = steps.login(mockMvc, "target@example.com");

		grant(admin, target)
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.data.user.id").value(target))
				.andExpect(jsonPath("$.data.email").value("target@example.com"))
				.andExpect(jsonPath("$.data.isMe").value(false))
				.andExpect(jsonPath("$.data.grantedBy.nickname").value("운영두더지"))
				.andExpect(jsonPath("$.data.grantedAt").isNotEmpty());

		assertThat(roleOf(target)).isEqualTo("ADMIN");
		assertThat(jdbcTemplate.queryForMap("SELECT action, actor_id FROM admin_role_history WHERE user_id = ?", target))
				.containsEntry("action", "GRANTED").containsEntry("actor_id", adminId);
		// 쓰던 세션은 그대로이고 아직 일반 계정이다
		mockMvc.perform(get("/api/v1/me").cookie(before)).andExpect(status().isOk());
		mockMvc.perform(get(OPERATORS).cookie(before)).andExpect(status().isForbidden());
		Cookie after = steps.login(mockMvc, "target@example.com");
		mockMvc.perform(get(OPERATORS).cookie(after))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.operators[?(@.user.id == %d)].isMe".formatted(target)).value(true));
	}

	@Test
	void 지정할_수_없는_계정은_409이고_없는_계정은_404다() throws Exception {
		long notOnboarded = testUsers.createEmailUser("new@example.com", CommunitySteps.PASSWORD);
		long suspended = steps.createMember("bad@example.com", "도배두더지");
		Instant now = Instant.now();
		testUsers.suspend(suspended, adminId, "기타: 도배", now.minus(Duration.ofDays(1)), now.plus(Duration.ofDays(6)),
				null);
		long gone = steps.createMember("gone@example.com", "떠난두더지");
		testUsers.withdraw(gone);

		grant(admin, adminId)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("OPERATOR_ALREADY"));
		grant(admin, notOnboarded)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("OPERATOR_NOT_ALLOWED"));
		grant(admin, suspended)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("OPERATOR_NOT_ALLOWED"));
		grant(admin, gone)
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("USER_NOT_FOUND"));
		grant(admin, 999999)
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("USER_NOT_FOUND"));
		mockMvc.perform(post(OPERATORS).cookie(admin).contentType(MediaType.APPLICATION_JSON).content("{}"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"));
		candidate(admin, "bad@example.com").andExpect(jsonPath("$.data.canGrant").value(false));
		candidate(admin, "new@example.com").andExpect(jsonPath("$.data.canGrant").value(false));
		assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM admin_role_history", Long.class)).isZero();
	}

	@Test
	void 빼면_역할과_세션이_지워지고_다시_로그인하면_일반_계정이다() throws Exception {
		grant(admin, target).andExpect(status().isCreated());
		Cookie operator = steps.login(mockMvc, "target@example.com");
		mockMvc.perform(get(OPERATORS).cookie(operator)).andExpect(status().isOk());

		mockMvc.perform(delete(OPERATORS + "/" + target).cookie(admin))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.success").value(true));

		assertThat(roleOf(target)).isEqualTo("USER");
		assertThat(jdbcTemplate.queryForList(
				"SELECT action FROM admin_role_history WHERE user_id = ? ORDER BY id", String.class, target))
				.containsExactly("GRANTED", "REVOKED");
		mockMvc.perform(get(OPERATORS).cookie(operator))
				.andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.error.code").value("UNAUTHENTICATED"));
		Cookie again = steps.login(mockMvc, "target@example.com");
		mockMvc.perform(get("/api/v1/me").cookie(again)).andExpect(status().isOk());
		mockMvc.perform(get(OPERATORS).cookie(again)).andExpect(status().isForbidden());
		// 뺀 사람의 세션은 그대로이고, 목록에서 빠졌다
		mockMvc.perform(get(OPERATORS).cookie(admin))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.operators[?(@.user.id == %d)]".formatted(target)).isEmpty());
	}

	@Test
	void 자기_자신은_뺄_수_없고_운영자가_아닌_계정은_404다() throws Exception {
		mockMvc.perform(delete(OPERATORS + "/" + adminId).cookie(admin))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("OPERATOR_SELF_REMOVE"));
		mockMvc.perform(delete(OPERATORS + "/" + target).cookie(admin))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("OPERATOR_NOT_FOUND"));
		mockMvc.perform(delete(OPERATORS + "/999999").cookie(admin))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("OPERATOR_NOT_FOUND"));
		assertThat(roleOf(adminId)).isEqualTo("ADMIN");
		// 자기 세션도 그대로다
		mockMvc.perform(get(OPERATORS).cookie(admin)).andExpect(status().isOk());
	}

	@Test
	void 역할이_빠진_뒤에_남은_세션으로는_관리자_API를_부를_수_없다() throws Exception {
		// 빼기와 같은 순간에 로그인해 세션 삭제를 피한 경우: 세션에는 관리자 역할이 남아 있고 DB에서는 빠졌다
		long otherAdmin = steps.createMember("other@example.com", "새벽산책");
		testUsers.makeAdmin(otherAdmin);
		jdbcTemplate.update("UPDATE `user` SET role = 'USER' WHERE id = ?", adminId);
		entityManager.clear();

		grant(admin, target)
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
		mockMvc.perform(delete(OPERATORS + "/" + otherAdmin).cookie(admin))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
		assertThat(roleOf(target)).isEqualTo("USER");
		assertThat(roleOf(otherAdmin)).isEqualTo("ADMIN");
		// 다른 관리자 API도 부를 수 없다(요청마다 DB의 역할을 다시 본다)
		mockMvc.perform(get(OPERATORS).cookie(admin))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
		mockMvc.perform(get("/api/v1/admin/dashboard").cookie(admin)).andExpect(status().isForbidden());
		mockMvc.perform(get("/api/v1/me").cookie(admin)).andExpect(status().isOk());
	}

	private ResultActions candidate(Cookie session, String email) throws Exception {
		return mockMvc.perform(post(OPERATORS + "/candidate").cookie(session)
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
						{ "email": "%s" }
						""".formatted(email)));
	}

	private ResultActions grant(Cookie session, long userId) throws Exception {
		return mockMvc.perform(post(OPERATORS).cookie(session)
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
						{ "userId": %d }
						""".formatted(userId)));
	}

	private String roleOf(long userId) {
		return jdbcTemplate.queryForObject("SELECT role FROM `user` WHERE id = ?", String.class, userId);
	}

}
