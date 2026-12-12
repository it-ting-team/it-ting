package com.itting.community;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;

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
 * 관리자의 신고 처리: {@code GET /api/v1/admin/report-targets}, 상세, {@code POST …/actions}.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
class ReportAdminApiTests {

	static final String TARGETS = "/api/v1/admin/report-targets";

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbcTemplate;

	@Autowired
	CommunitySteps steps;

	@Autowired
	TestUsers testUsers;

	long adminId;

	long author;

	long first;

	long second;

	long third;

	long fourth;

	long fifth;

	Cookie admin;

	@BeforeEach
	void setUp() throws Exception {
		adminId = steps.createMember("admin@example.com", "운영두더지");
		testUsers.makeAdmin(adminId);
		admin = steps.login(mockMvc, "admin@example.com");
		author = steps.createMember("author@example.com", "두더지왕");
		first = steps.createMember("first@example.com", "새벽산책");
		second = steps.createMember("second@example.com", "점심러버");
		third = steps.createMember("third@example.com", "저녁노을");
		fourth = steps.createMember("fourth@example.com", "밤하늘별");
		fifth = steps.createMember("fifth@example.com", "아침햇살");
	}

	@Test
	void 관리자가_아니면_403이고_틀린_status는_400이다() throws Exception {
		Cookie user = steps.login(mockMvc, "author@example.com");

		mockMvc.perform(get(TARGETS).cookie(user))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
		mockMvc.perform(get(TARGETS + "/POST/1").cookie(user))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
		mockMvc.perform(get(TARGETS + "/POST/1"))
				.andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.error.code").value("UNAUTHENTICATED"));
		mockMvc.perform(post(TARGETS + "/POST/1/actions").cookie(user).contentType(MediaType.APPLICATION_JSON)
						.content(body("DISMISS", "사유")))
				.andExpect(status().isForbidden());
		mockMvc.perform(get(TARGETS).cookie(admin).param("status", "DONE"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"));
		mockMvc.perform(get(TARGETS).cookie(admin).param("size", "51"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"));
	}

	@Test
	void 목록은_신고를_대상별로_묶고_최근에_신고받은_것부터_준다() throws Exception {
		long hiddenPost = steps.insertPost(author, "FREE", "HIDDEN", "가려진 글", "홍보 본문", Instant.now());
		steps.insertReport(first, "POST", hiddenPost);
		steps.insertReport(second, "POST", hiddenPost);
		steps.insertReport(third, "POST", hiddenPost);
		long postId = steps.insertPost(first, "FREE", "글", "본문", Instant.now());
		long commentId = steps.comment(postId, author, null, "PUBLIC");
		steps.insertReport(second, "COMMENT", commentId);
		steps.insertReport(first, "MEMBER", author);

		mockMvc.perform(get(TARGETS).cookie(admin))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.totalItems").value(3))
				.andExpect(jsonPath("$.data.totalPages").value(1))
				.andExpect(jsonPath("$.data.items.length()").value(3))
				.andExpect(jsonPath("$.data.items[0].targetType").value("MEMBER"))
				.andExpect(jsonPath("$.data.items[0].targetId").value(author))
				.andExpect(jsonPath("$.data.items[0].targetState").value("PUBLIC"))
				.andExpect(jsonPath("$.data.items[0].content").doesNotExist())
				.andExpect(jsonPath("$.data.items[0].owner.nickname").value("두더지왕"))
				.andExpect(jsonPath("$.data.items[0].allowedActions.length()").value(1))
				.andExpect(jsonPath("$.data.items[0].allowedActions[0]").value("DISMISS"))
				.andExpect(jsonPath("$.data.items[1].targetType").value("COMMENT"))
				.andExpect(jsonPath("$.data.items[1].postId").value(postId))
				.andExpect(jsonPath("$.data.items[1].content").value("댓글입니다"))
				.andExpect(jsonPath("$.data.items[1].reportCount").value(1))
				.andExpect(jsonPath("$.data.items[1].allowedActions[0]").value("DISMISS"))
				.andExpect(jsonPath("$.data.items[1].allowedActions[1]").value("DELETE"))
				.andExpect(jsonPath("$.data.items[2].targetType").value("POST"))
				.andExpect(jsonPath("$.data.items[2].targetId").value(hiddenPost))
				.andExpect(jsonPath("$.data.items[2].targetState").value("HIDDEN"))
				.andExpect(jsonPath("$.data.items[2].title").value("가려진 글"))
				.andExpect(jsonPath("$.data.items[2].content").value("홍보 본문"))
				.andExpect(jsonPath("$.data.items[2].reportCount").value(3))
				.andExpect(jsonPath("$.data.items[2].reasons.length()").value(1))
				.andExpect(jsonPath("$.data.items[2].reasons[0]").value("SPAM"))
				.andExpect(jsonPath("$.data.items[2].status").value("OPEN"))
				.andExpect(jsonPath("$.data.items[2].allowedActions[0]").value("RESTORE"))
				.andExpect(jsonPath("$.data.items[2].allowedActions[1]").value("DELETE"))
				.andExpect(jsonPath("$.data.items[2].ownerHistory.actionedCount").value(0))
				.andExpect(jsonPath("$.data.items[2].ownerHistory.suspensionCount").value(0))
				.andExpect(jsonPath("$.data.items[2].lastAction").doesNotExist())
				.andExpect(jsonPath("$.data.items[2].owner.email").doesNotExist());
		mockMvc.perform(get(TARGETS).cookie(admin).param("status", "CLOSED"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.totalItems").value(0))
				.andExpect(jsonPath("$.data.totalPages").value(0));
		mockMvc.perform(get(TARGETS).cookie(admin).param("size", "2").param("page", "2"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.items.length()").value(1))
				.andExpect(jsonPath("$.data.totalPages").value(2));
	}

	@Test
	void 상세는_고치기_전_버전과_신고_하나하나를_주고_신고받은_적이_없으면_404다() throws Exception {
		long postId = steps.insertPost(author, "FREE", "처음 제목", "처음 본문", Instant.now());
		long reportId = steps.insertReport(first, "POST", postId);
		steps.addVersion(postId, 2, "고친 제목", "고친 본문", Instant.now());
		long clean = steps.insertPost(author, "FREE", "글", "본문", Instant.now());

		mockMvc.perform(get(TARGETS + "/POST/" + postId).cookie(admin))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.target.title").value("고친 제목"))
				.andExpect(jsonPath("$.data.versions.length()").value(2))
				.andExpect(jsonPath("$.data.versions[0].version").value(1))
				.andExpect(jsonPath("$.data.versions[0].title").value("처음 제목"))
				.andExpect(jsonPath("$.data.versions[1].content").value("고친 본문"))
				.andExpect(jsonPath("$.data.reports.length()").value(1))
				.andExpect(jsonPath("$.data.reports[0].id").value(reportId))
				.andExpect(jsonPath("$.data.reports[0].reason").value("SPAM"))
				.andExpect(jsonPath("$.data.reports[0].targetVersion").value(1))
				.andExpect(jsonPath("$.data.reports[0].closing").doesNotExist())
				.andExpect(jsonPath("$.data.reports[0].reporter.id").value(first))
				.andExpect(jsonPath("$.data.restores.length()").value(0));
		mockMvc.perform(get(TARGETS + "/POST/" + clean).cookie(admin))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("REPORT_TARGET_NOT_FOUND"));
		mockMvc.perform(get(TARGETS + "/NOTE/" + postId).cookie(admin))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"));
	}

	@Test
	void 상세는_신고마다_신고한_사람을_닉네임과_소속으로_주고_계정_정보는_담지_않는다() throws Exception {
		long postId = steps.insertPost(author, "FREE", "HIDDEN", "가려진 글", "본문", Instant.now());
		steps.insertReport(first, "POST", postId);
		steps.insertReport(second, "POST", postId);
		steps.insertReport(third, "POST", postId);
		testUsers.withdraw(third);

		mockMvc.perform(get(TARGETS + "/POST/" + postId).cookie(admin))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.reports.length()").value(3))
				.andExpect(jsonPath("$.data.reports[0].reporter.id").value(first))
				.andExpect(jsonPath("$.data.reports[0].reporter.nickname").value("새벽산책"))
				.andExpect(jsonPath("$.data.reports[0].reporter.campusName").value("서울"))
				.andExpect(jsonPath("$.data.reports[0].reporter.generation").value(15))
				.andExpect(jsonPath("$.data.reports[0].reporter.floor").value(2))
				.andExpect(jsonPath("$.data.reports[0].reporter.isWithdrawn").value(false))
				.andExpect(jsonPath("$.data.reports[0].reporter.email").doesNotExist())
				.andExpect(jsonPath("$.data.reports[0].reporter.googleEmail").doesNotExist())
				.andExpect(jsonPath("$.data.reports[0].reporter.mattermostId").doesNotExist())
				.andExpect(jsonPath("$.data.reports[1].reporter.id").value(second))
				.andExpect(jsonPath("$.data.reports[1].reporter.nickname").value("점심러버"))
				// 탈퇴한 신고자: 계정 번호와 탈퇴 표시만 남는다
				.andExpect(jsonPath("$.data.reports[2].reporter.id").value(third))
				.andExpect(jsonPath("$.data.reports[2].reporter.isWithdrawn").value(true))
				.andExpect(jsonPath("$.data.reports[2].reporter.nickname").doesNotExist())
				.andExpect(jsonPath("$.data.reports[2].reporter.campusName").doesNotExist());

		// 목록의 한 줄에는 신고한 사람을 담지 않는다(대상 목록, 사용자 조치의 받은 신고)
		mockMvc.perform(get(TARGETS).cookie(admin))
				.andExpect(jsonPath("$.data.items.length()").value(1))
				.andExpect(jsonPath("$.data.items[0].reporter").doesNotExist())
				.andExpect(jsonPath("$.data.items[0].reporters").doesNotExist());
		mockMvc.perform(get(TARGETS).cookie(admin).param("ownerId", String.valueOf(author)))
				.andExpect(jsonPath("$.data.items.length()").value(1))
				.andExpect(jsonPath("$.data.items[0].reporter").doesNotExist())
				.andExpect(jsonPath("$.data.items[0].reporters").doesNotExist());

		// 닫은 신고에도 신고한 사람이 남는다
		handle("POST", postId, "RESTORE", "문제없는 글").andExpect(status().isOk());
		steps.flush();
		mockMvc.perform(get(TARGETS + "/POST/" + postId).cookie(admin))
				.andExpect(jsonPath("$.data.reports[0].closing.result").value("DISMISSED"))
				.andExpect(jsonPath("$.data.reports[0].reporter.nickname").value("새벽산책"))
				.andExpect(jsonPath("$.data.reports[2].reporter.isWithdrawn").value(true));
	}

	@Test
	void 사용자_신고와_방명록_글_신고에도_신고한_사람을_준다() throws Exception {
		steps.insertReport(first, "MEMBER", author);
		long burrowId = steps.insertBurrow(second);
		long entryId = steps.insertGuestbook(burrowId, author, "PUBLIC");
		steps.insertReport(third, "GUESTBOOK", entryId);

		mockMvc.perform(get(TARGETS + "/MEMBER/" + author).cookie(admin))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.target.owner.id").value(author))
				.andExpect(jsonPath("$.data.reports[0].reporter.id").value(first))
				.andExpect(jsonPath("$.data.reports[0].reporter.nickname").value("새벽산책"));
		mockMvc.perform(get(TARGETS + "/GUESTBOOK/" + entryId).cookie(admin))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.reports[0].reporter.id").value(third))
				.andExpect(jsonPath("$.data.reports[0].reporter.nickname").value("저녁노을"));
	}

	@Test
	void 신고당한_사람이_부른_관리자_자신이면_신고한_사람을_주지_않고_다른_관리자에게는_준다() throws Exception {
		long myPost = steps.insertPost(adminId, "FREE", "관리자의 글", "본문", Instant.now());
		steps.insertReport(first, "POST", myPost);
		steps.insertReport(second, "MEMBER", adminId);
		long otherAdminId = steps.createMember("other-admin@example.com", "다른운영자");
		testUsers.makeAdmin(otherAdminId);
		Cookie otherAdmin = steps.login(mockMvc, "other-admin@example.com");

		// 필드를 빼지 않고 null로 준다. 신고의 나머지 내용은 그대로 보인다
		mockMvc.perform(get(TARGETS + "/POST/" + myPost).cookie(admin))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.target.owner.id").value(adminId))
				.andExpect(jsonPath("$.data.reports.length()").value(1))
				.andExpect(jsonPath("$.data.reports[0].reason").value("SPAM"))
				.andExpect(jsonPath("$.data.reports[0].reporter").value(nullValue()));
		mockMvc.perform(get(TARGETS + "/MEMBER/" + adminId).cookie(admin))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.reports[0].reporter").value(nullValue()));

		mockMvc.perform(get(TARGETS + "/POST/" + myPost).cookie(otherAdmin))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.reports[0].reporter.id").value(first))
				.andExpect(jsonPath("$.data.reports[0].reporter.nickname").value("새벽산책"));
		mockMvc.perform(get(TARGETS + "/MEMBER/" + adminId).cookie(otherAdmin))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.reports[0].reporter.nickname").value("점심러버"));
	}

	@Test
	void 쓴_사람이_지운_방명록_글은_신고당한_사람을_알_수_없어_어느_관리자에게도_신고한_사람을_주지_않는다() throws Exception {
		long burrowId = steps.insertBurrow(second);
		long entryId = steps.insertGuestbook(burrowId, adminId, "PUBLIC");
		steps.insertReport(first, "GUESTBOOK", entryId);
		long otherAdminId = steps.createMember("other-admin@example.com", "다른운영자");
		testUsers.makeAdmin(otherAdminId);
		Cookie otherAdmin = steps.login(mockMvc, "other-admin@example.com");

		// 지우기 전: 글을 쓴 관리자에게는 가리고 다른 관리자에게는 준다
		mockMvc.perform(get(TARGETS + "/GUESTBOOK/" + entryId).cookie(admin))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.target.owner.id").value(adminId))
				.andExpect(jsonPath("$.data.reports[0].reporter").value(nullValue()));
		mockMvc.perform(get(TARGETS + "/GUESTBOOK/" + entryId).cookie(otherAdmin))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.reports[0].reporter.id").value(first));

		// 쓴 사람이 글을 지우면 줄이 없어져 누가 쓴 글인지 알 수 없다
		mockMvc.perform(delete("/api/v1/guestbook-entries/{id}", entryId).cookie(admin))
				.andExpect(status().isOk());
		steps.flush();
		assertThat(count("SELECT COUNT(*) FROM guestbook_entry WHERE id = ?", entryId)).isZero();

		// (가) 글을 쓴 관리자에게도 (나) 다른 관리자에게도 신고한 사람을 주지 않는다. 신고의 나머지 내용은 그대로 보인다
		for (Cookie caller : new Cookie[] { admin, otherAdmin }) {
			mockMvc.perform(get(TARGETS + "/GUESTBOOK/" + entryId).cookie(caller))
					.andExpect(status().isOk())
					.andExpect(jsonPath("$.data.target.owner").value(nullValue()))
					.andExpect(jsonPath("$.data.reports.length()").value(1))
					.andExpect(jsonPath("$.data.reports[0].reason").value("SPAM"))
					.andExpect(jsonPath("$.data.reports[0].reporter").value(nullValue()));
		}
	}

	@Test
	void 복구하면_다시_보이고_신고를_모두_닫으며_그_뒤의_신고는_0부터_센다() throws Exception {
		long postId = steps.insertPost(author, "FREE", "HIDDEN", "가려진 글", "본문", Instant.now());
		steps.insertReport(first, "POST", postId);
		steps.insertReport(second, "POST", postId);
		long last = steps.insertReport(third, "POST", postId);

		handle("POST", postId, "RESTORE", "  문제없는 글  ").andExpect(status().isOk());
		steps.flush();

		assertThat(statusOf("post", postId)).isEqualTo("PUBLIC");
		assertThat(count("SELECT COUNT(*) FROM report WHERE target_id = ? AND status = 'RESOLVED'", postId))
				.isEqualTo(3);
		assertThat(jdbcTemplate.queryForMap("""
				SELECT admin_id, reason, restored_through_report_id, target_owner_id FROM report_action
				WHERE action_type = 'TARGET_RESTORED' AND target_type = 'POST' AND target_id = ?
				""", postId)).containsEntry("admin_id", adminId).containsEntry("reason", "문제없는 글")
				.containsEntry("restored_through_report_id", last).containsEntry("target_owner_id", author);
		assertThat(count("SELECT COUNT(*) FROM report_action WHERE action_type = 'REPORT_DISMISSED' AND admin_id = ?",
				adminId)).isEqualTo(3);
		mockMvc.perform(get(TARGETS).cookie(admin).param("status", "CLOSED"))
				.andExpect(jsonPath("$.data.items.length()").value(1))
				.andExpect(jsonPath("$.data.items[0].status").value("CLOSED"))
				.andExpect(jsonPath("$.data.items[0].reportCount").value(3))
				.andExpect(jsonPath("$.data.items[0].allowedActions.length()").value(0))
				.andExpect(jsonPath("$.data.items[0].lastAction.action").value("RESTORE"))
				.andExpect(jsonPath("$.data.items[0].lastAction.reason").value("문제없는 글"))
				.andExpect(jsonPath("$.data.items[0].lastAction.admin.nickname").value("운영두더지"));
		mockMvc.perform(get(TARGETS + "/POST/" + postId).cookie(admin))
				.andExpect(jsonPath("$.data.restores.length()").value(1))
				.andExpect(jsonPath("$.data.reports[0].closing.result").value("DISMISSED"));

		// 다시 0부터: 새 신고 2건까지는 보이고 3번째에 가려진다
		steps.insertReport(fourth, "POST", postId);
		steps.insertReport(fifth, "POST", postId);
		assertThat(statusOf("post", postId)).isEqualTo("PUBLIC");
		long sixth = steps.createMember("sixth@example.com", "한밤의달");
		report(steps.login(mockMvc, "sixth@example.com"), "POST", postId).andExpect(status().isCreated());
		steps.flush();
		assertThat(sixth).isPositive();
		assertThat(statusOf("post", postId)).isEqualTo("HIDDEN");
	}

	@Test
	void 문제없음으로_닫으면_대상은_그대로이고_그_뒤의_신고는_0부터_센다() throws Exception {
		long postId = steps.insertPost(author, "FREE", "글", "본문", Instant.now());
		steps.insertReport(first, "POST", postId);
		steps.insertReport(second, "POST", postId);

		handle("POST", postId, "DISMISS", "문제없음").andExpect(status().isOk());
		steps.flush();

		assertThat(statusOf("post", postId)).isEqualTo("PUBLIC");
		assertThat(count("SELECT COUNT(*) FROM report_action WHERE action_type = 'REPORT_DISMISSED' AND admin_id = ?",
				adminId)).isEqualTo(2);
		assertThat(count("SELECT COUNT(*) FROM report_action WHERE action_type = 'TARGET_RESTORED'")).isZero();
		mockMvc.perform(get(TARGETS).cookie(admin).param("status", "CLOSED"))
				.andExpect(jsonPath("$.data.items[0].lastAction.action").value("DISMISS"));

		// 닫은 신고 2건은 세지 않는다: 새 신고 2건까지는 보이고 3번째에 가려진다
		report(steps.login(mockMvc, "third@example.com"), "POST", postId).andExpect(status().isCreated());
		report(steps.login(mockMvc, "fourth@example.com"), "POST", postId).andExpect(status().isCreated());
		steps.flush();
		assertThat(statusOf("post", postId)).isEqualTo("PUBLIC");
		mockMvc.perform(get(TARGETS).cookie(admin))
				.andExpect(jsonPath("$.data.items[0].reportCount").value(2))
				.andExpect(jsonPath("$.data.items[0].lastAction.action").value("DISMISS"));
		report(steps.login(mockMvc, "fifth@example.com"), "POST", postId).andExpect(status().isCreated());
		steps.flush();
		assertThat(statusOf("post", postId)).isEqualTo("HIDDEN");
	}

	@Test
	void 글을_삭제하면_댓글까지_지워지고_작성자의_이력에_잡힌다() throws Exception {
		long postId = steps.insertPost(author, "FREE", "글", "본문", Instant.now());
		long commentId = steps.comment(postId, first, null, "PUBLIC");
		steps.insertReport(first, "POST", postId);
		long other = steps.insertPost(author, "FREE", "다른 글", "본문", Instant.now());
		steps.insertReport(second, "POST", other);

		handle("POST", postId, "DELETE", "홍보 글").andExpect(status().isOk());
		steps.flush();

		assertThat(statusOf("post", postId)).isEqualTo("DELETED");
		assertThat(statusOf("comment", commentId)).isEqualTo("DELETED");
		assertThat(jdbcTemplate.queryForMap("SELECT action_type, target_owner_id FROM report_action WHERE admin_id = ?",
				adminId)).containsEntry("action_type", "REPORT_ACTIONED").containsEntry("target_owner_id", author);
		mockMvc.perform(get(TARGETS).cookie(admin))
				.andExpect(jsonPath("$.data.items.length()").value(1))
				.andExpect(jsonPath("$.data.items[0].targetId").value(other))
				.andExpect(jsonPath("$.data.items[0].ownerHistory.actionedCount").value(1));
		mockMvc.perform(get(TARGETS).cookie(admin).param("status", "CLOSED"))
				.andExpect(jsonPath("$.data.items[0].targetState").value("DELETED"))
				.andExpect(jsonPath("$.data.items[0].lastAction.action").value("DELETE"));
	}

	@Test
	void 댓글을_삭제하면_답글까지_지워진다() throws Exception {
		long postId = steps.insertPost(author, "FREE", "글", "본문", Instant.now());
		long commentId = steps.comment(postId, author, null, "HIDDEN");
		long replyId = steps.comment(postId, first, commentId, "PUBLIC");
		steps.insertReport(first, "COMMENT", commentId);

		handle("COMMENT", commentId, "DELETE", "욕설").andExpect(status().isOk());
		steps.flush();

		assertThat(statusOf("comment", commentId)).isEqualTo("DELETED");
		assertThat(statusOf("comment", replyId)).isEqualTo("DELETED");
		assertThat(statusOf("post", postId)).isEqualTo("PUBLIC");
	}

	@Test
	void 글을_삭제하면_함께_지워진_댓글과_답글의_신고도_문제없음으로_닫힌다() throws Exception {
		long postId = steps.insertPost(author, "FREE", "글", "본문", Instant.now());
		long commentId = steps.comment(postId, first, null, "PUBLIC");
		long replyId = steps.comment(postId, second, commentId, "PUBLIC");
		long alreadyDeleted = steps.comment(postId, third, null, "DELETED");
		steps.insertReport(fourth, "POST", postId);
		steps.insertReport(fourth, "COMMENT", commentId);
		steps.insertReport(fifth, "COMMENT", commentId);
		steps.insertReport(fourth, "COMMENT", replyId);
		steps.insertReport(fourth, "COMMENT", alreadyDeleted);
		long otherPost = steps.insertPost(author, "FREE", "다른 글", "본문", Instant.now());
		long otherComment = steps.comment(otherPost, first, null, "PUBLIC");
		steps.insertReport(fourth, "COMMENT", otherComment);

		handle("POST", postId, "DELETE", "홍보 글").andExpect(status().isOk());
		steps.flush();

		assertThat(openReports("COMMENT", commentId)).isZero();
		assertThat(openReports("COMMENT", replyId)).isZero();
		assertThat(openReports("COMMENT", alreadyDeleted)).as("그 전에 지워져 있던 댓글의 신고는 그대로다").isEqualTo(1);
		assertThat(openReports("COMMENT", otherComment)).as("다른 글의 댓글 신고는 그대로다").isEqualTo(1);
		assertThat(jdbcTemplate.queryForList("""
				SELECT a.action_type, a.reason, a.admin_id, a.target_owner_id FROM report_action a
				JOIN report r ON r.id = a.report_id
				WHERE r.target_type = 'COMMENT' ORDER BY a.id
				""")).hasSize(3).allSatisfy(row -> assertThat(row).containsEntry("action_type", "REPORT_DISMISSED")
						.containsEntry("reason", "홍보 글").containsEntry("admin_id", adminId))
				.extracting(row -> row.get("target_owner_id")).containsExactly(first, first, second);
		// 댓글을 쓴 사람의 "신고로 삭제된 횟수"는 늘지 않는다. 글을 쓴 사람만 1이다.
		assertThat(count("SELECT COUNT(*) FROM report_action WHERE action_type = 'REPORT_ACTIONED' AND target_owner_id = ?",
				first)).isZero();
		assertThat(count("SELECT COUNT(*) FROM report_action WHERE action_type = 'REPORT_ACTIONED' AND target_owner_id = ?",
				author)).isEqualTo(1);
		// 열린 목록에는 손대지 않은 두 대상만 남는다.
		mockMvc.perform(get(TARGETS).cookie(admin))
				.andExpect(jsonPath("$.data.items.length()").value(2))
				.andExpect(jsonPath("$.data.items[*].targetId").value(containsInAnyOrder((int) alreadyDeleted,
						(int) otherComment)));
	}

	@Test
	void 댓글을_삭제하면_함께_지워진_답글의_신고도_닫히고_답글을_삭제할_때는_다른_신고가_그대로다() throws Exception {
		long postId = steps.insertPost(author, "FREE", "글", "본문", Instant.now());
		long commentId = steps.comment(postId, author, null, "PUBLIC");
		long replyId = steps.comment(postId, first, commentId, "PUBLIC");
		long sibling = steps.comment(postId, second, commentId, "PUBLIC");
		long otherComment = steps.comment(postId, third, null, "PUBLIC");
		steps.insertReport(fourth, "COMMENT", replyId);
		steps.insertReport(fourth, "COMMENT", sibling);
		steps.insertReport(fourth, "COMMENT", commentId);
		steps.insertReport(fourth, "COMMENT", otherComment);

		// 답글 하나만 지우면 다른 신고는 그대로다.
		handle("COMMENT", replyId, "DELETE", "욕설").andExpect(status().isOk());
		steps.flush();
		assertThat(openReports("COMMENT", sibling)).isEqualTo(1);
		assertThat(openReports("COMMENT", commentId)).isEqualTo(1);
		assertThat(count("SELECT COUNT(*) FROM report_action")).isEqualTo(1);

		// 맨 위 댓글을 지우면 남아 있던 답글의 신고도 닫힌다. 다른 댓글의 신고는 그대로다.
		handle("COMMENT", commentId, "DELETE", "도배").andExpect(status().isOk());
		steps.flush();
		assertThat(statusOf("comment", sibling)).isEqualTo("DELETED");
		assertThat(openReports("COMMENT", sibling)).isZero();
		assertThat(openReports("COMMENT", otherComment)).isEqualTo(1);
		assertThat(jdbcTemplate.queryForMap("""
				SELECT a.action_type, a.reason, a.target_owner_id FROM report_action a
				JOIN report r ON r.id = a.report_id WHERE r.target_id = ?
				""", sibling)).containsEntry("action_type", "REPORT_DISMISSED").containsEntry("reason", "도배")
				.containsEntry("target_owner_id", second);
		assertThat(count("SELECT COUNT(*) FROM report_action")).as("이미 닫힌 답글 신고에는 기록이 더 생기지 않는다").isEqualTo(3);
	}

	@Test
	void 가려진_방명록_글을_복구하거나_지울_수_있고_지운_뒤에도_쓴_사람을_안다() throws Exception {
		long burrowId = steps.insertBurrow(first);
		long restored = steps.insertGuestbook(burrowId, author, "HIDDEN");
		steps.insertReport(second, "GUESTBOOK", restored);
		long deleted = steps.insertGuestbook(burrowId, author, "HIDDEN");
		steps.insertReport(second, "GUESTBOOK", deleted);

		handle("GUESTBOOK", restored, "RESTORE", "문제없는 글").andExpect(status().isOk());
		handle("GUESTBOOK", deleted, "DELETE", "도배").andExpect(status().isOk());
		steps.flush();

		assertThat(statusOf("guestbook_entry", restored)).isEqualTo("PUBLIC");
		assertThat(count("SELECT COUNT(*) FROM guestbook_entry WHERE id = ?", deleted)).isZero();
		mockMvc.perform(get(TARGETS + "/GUESTBOOK/" + deleted).cookie(admin))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.target.targetState").value("DELETED"))
				.andExpect(jsonPath("$.data.target.content").doesNotExist())
				.andExpect(jsonPath("$.data.target.owner.nickname").value("두더지왕"))
				.andExpect(jsonPath("$.data.target.ownerHistory.actionedCount").value(1))
				.andExpect(jsonPath("$.data.reports[0].closing.result").value("ACTIONED"));
	}

	@Test
	void 사용자_신고는_문제없음으로만_닫는다() throws Exception {
		steps.insertReport(first, "MEMBER", author);

		handle("MEMBER", author, "DELETE", "사유")
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("REPORT_ACTION_NOT_ALLOWED"));
		handle("MEMBER", author, "DISMISS", "문제없음").andExpect(status().isOk());
		steps.flush();

		assertThat(count("SELECT COUNT(*) FROM report WHERE target_type = 'MEMBER' AND status = 'RESOLVED'"))
				.isEqualTo(1);
		assertThat(count("SELECT COUNT(*) FROM `user` WHERE id = ? AND status = 'ACTIVE'", author)).isEqualTo(1);
	}

	@Test
	void 지금_상태에서_할_수_없는_처리는_409이고_아무것도_바뀌지_않는다() throws Exception {
		long publicPost = steps.insertPost(author, "FREE", "글", "본문", Instant.now());
		steps.insertReport(first, "POST", publicPost);
		long hiddenPost = steps.insertPost(author, "FREE", "HIDDEN", "가려진 글", "본문", Instant.now());
		steps.insertReport(first, "POST", hiddenPost);
		long deletedPost = steps.insertPost(author, "FREE", "DELETED", "지운 글", "본문", Instant.now());
		steps.insertReport(first, "POST", deletedPost);

		handle("POST", publicPost, "RESTORE", "사유")
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("REPORT_ACTION_NOT_ALLOWED"));
		handle("POST", hiddenPost, "DISMISS", "사유")
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("REPORT_ACTION_NOT_ALLOWED"));
		handle("POST", deletedPost, "DELETE", "사유")
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("REPORT_ACTION_NOT_ALLOWED"));
		steps.flush();

		assertThat(count("SELECT COUNT(*) FROM report WHERE status = 'RESOLVED'")).isZero();
		assertThat(count("SELECT COUNT(*) FROM report_action")).isZero();
		assertThat(statusOf("post", hiddenPost)).isEqualTo("HIDDEN");
		handle("POST", deletedPost, "DISMISS", "이미 지운 글").andExpect(status().isOk());
	}

	@Test
	void 이미_처리했으면_409이고_신고받은_적이_없으면_404이며_사유가_없으면_400이다() throws Exception {
		long postId = steps.insertPost(author, "FREE", "글", "본문", Instant.now());
		steps.insertReport(first, "POST", postId);
		long clean = steps.insertPost(author, "FREE", "글", "본문", Instant.now());

		handle("POST", postId, "DISMISS", " ")
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"))
				.andExpect(jsonPath("$.error.fields[0].field").value("reason"));
		handle("POST", postId, "DISMISS", "가".repeat(201))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"));
		mockMvc.perform(post(TARGETS + "/POST/" + postId + "/actions").cookie(admin)
						.contentType(MediaType.APPLICATION_JSON).content("{ \"action\": \"HIDE\", \"reason\": \"사유\" }"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"));
		handle("POST", clean, "DISMISS", "사유")
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("REPORT_TARGET_NOT_FOUND"));

		handle("POST", postId, "DISMISS", "문제없음").andExpect(status().isOk());
		handle("POST", postId, "DISMISS", "문제없음")
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("REPORT_ALREADY_HANDLED"));
		steps.flush();
		assertThat(count("SELECT COUNT(*) FROM report_action")).isEqualTo(1);
	}

	private ResultActions handle(String targetType, long targetId, String action, String reason) throws Exception {
		return mockMvc.perform(post(TARGETS + "/" + targetType + "/" + targetId + "/actions").cookie(admin)
				.contentType(MediaType.APPLICATION_JSON).content(body(action, reason)));
	}

	private ResultActions report(Cookie reporter, String targetType, long targetId) throws Exception {
		return mockMvc.perform(post("/api/v1/reports").cookie(reporter).contentType(MediaType.APPLICATION_JSON)
				.content("""
						{ "targetType": "%s", "targetId": %d, "reason": "SPAM" }
						""".formatted(targetType, targetId)));
	}

	private static String body(String action, String reason) {
		return """
				{ "action": "%s", "reason": "%s" }
				""".formatted(action, reason);
	}

	private String statusOf(String table, long id) {
		return jdbcTemplate.queryForObject("SELECT status FROM " + table + " WHERE id = ?", String.class, id);
	}

	private long openReports(String targetType, long targetId) {
		return count("SELECT COUNT(*) FROM report WHERE target_type = ? AND target_id = ? AND status = 'RECEIVED'",
				targetType, targetId);
	}

	private long count(String sql, Object... args) {
		return jdbcTemplate.queryForObject(sql, Long.class, args);
	}

}
