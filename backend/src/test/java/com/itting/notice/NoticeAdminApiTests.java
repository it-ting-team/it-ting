package com.itting.notice;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;

import com.itting.support.CommunitySteps;
import com.itting.support.NotificationSteps;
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
import tools.jackson.databind.json.JsonMapper;

/**
 * 관리자의 공지: {@code POST /api/v1/admin/notices}, {@code PUT · DELETE /api/v1/admin/notices/{noticeId}}와 공지 알림.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
class NoticeAdminApiTests {

	static final String NOTICES = "/api/v1/admin/notices";

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbcTemplate;

	@Autowired
	CommunitySteps steps;

	@Autowired
	NotificationSteps notificationSteps;

	@Autowired
	TestUsers testUsers;

	@Autowired
	JsonMapper jsonMapper;

	long adminId;

	long reader;

	Cookie admin;

	Cookie readerSession;

	@BeforeEach
	void setUp() throws Exception {
		adminId = steps.createMember("admin@example.com", "운영두더지");
		testUsers.makeAdmin(adminId);
		admin = steps.login(mockMvc, "admin@example.com");
		reader = steps.createMember("reader@example.com", "두더지왕");
		readerSession = steps.login(mockMvc, "reader@example.com");
	}

	@Test
	void 관리자가_아니면_403이다() throws Exception {
		save(post(NOTICES), readerSession, "NOTICE", "제목", "본문")
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
		save(put(NOTICES + "/1"), readerSession, "NOTICE", "제목", "본문").andExpect(status().isForbidden());
		mockMvc.perform(delete(NOTICES + "/1").cookie(readerSession)).andExpect(status().isForbidden());

		assertThat(count("notice")).isZero();
	}

	@Test
	void 공지를_올리면_사용자_목록에_보이고_공지_알림이_간다() throws Exception {
		long muted = steps.createMember("muted@example.com", "조용한두더지");
		notificationSteps.setting(muted, true, true, true, true, false);
		long gone = steps.createMember("gone@example.com", "떠난두더지");
		testUsers.withdraw(gone);

		long noticeId = id(save(post(NOTICES), admin, "UPDATE", "  모임 캘린더가 새로 생겼어요  ", "첫 줄\n둘째 줄\n")
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.data.category").value("UPDATE"))
				.andExpect(jsonPath("$.data.title").value("모임 캘린더가 새로 생겼어요"))
				.andExpect(jsonPath("$.data.content").value("첫 줄\n둘째 줄"))
				.andExpect(jsonPath("$.data.createdAt").exists()));

		mockMvc.perform(get("/api/v1/notices").cookie(readerSession))
				.andExpect(jsonPath("$.data.totalItems").value(1))
				.andExpect(jsonPath("$.data.items[0].id").value(noticeId))
				.andExpect(jsonPath("$.data.items[0].title").value("모임 캘린더가 새로 생겼어요"));
		// 올린 관리자, 공지 알림을 끈 사람, 탈퇴한 사람은 받지 않는다
		assertThat(receivers(noticeId)).containsExactly(reader);
		mockMvc.perform(get("/api/v1/me/notifications").cookie(readerSession))
				.andExpect(jsonPath("$.data.items[0].type").value("NOTICE_PUBLISHED"))
				.andExpect(jsonPath("$.data.items[0].category").value("NOTICE"))
				.andExpect(jsonPath("$.data.items[0].actor").doesNotExist())
				.andExpect(jsonPath("$.data.items[0].target.type").value("NOTICE"))
				.andExpect(jsonPath("$.data.items[0].target.id").value(noticeId))
				.andExpect(jsonPath("$.data.items[0].target.title").value("모임 캘린더가 새로 생겼어요"));
	}

	@Test
	void 올릴_때_제목이나_본문이_없거나_길거나_분류가_목록에_없으면_400이다() throws Exception {
		save(post(NOTICES), admin, "NOTICE", " ", "본문")
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"))
				.andExpect(jsonPath("$.error.fields[0].field").value("title"));
		save(post(NOTICES), admin, "NOTICE", "가".repeat(101), "본문")
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.fields[0].field").value("title"));
		save(post(NOTICES), admin, "NOTICE", "제목", "")
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.fields[0].field").value("content"));
		save(post(NOTICES), admin, "NOTICE", "제목", "가".repeat(5001))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.fields[0].field").value("content"));
		save(post(NOTICES), admin, "BANNER", "제목", "본문")
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"));

		assertThat(count("notice")).isZero();
		assertThat(count("notification")).isZero();
	}

	@Test
	void 고치면_내용이_바뀌고_올린_시각은_그대로이며_알림은_다시_가지_않는다() throws Exception {
		long noticeId = id(save(post(NOTICES), admin, "NOTICE", "점검 안내", "11월 8일").andExpect(status().isCreated()));
		String createdAt = jdbcTemplate.queryForObject("SELECT created_at FROM notice WHERE id = ?", String.class,
				noticeId);

		save(put(NOTICES + "/" + noticeId), admin, "EVENT", "점검 안내(바뀜)", "11월 9일로 바뀌었어요.")
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.id").value(noticeId))
				.andExpect(jsonPath("$.data.category").value("EVENT"))
				.andExpect(jsonPath("$.data.title").value("점검 안내(바뀜)"));

		steps.flush();
		mockMvc.perform(get("/api/v1/notices/" + noticeId).cookie(readerSession))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.category").value("EVENT"))
				.andExpect(jsonPath("$.data.content").value("11월 9일로 바뀌었어요."));
		assertThat(jdbcTemplate.queryForObject("SELECT created_at FROM notice WHERE id = ?", String.class, noticeId))
				.isEqualTo(createdAt);
		assertThat(receivers(noticeId)).containsExactly(reader);
		save(put(NOTICES + "/" + noticeId), admin, "EVENT", "", "본문")
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"));
	}

	@Test
	void 지우면_목록에서_빠지고_상세가_404이며_알림은_남는다() throws Exception {
		long noticeId = id(save(post(NOTICES), admin, "NOTICE", "잘못 올린 공지", "본문").andExpect(status().isCreated()));

		mockMvc.perform(delete(NOTICES + "/" + noticeId).cookie(admin))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.success").value(true));

		steps.flush();
		mockMvc.perform(get("/api/v1/notices").cookie(readerSession))
				.andExpect(jsonPath("$.data.totalItems").value(0));
		mockMvc.perform(get("/api/v1/notices/" + noticeId).cookie(readerSession))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("NOTICE_NOT_FOUND"));
		assertThat(jdbcTemplate.queryForObject("SELECT deleted_at IS NOT NULL FROM notice WHERE id = ?", Boolean.class,
				noticeId)).isTrue();
		assertThat(receivers(noticeId)).containsExactly(reader);
	}

	@Test
	void 없거나_지운_공지는_고치거나_지울_수_없다() throws Exception {
		long noticeId = id(save(post(NOTICES), admin, "NOTICE", "공지", "본문").andExpect(status().isCreated()));
		mockMvc.perform(delete(NOTICES + "/" + noticeId).cookie(admin)).andExpect(status().isOk());
		steps.flush();

		save(put(NOTICES + "/" + noticeId), admin, "NOTICE", "다시", "본문")
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("NOTICE_NOT_FOUND"));
		mockMvc.perform(delete(NOTICES + "/" + noticeId).cookie(admin))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("NOTICE_NOT_FOUND"));
		save(put(NOTICES + "/999999"), admin, "NOTICE", "없는 공지", "본문")
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("NOTICE_NOT_FOUND"));
		mockMvc.perform(delete(NOTICES + "/999999").cookie(admin))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("NOTICE_NOT_FOUND"));
	}

	private ResultActions save(org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request,
			Cookie caller, String category, String title, String content) throws Exception {
		String body = jsonMapper.writeValueAsString(
				java.util.Map.of("category", category, "title", title, "content", content));
		return mockMvc.perform(request.cookie(caller).contentType(MediaType.APPLICATION_JSON).content(body));
	}

	private long id(ResultActions result) throws Exception {
		return jsonMapper.readTree(result.andReturn().getResponse().getContentAsString()).at("/data/id").asLong();
	}

	private List<Long> receivers(long noticeId) {
		steps.flush();
		return jdbcTemplate.queryForList("""
				SELECT user_id FROM notification
				WHERE type = 'NOTICE_PUBLISHED' AND target_type = 'NOTICE' AND target_id = ? ORDER BY user_id
				""", Long.class, noticeId);
	}

	private long count(String table) {
		return jdbcTemplate.queryForObject("SELECT COUNT(*) FROM " + table, Long.class);
	}

}
