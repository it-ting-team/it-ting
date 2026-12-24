package com.itting.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import com.itting.support.Members;
import com.itting.support.Members.Member;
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
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

/**
 * {@code PATCH /api/v1/me/mole}, {@code PATCH /api/v1/me/profile}.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
class MyProfileApiTests {

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbcTemplate;

	@Autowired
	TestUsers testUsers;

	@Autowired
	OnboardingSteps steps;

	/** 테스트 트랜잭션 안에서는 API가 커밋하지 않으므로, SQL로 확인하기 전에 JPA가 미뤄 둔 변경을 DB에 쓴다. */
	@PersistenceContext
	EntityManager entityManager;

	Members members;

	@BeforeEach
	void setUp() {
		steps.clearNicknameHolds();
		members = new Members(mockMvc, testUsers, steps, jdbcTemplate);
	}

	// PATCH /api/v1/me/mole

	@Test
	void 두더지를_저장하면_200과_저장한_값을_주고_null인_부위는_비운다() throws Exception {
		Member mole = members.onboard("mole@example.com", "두더지왕");

		changeMole(mole.session(), """
				{ "head": "HAT_BLUE", "face": "GLASSES_ROUND", "neck": null, "hand": null }
				""")
				.andExpect(status().isOk())
				.andExpect(content().json("""
						{
						  "success": true,
						  "data": { "head": "HAT_BLUE", "face": "GLASSES_ROUND", "neck": null, "hand": null },
						  "error": null
						}
						""", JsonCompareMode.STRICT));
		entityManager.flush();

		Map<String, Object> profile = jdbcTemplate.queryForMap(
				"SELECT mole_head, mole_face, mole_neck, mole_hand FROM user_profile WHERE user_id = ?", mole.userId());
		assertThat(profile).containsEntry("mole_head", "HAT_BLUE")
				.containsEntry("mole_face", "GLASSES_ROUND")
				.containsEntry("mole_neck", null)
				.containsEntry("mole_hand", null);
		mockMvc.perform(get("/api/v1/me/burrow").cookie(mole.session()))
				.andExpect(jsonPath("$.data.owner.mole.head").value("HAT_BLUE"))
				.andExpect(jsonPath("$.data.owner.mole.neck").isEmpty());
	}

	@Test
	void 두더지의_부위가_빠지거나_코드_모양이_틀리면_400과_fields를_모두_준다() throws Exception {
		Member mole = members.onboard("mole@example.com", "두더지왕");

		changeMole(mole.session(), """
				{ "head": "cap_red", "face": null, "neck": null }
				""")
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"))
				.andExpect(jsonPath("$.error.fields[*].field").value(
						org.hamcrest.Matchers.containsInAnyOrder("hand", "head")));
		entityManager.flush();

		assertThat(jdbcTemplate.queryForObject("SELECT mole_head FROM user_profile WHERE user_id = ?", String.class,
				mole.userId())).isEqualTo("CAP_RED");
	}

	@Test
	void 두더지_저장은_로그인하지_않으면_401이다() throws Exception {
		mockMvc.perform(patch("/api/v1/me/mole")
						.contentType(MediaType.APPLICATION_JSON)
						.content("""
								{ "head": null, "face": null, "neck": null, "hand": null }
								"""))
				.andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.error.code").value("UNAUTHENTICATED"));
	}

	// PATCH /api/v1/me/profile

	@Test
	void 내_정보를_모두_바꾸면_200과_바뀐_내_땅굴을_주고_모두_저장한다() throws Exception {
		List<Long> interests = steps.interestIds(6);
		List<Long> questions = steps.questionIds(5);
		Member mole = members.onboard("mole@example.com", "두더지왕", interests.subList(0, 3), questions.subList(0, 3));
		mockMvc.perform(post("/api/v1/nicknames/check")
						.cookie(mole.session())
						.contentType(MediaType.APPLICATION_JSON)
						.content("""
								{ "nickname": "달리는두더지" }
								"""))
				.andExpect(status().isOk());
		long floor5 = testUsers.seoulFloorId(5);
		List<Long> newInterests = List.of(interests.get(4), interests.get(0), interests.get(3), interests.get(5));
		List<Long> newQuestions = List.of(questions.get(3), questions.get(1), questions.get(4));

		changeProfile(mole.session(), profileBody("  달리는두더지 ", floor5, newInterests, newQuestions,
				"\"  달리기와 음악을 좋아하는 15기입니다.  \""))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.success").value(true))
				.andExpect(jsonPath("$.data.burrowId").value(mole.burrowId()))
				.andExpect(jsonPath("$.data.owner.nickname").value("달리는두더지"))
				.andExpect(jsonPath("$.data.owner.floor").value(5))
				.andExpect(jsonPath("$.data.owner.mole.head").value("CAP_RED"))
				.andExpect(jsonPath("$.data.campusFloorId").value(floor5))
				.andExpect(jsonPath("$.data.intro").value("달리기와 음악을 좋아하는 15기입니다."))
				.andExpect(jsonPath("$.data.interests[*].id").value(contains(newInterests.stream()
						.map(Long::intValue).toArray())))
				.andExpect(jsonPath("$.data.answers[*].slot").value(contains(1, 2, 3)))
				.andExpect(jsonPath("$.data.answers[*].introQuestionId").value(contains(newQuestions.stream()
						.map(Long::intValue).toArray())))
				.andExpect(jsonPath("$.data.answers[0].answer")
						.value("질문 %d에 대한 새로 쓴 답변입니다".formatted(questions.get(3))))
				.andExpect(jsonPath("$.data.entrance.termId").value(steps.currentTermId()))
				.andExpect(jsonPath("$.data.entrance.campusFloorId").value(floor5))
				.andExpect(jsonPath("$.data.entrance.slot").value(1));
		entityManager.flush();

		Map<String, Object> profile = jdbcTemplate.queryForMap(
				"SELECT nickname, campus_floor_id, intro, generation FROM user_profile WHERE user_id = ?",
				mole.userId());
		assertThat(profile).containsEntry("nickname", "달리는두더지")
				.containsEntry("intro", "달리기와 음악을 좋아하는 15기입니다.");
		assertThat(((Number) profile.get("campus_floor_id")).longValue()).isEqualTo(floor5);
		assertThat(((Number) profile.get("generation")).intValue()).isEqualTo(15);
		assertThat(jdbcTemplate.queryForList(
				"SELECT interest_id FROM user_interest WHERE user_id = ? ORDER BY sort_order", Long.class,
				mole.userId())).containsExactlyElementsOf(newInterests);
		assertThat(jdbcTemplate.queryForList(
				"SELECT sort_order FROM user_interest WHERE user_id = ? ORDER BY sort_order", Integer.class,
				mole.userId())).containsExactly(1, 2, 3, 4);
		assertThat(jdbcTemplate.queryForList(
				"SELECT intro_question_id FROM user_answer WHERE user_id = ? ORDER BY slot", Long.class,
				mole.userId())).containsExactlyElementsOf(newQuestions);
		assertThat(steps.holder("달리는두더지")).isNull();
	}

	@Test
	void 대표_관심사를_다른_대분류로_바꿔도_고른_벽지는_그대로다() throws Exception {
		List<Long> interests = steps.interestIds(3);
		Member mole = members.onboard("mole@example.com", "두더지왕", interests, steps.questionIds(3));
		Long otherCategoryInterest = jdbcTemplate.queryForObject("""
				SELECT id FROM interest
				WHERE deleted_at IS NULL
				  AND interest_category_id <> (SELECT interest_category_id FROM interest WHERE id = ?)
				ORDER BY id LIMIT 1
				""", Long.class, interests.get(0));
		mockMvc.perform(patch("/api/v1/me/burrow")
						.cookie(mole.session())
						.contentType(MediaType.APPLICATION_JSON)
						.content("""
								{ "wallpaper": "WALLPAPER_07_FOREST" }
								"""))
				.andExpect(status().isOk());
		List<Long> newInterests = List.of(otherCategoryInterest, interests.get(0), interests.get(1));

		changeProfile(mole.session(), profileBody("두더지왕", testUsers.seoulFloorId(2), newInterests,
				steps.questionIds(3), "null"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.interests[0].id").value(otherCategoryInterest.intValue()))
				.andExpect(jsonPath("$.data.wallpaper").value("WALLPAPER_07_FOREST"));
		entityManager.flush();

		assertThat(jdbcTemplate.queryForObject("SELECT wallpaper FROM burrow WHERE id = ?", String.class,
				mole.burrowId())).isEqualTo("WALLPAPER_07_FOREST");
		mockMvc.perform(get("/api/v1/me/burrow").cookie(mole.session()))
				.andExpect(jsonPath("$.data.interests[0].id").value(otherCategoryInterest.intValue()))
				.andExpect(jsonPath("$.data.wallpaper").value("WALLPAPER_07_FOREST"));
	}

	@Test
	void 캠퍼스_층을_바꾸면_입구가_새_들판의_다음_자리로_옮겨지고_빈_자리는_다시_쓰지_않는다() throws Exception {
		Member first = members.onboard("first@example.com", "첫째두더지");
		Member second = members.onboard("second@example.com", "둘째두더지");
		members.onboard("third@example.com", "셋째두더지");
		long floor2 = testUsers.seoulFloorId(2);
		long floor5 = testUsers.seoulFloorId(5);

		changeProfile(first.session(), defaultBody("첫째두더지", floor5))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.entrance.campusFloorId").value(floor5))
				.andExpect(jsonPath("$.data.entrance.slot").value(1));
		changeProfile(second.session(), defaultBody("둘째두더지", floor5))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.entrance.slot").value(2));
		Member fourth = members.onboard("fourth@example.com", "넷째두더지");

		// 2층의 1 · 2번 자리가 비었지만, 가장 큰 번호(셋째의 3) + 1을 준다.
		mockMvc.perform(get("/api/v1/me/burrow").cookie(fourth.session()))
				.andExpect(jsonPath("$.data.entrance.campusFloorId").value(floor2))
				.andExpect(jsonPath("$.data.entrance.slot").value(4));
		entityManager.flush();
		assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM burrow_entrance WHERE burrow_id = ?",
				Integer.class, first.burrowId())).isEqualTo(1);
	}

	@Test
	void 캠퍼스_층이_그대로면_입구도_그대로다() throws Exception {
		members.onboard("first@example.com", "첫째두더지");
		Member second = members.onboard("second@example.com", "둘째두더지");

		changeProfile(second.session(), defaultBody("둘째두더지", testUsers.seoulFloorId(2)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.entrance.campusFloorId").value(testUsers.seoulFloorId(2)))
				.andExpect(jsonPath("$.data.entrance.slot").value(2));
	}

	@Test
	void 두_자리의_질문을_서로_바꿔도_저장한다() throws Exception {
		List<Long> questions = steps.questionIds(3);
		Member mole = members.onboard("mole@example.com", "두더지왕", steps.interestIds(3), questions);
		List<Long> swapped = List.of(questions.get(1), questions.get(0), questions.get(2));

		changeProfile(mole.session(), profileBody("두더지왕", testUsers.seoulFloorId(2), steps.interestIds(3),
				swapped, "null"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.answers[*].introQuestionId").value(contains(swapped.stream()
						.map(Long::intValue).toArray())));
		entityManager.flush();

		assertThat(jdbcTemplate.queryForList(
				"SELECT intro_question_id FROM user_answer WHERE user_id = ? ORDER BY slot", Long.class,
				mole.userId())).containsExactlyElementsOf(swapped);
	}

	@Test
	void 자기소개를_null이나_공백만_보내면_비운다() throws Exception {
		Member mole = members.onboard("mole@example.com", "두더지왕");
		long floor2 = testUsers.seoulFloorId(2);
		changeProfile(mole.session(), profileBody("두더지왕", floor2, steps.interestIds(3), steps.questionIds(3),
				"\"안녕하세요\""))
				.andExpect(jsonPath("$.data.intro").value("안녕하세요"));

		changeProfile(mole.session(), profileBody("두더지왕", floor2, steps.interestIds(3), steps.questionIds(3),
				"\"   \""))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.intro").isEmpty());
		changeProfile(mole.session(), profileBody("두더지왕", floor2, steps.interestIds(3), steps.questionIds(3),
				"\"안녕하세요\""));
		changeProfile(mole.session(), profileBody("두더지왕", floor2, steps.interestIds(3), steps.questionIds(3),
				"null"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.intro").isEmpty());
		entityManager.flush();

		assertThat(jdbcTemplate.queryForObject("SELECT intro FROM user_profile WHERE user_id = ?", String.class,
				mole.userId())).isNull();
	}

	@Test
	void 키가_빠지거나_값이_규칙에_어긋나면_400과_fields를_모두_준다() throws Exception {
		Member mole = members.onboard("mole@example.com", "두더지왕");
		long question = steps.questionIds(1).getFirst();

		changeProfile(mole.session(), """
				{
				  "nickname": "두더지 왕",
				  "campusFloorId": %d,
				  "interestIds": [%d, %d],
				  "answers": [
				    { "introQuestionId": %d, "answer": "열 글자가 넘는 답변입니다" },
				    { "introQuestionId": %d, "answer": "열 글자가 넘는 답변입니다" },
				    { "introQuestionId": %d, "answer": "  " }
				  ]
				}
				""".formatted(testUsers.seoulFloorId(2), steps.interestIds(2).get(0), steps.interestIds(2).get(1),
				question, question, question))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"))
				.andExpect(jsonPath("$.error.fields[*].field").value(
						contains("answers", "answers[2].answer", "interestIds", "intro", "nickname")));
	}

	@Test
	void 한_글자_답변도_저장하고_앞뒤_공백은_지운다() throws Exception {
		List<Long> questions = steps.questionIds(3);
		Member mole = members.onboard("mole@example.com", "두더지왕", steps.interestIds(3), questions);

		changeProfile(mole.session(), answersBody(questions, "네", "  좋아요  ", "ㅇ"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.answers[*].answer").value(contains("네", "좋아요", "ㅇ")));
		entityManager.flush();

		assertThat(jdbcTemplate.queryForList("SELECT answer FROM user_answer WHERE user_id = ? ORDER BY slot",
				String.class, mole.userId())).containsExactly("네", "좋아요", "ㅇ");
	}

	@Test
	void 답변이_비었거나_50자를_넘으면_400이고_바꾸지_않는다() throws Exception {
		List<Long> questions = steps.questionIds(3);
		Member mole = members.onboard("mole@example.com", "두더지왕", steps.interestIds(3), questions);
		List<String> before = jdbcTemplate.queryForList(
				"SELECT answer FROM user_answer WHERE user_id = ? ORDER BY slot", String.class, mole.userId());

		for (String wrong : List.of("", " ", "가".repeat(51))) {
			changeProfile(mole.session(), answersBody(questions, "네", wrong, "좋아요"))
					.andExpect(status().isBadRequest())
					.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"))
					.andExpect(jsonPath("$.error.fields.length()").value(1))
					.andExpect(jsonPath("$.error.fields[0].field").value("answers[1].answer"))
					.andExpect(jsonPath("$.error.fields[0].message").value("1자 이상 50자 이하로 써야 합니다."));
		}
		entityManager.flush();
		assertThat(jdbcTemplate.queryForList("SELECT answer FROM user_answer WHERE user_id = ? ORDER BY slot",
				String.class, mole.userId())).containsExactlyElementsOf(before);
	}

	@Test
	void 자기소개가_150자를_넘으면_400이다() throws Exception {
		Member mole = members.onboard("mole@example.com", "두더지왕");

		changeProfile(mole.session(), profileBody("두더지왕", testUsers.seoulFloorId(2), steps.interestIds(3),
				steps.questionIds(3), "\"" + "가".repeat(151) + "\""))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.fields[*].field").value(contains("intro")));
	}

	@Test
	void 없는_캠퍼스_층이면_404다() throws Exception {
		Member mole = members.onboard("mole@example.com", "두더지왕");

		changeProfile(mole.session(), defaultBody("두더지왕", 999_999L))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("CAMPUS_FLOOR_NOT_FOUND"));
	}

	@Test
	void 지운_관심사가_있으면_404다() throws Exception {
		Member mole = members.onboard("mole@example.com", "두더지왕");
		List<Long> interests = steps.interestIds(4);
		entityManager.flush();
		jdbcTemplate.update("UPDATE interest SET deleted_at = UTC_TIMESTAMP(6) WHERE id = ?", interests.get(3));
		entityManager.clear();

		changeProfile(mole.session(), profileBody("두더지왕", testUsers.seoulFloorId(2), interests,
				steps.questionIds(3), "null"))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("INTEREST_NOT_FOUND"));
	}

	@Test
	void 없는_질문이면_404다() throws Exception {
		Member mole = members.onboard("mole@example.com", "두더지왕");
		List<Long> questions = steps.questionIds(2);

		changeProfile(mole.session(), profileBody("두더지왕", testUsers.seoulFloorId(2), steps.interestIds(3),
				List.of(questions.get(0), questions.get(1), 999_999L), "null"))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("INTRO_QUESTION_NOT_FOUND"));
	}

	@Test
	void 다른_사람이_쓰는_닉네임이면_409이고_아무것도_바꾸지_않는다() throws Exception {
		members.onboard("other@example.com", "Mole");
		Member mole = members.onboard("mole@example.com", "두더지왕");

		changeProfile(mole.session(), profileBody("mole", testUsers.seoulFloorId(5), steps.interestIds(3),
				steps.questionIds(3), "\"바뀌면 안 되는 자기소개\""))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("NICKNAME_DUPLICATED"));
		entityManager.flush();

		Map<String, Object> profile = jdbcTemplate.queryForMap(
				"SELECT nickname, campus_floor_id, intro FROM user_profile WHERE user_id = ?", mole.userId());
		assertThat(profile).containsEntry("nickname", "두더지왕").containsEntry("intro", null);
		assertThat(((Number) profile.get("campus_floor_id")).longValue()).isEqualTo(testUsers.seoulFloorId(2));
	}

	@Test
	void 다른_사람이_맡아_둔_닉네임이면_409다() throws Exception {
		Member other = members.onboard("other@example.com", "다른두더지");
		Member mole = members.onboard("mole@example.com", "두더지왕");
		mockMvc.perform(post("/api/v1/nicknames/check")
						.cookie(other.session())
						.contentType(MediaType.APPLICATION_JSON)
						.content("""
								{ "nickname": "맡아둔이름" }
								"""))
				.andExpect(status().isOk());

		changeProfile(mole.session(), defaultBody("맡아둔이름", testUsers.seoulFloorId(2)))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("NICKNAME_DUPLICATED"));
	}

	@Test
	void 프로젝트_링크를_보낸_순서대로_저장하고_앞뒤_공백은_지운다() throws Exception {
		Member mole = members.onboard("mole@example.com", "두더지왕");

		changeProfile(mole.session(), projectsBody("""
				[
				  { "title": "  둘째로 만든 것 ", "summary": "  한 줄 소개 ", "url": " https://github.com/example/b " },
				  { "id": null, "title": "%s", "summary": "   ", "url": "HTTP://example.com" }
				]
				""".formatted("🐹".repeat(30))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.projects.length()").value(2))
				.andExpect(jsonPath("$.data.projects[0].id").isNumber())
				.andExpect(jsonPath("$.data.projects[0].title").value("둘째로 만든 것"))
				.andExpect(jsonPath("$.data.projects[0].summary").value("한 줄 소개"))
				.andExpect(jsonPath("$.data.projects[0].url").value("https://github.com/example/b"))
				.andExpect(jsonPath("$.data.projects[1].title").value("🐹".repeat(30)))
				.andExpect(jsonPath("$.data.projects[1].summary").isEmpty())
				.andExpect(jsonPath("$.data.projects[1].url").value("HTTP://example.com"));
		entityManager.flush();

		assertThat(jdbcTemplate.queryForList(
				"SELECT sort_order FROM user_project_link WHERE user_id = ? ORDER BY sort_order", Integer.class,
				mole.userId())).containsExactly(1, 2);
	}

	@Test
	void 프로젝트_링크를_고치고_빼고_순서를_바꾸면_그대로_반영하고_남은_줄의_id는_그대로다() throws Exception {
		Member mole = members.onboard("mole@example.com", "두더지왕");
		long a = members.addProject(mole.userId(), 1, "가", "가 소개", "https://example.com/a");
		long b = members.addProject(mole.userId(), 2, "나", null, "https://example.com/b");
		long c = members.addProject(mole.userId(), 3, "다", null, "https://example.com/c");
		Object createdAt = projectRows(mole.userId()).getLast().get("created_at");

		changeProfile(mole.session(), projectsBody("""
				[
				  { "id": %d, "title": "다 고침", "summary": "새 소개", "url": "https://example.com/c2" },
				  { "title": "새것", "url": "https://example.com/new" },
				  { "id": %d, "title": "가", "summary": null, "url": "https://example.com/a" }
				]
				""".formatted(c, a)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.projects[*].title").value(contains("다 고침", "새것", "가")))
				.andExpect(jsonPath("$.data.projects[0].id").value(c))
				.andExpect(jsonPath("$.data.projects[0].summary").value("새 소개"))
				.andExpect(jsonPath("$.data.projects[0].url").value("https://example.com/c2"))
				.andExpect(jsonPath("$.data.projects[2].id").value(a))
				.andExpect(jsonPath("$.data.projects[2].summary").isEmpty());
		entityManager.flush();

		List<Map<String, Object>> rows = projectRows(mole.userId());
		assertThat(rows).extracting(row -> row.get("title")).containsExactly("다 고침", "새것", "가");
		assertThat(rows).extracting(row -> ((Number) row.get("sort_order")).intValue()).containsExactly(1, 2, 3);
		assertThat(rows).extracting(row -> ((Number) row.get("id")).longValue()).doesNotContain(b);
		assertThat(rows.getFirst()).containsEntry("created_at", createdAt);
	}

	@Test
	void 프로젝트_키를_보내지_않으면_그대로_두고_빈_목록이면_모두_지운다() throws Exception {
		Member mole = members.onboard("mole@example.com", "두더지왕");
		Member other = members.onboard("other@example.com", "남의두더지");
		long mine = members.addProject(mole.userId(), 1, "내 것", null, "https://example.com/mine");
		members.addProject(other.userId(), 1, "남의 것", null, "https://example.com/other");

		changeProfile(mole.session(), defaultBody("두더지왕", testUsers.seoulFloorId(2)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.projects.length()").value(1))
				.andExpect(jsonPath("$.data.projects[0].id").value(mine));

		changeProfile(mole.session(), projectsBody("[]"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.projects").isArray())
				.andExpect(jsonPath("$.data.projects").isEmpty());
		entityManager.flush();
		assertThat(projectRows(mole.userId())).isEmpty();
		assertThat(projectRows(other.userId())).hasSize(1);
	}

	@Test
	void 프로젝트_링크의_값이_규칙에_어긋나면_400과_fields를_주고_바꾸지_않는다() throws Exception {
		Member mole = members.onboard("mole@example.com", "두더지왕");
		members.addProject(mole.userId(), 1, "내 것", null, "https://example.com/mine");
		String url = "https://example.com";
		String item = projectJson("제목", null, url);

		Map<String, String> wrongs = new LinkedHashMap<>();
		wrongs.put("[" + projectJson("제목", null, "ftp://example.com") + "]", "projects[0].url");
		wrongs.put("[" + projectJson("제목", null, "javascript:alert(1)") + "]", "projects[0].url");
		wrongs.put("[" + item + ", " + projectJson("제목", null, "github.com/x") + "]", "projects[1].url");
		wrongs.put("[" + projectJson("제목", null, url + "/" + "a".repeat(501 - url.length() - 1)) + "]",
				"projects[0].url");
		wrongs.put("[" + projectJson("가".repeat(31), null, url) + "]", "projects[0].title");
		wrongs.put("[" + projectJson("  ", null, url) + "]", "projects[0].title");
		wrongs.put("[" + projectJson("제목", "가".repeat(61), url) + "]", "projects[0].summary");
		wrongs.put("[" + String.join(", ", Collections.nCopies(31, item)) + "]", "projects");
		wrongs.put("null", "projects");
		for (Map.Entry<String, String> wrong : wrongs.entrySet()) {
			changeProfile(mole.session(), projectsBody(wrong.getKey()))
					.andExpect(status().isBadRequest())
					.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"))
					.andExpect(jsonPath("$.error.fields[*].field").value(contains(wrong.getValue())));
		}
		entityManager.flush();
		assertThat(projectRows(mole.userId())).extracting(row -> row.get("title")).containsExactly("내 것");
	}

	@Test
	void 프로젝트_링크는_30개까지_저장한다() throws Exception {
		Member mole = members.onboard("mole@example.com", "두더지왕");

		changeProfile(mole.session(), projectsBody("["
				+ String.join(", ", Collections.nCopies(30, projectJson("제목", null, "https://example.com"))) + "]"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.projects.length()").value(30));
	}

	@Test
	void 남의_것이거나_없거나_두_번_보낸_프로젝트_id면_400이고_아무것도_바꾸지_않는다() throws Exception {
		Member mole = members.onboard("mole@example.com", "두더지왕");
		Member other = members.onboard("other@example.com", "남의두더지");
		long mine = members.addProject(mole.userId(), 1, "내 것", null, "https://example.com/mine");
		long others = members.addProject(other.userId(), 1, "남의 것", null, "https://example.com/other");
		String project = "{ \"id\": %d, \"title\": \"바꿈\", \"url\": \"https://example.com/changed\" }";

		for (long wrong : List.of(others, Long.MAX_VALUE, mine)) {
			changeProfile(mole.session(), projectsBody("[" + project.formatted(mine) + ", "
					+ project.formatted(wrong) + "]"))
					.andExpect(status().isBadRequest())
					.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"))
					.andExpect(jsonPath("$.error.fields[*].field").value(contains("projects[1].id")));
		}
		entityManager.flush();
		assertThat(projectRows(mole.userId())).extracting(row -> row.get("title")).containsExactly("내 것");
		assertThat(projectRows(other.userId())).extracting(row -> row.get("title")).containsExactly("남의 것");
	}

	@Test
	void 내_정보_저장은_로그인하지_않으면_401이다() throws Exception {
		changeProfile(null, defaultBody("두더지왕", testUsers.seoulFloorId(2)))
				.andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.error.code").value("UNAUTHENTICATED"));
	}

	private String defaultBody(String nickname, long campusFloorId) {
		return profileBody(nickname, campusFloorId, steps.interestIds(3), steps.questionIds(3), "null");
	}

	/**
	 * @param intro JSON 값 그대로({@code "null"}, {@code "\"안녕\""})
	 */
	private String profileBody(String nickname, long campusFloorId, List<Long> interestIds, List<Long> questionIds,
			String intro) {
		String interests = interestIds.stream().map(String::valueOf).collect(Collectors.joining(", "));
		String answers = questionIds.stream()
				.map(id -> "{ \"introQuestionId\": %d, \"answer\": \"질문 %d에 대한 새로 쓴 답변입니다\" }".formatted(id, id))
				.collect(Collectors.joining(", "));
		return """
				{
				  "nickname": "%s",
				  "campusFloorId": %d,
				  "interestIds": [%s],
				  "answers": [%s],
				  "intro": %s
				}
				""".formatted(nickname, campusFloorId, interests, answers, intro);
	}

	/**
	 * @param projects JSON 값 그대로({@code "[]"}, {@code "null"})
	 */
	private String projectsBody(String projects) {
		String body = defaultBody("두더지왕", testUsers.seoulFloorId(2)).strip();
		return body.substring(0, body.length() - 1) + ", \"projects\": " + projects + " }";
	}

	private static String projectJson(String title, String summary, String url) {
		return "{ \"title\": \"%s\", \"summary\": %s, \"url\": \"%s\" }".formatted(title,
				summary == null ? "null" : "\"" + summary + "\"", url);
	}

	private List<Map<String, Object>> projectRows(long userId) {
		return jdbcTemplate.queryForList(
				"SELECT id, title, sort_order, created_at FROM user_project_link WHERE user_id = ? ORDER BY sort_order",
				userId);
	}

	/** 닉네임 "두더지왕", 서울 2층, 관심사 3개는 그대로 두고 답변만 정한 본문. */
	private String answersBody(List<Long> questionIds, String first, String second, String third) {
		return """
				{
				  "nickname": "두더지왕",
				  "campusFloorId": %d,
				  "interestIds": %s,
				  "answers": [
				    { "introQuestionId": %d, "answer": "%s" },
				    { "introQuestionId": %d, "answer": "%s" },
				    { "introQuestionId": %d, "answer": "%s" }
				  ],
				  "intro": null
				}
				""".formatted(testUsers.seoulFloorId(2), steps.interestIds(3), questionIds.get(0), first,
				questionIds.get(1), second, questionIds.get(2), third);
	}

	private ResultActions changeMole(Cookie session, String body) throws Exception {
		return mockMvc.perform(patch("/api/v1/me/mole")
				.cookie(session)
				.contentType(MediaType.APPLICATION_JSON)
				.content(body));
	}

	private ResultActions changeProfile(Cookie session, String body) throws Exception {
		var request = patch("/api/v1/me/profile")
				.contentType(MediaType.APPLICATION_JSON)
				.content(body);
		if (session != null) {
			request.cookie(session);
		}
		return mockMvc.perform(request);
	}

}
