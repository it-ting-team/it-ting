package com.itting.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

import com.itting.global.config.ImageProperties;
import com.itting.support.CommunitySteps;
import com.itting.support.Members;
import com.itting.support.Members.Member;
import com.itting.support.OnboardingSteps;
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
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * 프로필 사진(KAN-113): {@code PATCH /api/v1/me/profile}의 {@code profileImageId}, 탈퇴할 때 지우기, 관리자의
 * {@code POST /api/v1/admin/users/{userId}/profile-image-removals}.
 *
 * <p>사진 파일은 커밋한 뒤에 지운다. 테스트 트랜잭션은 커밋하지 않으므로 {@link #commit()}으로 커밋 뒤에 할 일을 직접 돌린다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
class ProfileImageApiTests {

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbcTemplate;

	@Autowired
	TestUsers testUsers;

	@Autowired
	OnboardingSteps steps;

	@Autowired
	CommunitySteps community;

	@Autowired
	ImageProperties imageProperties;

	@Autowired
	EntityManager entityManager;

	Members members;

	Member mole;

	@BeforeEach
	void setUp() throws Exception {
		steps.clearNicknameHolds();
		members = new Members(mockMvc, testUsers, steps, jdbcTemplate);
		mole = members.onboard("mole@example.com", "두더지왕");
	}

	@Test
	void 프로필_사진을_정하면_내_땅굴과_사용자_표시에_보이고_키를_빼면_그대로다() throws Exception {
		Member friend = members.onboard("friend@example.com", "새벽산책");
		Image photo = storedImage(mole.userId());

		save(mole, "\"profileImageId\": %d".formatted(photo.id()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.profileImageId").value(photo.id()))
				.andExpect(jsonPath("$.data.owner.profileImageUrl").value(photo.url()));

		// 다른 사람이 보는 사용자 표시에도 나온다
		mockMvc.perform(get("/api/v1/users/" + mole.userId() + "/profile").cookie(friend.session()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.user.profileImageUrl").value(photo.url()));
		// 키를 보내지 않거나 지금 사진의 id를 그대로 보내면 바뀌지 않는다
		save(mole, null)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.profileImageId").value(photo.id()));
		save(mole, "\"profileImageId\": %d".formatted(photo.id()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.owner.profileImageUrl").value(photo.url()));
		commit();
		assertThat(imageExists(photo.id())).isTrue();
		assertThat(Files.exists(photo.file())).isTrue();
	}

	@Test
	void 사진을_바꾸거나_없애면_옛_사진의_줄과_파일이_지워진다() throws Exception {
		Image first = storedImage(mole.userId());
		Image second = storedImage(mole.userId());
		save(mole, "\"profileImageId\": %d".formatted(first.id())).andExpect(status().isOk());

		save(mole, "\"profileImageId\": %d".formatted(second.id()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.owner.profileImageUrl").value(second.url()));
		commit();

		assertThat(imageExists(first.id())).isFalse();
		assertThat(Files.exists(first.file())).isFalse();
		assertThat(Files.exists(second.file())).isTrue();

		save(mole, "\"profileImageId\": null")
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.profileImageId").isEmpty())
				.andExpect(jsonPath("$.data.owner.profileImageUrl").isEmpty());
		commit();

		assertThat(imageExists(second.id())).isFalse();
		assertThat(Files.exists(second.file())).isFalse();
		assertThat(jdbcTemplate.queryForMap(
				"SELECT profile_image_id, profile_image_url FROM user_profile WHERE user_id = ?", mole.userId()))
				.containsEntry("profile_image_id", null).containsEntry("profile_image_url", null);
	}

	@Test
	void 남의_사진이나_이미_붙은_사진이나_없는_사진은_400이고_프로필_사진은_글에_붙일_수_없다() throws Exception {
		Member friend = members.onboard("friend@example.com", "새벽산책");
		Image others = storedImage(friend.userId());
		Image onPost = storedImage(mole.userId());
		long post = community.insertPost(mole.userId(), "FREE", "사진 글", "본문", java.time.Instant.now());
		community.attachImage(post, 1, onPost.id());
		Image friendsPhoto = storedImage(friend.userId());
		save(friend, "\"profileImageId\": %d".formatted(friendsPhoto.id())).andExpect(status().isOk());

		for (long id : List.of(others.id(), onPost.id(), friendsPhoto.id(), 999_999L)) {
			save(mole, "\"profileImageId\": %d".formatted(id))
					.andExpect(status().isBadRequest())
					.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"))
					.andExpect(jsonPath("$.error.fields[0].field").value("profileImageId"));
		}
		assertThat(jdbcTemplate.queryForObject("SELECT profile_image_id FROM user_profile WHERE user_id = ?",
				Long.class, mole.userId())).isNull();

		// 프로필 사진으로 쓰는 사진은 글에 붙일 수 없다
		mockMvc.perform(post("/api/v1/posts").cookie(friend.session())
						.contentType(MediaType.APPLICATION_JSON)
						.content("""
								{ "category": "FREE", "title": "사진 글", "content": "본문", "interestCategoryIds": [],
								  "imageIds": [%d], "meetupId": null }
								""".formatted(friendsPhoto.id())))
				.andExpect(status().isBadRequest());
	}

	/**
	 * 같은 사진을 프로필과 글에 동시에 붙이는 요청이 둘 다 통과한 뒤의 모습이다. 사진 줄을 지우면 글의 외래 키에 막히므로,
	 * 프로필에서만 떼고 줄과 파일은 남긴다.
	 */
	@Test
	void 글에도_붙은_프로필_사진은_없애도_줄과_파일이_남는다() throws Exception {
		Image photo = storedImage(mole.userId());
		save(mole, "\"profileImageId\": %d".formatted(photo.id())).andExpect(status().isOk());
		long postId = community.insertPost(mole.userId(), "FREE", "사진이 붙은 글", "본문입니다", java.time.Instant.now());
		community.attachImage(postId, 1, photo.id());

		save(mole, "\"profileImageId\": null")
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.profileImageId").doesNotExist())
				.andExpect(jsonPath("$.data.owner.profileImageUrl").doesNotExist());
		commit();

		assertThat(imageExists(photo.id())).isTrue();
		assertThat(Files.exists(photo.file())).isTrue();
		assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM post_image WHERE image_id = ?", Long.class,
				photo.id())).isEqualTo(1L);
	}

	@Test
	void 탈퇴하면_프로필_사진의_줄과_파일이_지워진다() throws Exception {
		Image photo = storedImage(mole.userId());
		save(mole, "\"profileImageId\": %d".formatted(photo.id())).andExpect(status().isOk());

		mockMvc.perform(post("/api/v1/me/withdraw").cookie(mole.session())
						.contentType(MediaType.APPLICATION_JSON)
						.content("""
								{ "reason": "NOT_USING", "password": "%s" }
								""".formatted(Members.PASSWORD)))
				.andExpect(status().isOk());
		commit();

		assertThat(imageExists(photo.id())).isFalse();
		assertThat(Files.exists(photo.file())).isFalse();
	}

	@Test
	void 관리자가_프로필_사진을_지우면_사진이_없어지고_기록이_남는다() throws Exception {
		Member admin = members.onboard("admin@example.com", "운영두더지");
		testUsers.makeAdmin(admin.userId());
		Cookie adminSession = members.login("admin@example.com");
		Image photo = storedImage(mole.userId());
		save(mole, "\"profileImageId\": %d".formatted(photo.id())).andExpect(status().isOk());

		remove(adminSession, mole.userId(), "  다른 사람의 사진을 올림 ")
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.data.user.profileImageUrl").isEmpty())
				.andExpect(jsonPath("$.data.profileImageRemovals.length()").value(1))
				.andExpect(jsonPath("$.data.profileImageRemovals[0].reason").value("다른 사람의 사진을 올림"))
				.andExpect(jsonPath("$.data.profileImageRemovals[0].removedBy.nickname").value("운영두더지"))
				.andExpect(jsonPath("$.data.profileImageRemovals[0].removedAt").isNotEmpty());
		commit();

		assertThat(imageExists(photo.id())).isFalse();
		assertThat(Files.exists(photo.file())).isFalse();
		assertThat(jdbcTemplate.queryForMap("SELECT reason, removed_by FROM profile_image_removal WHERE user_id = ?",
				mole.userId())).containsEntry("reason", "다른 사람의 사진을 올림")
				.containsEntry("removed_by", admin.userId());
		mockMvc.perform(get("/api/v1/me/burrow").cookie(mole.session()))
				.andExpect(jsonPath("$.data.profileImageId").isEmpty())
				.andExpect(jsonPath("$.data.owner.profileImageUrl").isEmpty());
		mockMvc.perform(get("/api/v1/admin/users/" + mole.userId()).cookie(adminSession))
				.andExpect(jsonPath("$.data.profileImageRemovals[0].reason").value("다른 사람의 사진을 올림"));
		// 그 사람은 다시 올릴 수 있다
		Image again = storedImage(mole.userId());
		save(mole, "\"profileImageId\": %d".formatted(again.id()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.data.owner.profileImageUrl").value(again.url()));
	}

	@Test
	void 관리자의_사진_지우기는_사진이_없으면_409이고_관리자가_아니면_403이다() throws Exception {
		Member admin = members.onboard("admin@example.com", "운영두더지");
		testUsers.makeAdmin(admin.userId());
		Cookie adminSession = members.login("admin@example.com");

		remove(adminSession, mole.userId(), "사유")
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error.code").value("PROFILE_IMAGE_NOT_SET"));
		remove(adminSession, 999_999L, "사유")
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error.code").value("USER_NOT_FOUND"));
		remove(adminSession, mole.userId(), "   ")
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error.code").value("INVALID_INPUT"));
		remove(mole.session(), admin.userId(), "사유")
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
		assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM profile_image_removal", Long.class)).isZero();
	}

	private record Image(long id, String url, Path file) {
	}

	/** 저장소에 파일을 두고 그 주소로 올린 사진 줄을 만든다. */
	private Image storedImage(long uploaderId) {
		String key = "2026/12/" + UUID.randomUUID() + ".webp";
		Path file = TestcontainersConfiguration.IMAGE_DIR.resolve(key);
		try {
			Files.createDirectories(file.getParent());
			Files.write(file, new byte[] { 1, 2, 3 });
		}
		catch (IOException e) {
			throw new IllegalStateException(e);
		}
		String url = imageProperties.publicBaseUrl() + "/images/" + key;
		return new Image(community.uploadImage(uploaderId, url), url, file);
	}

	/** 커밋한 뒤에 할 일(사진 파일 지우기)을 돌린다. 테스트 트랜잭션은 끝에 되돌려진다. */
	private void commit() {
		entityManager.flush();
		List<TransactionSynchronization> registered = TransactionSynchronizationManager.getSynchronizations();
		registered.forEach(TransactionSynchronization::afterCommit);
	}

	private boolean imageExists(long imageId) {
		return jdbcTemplate.queryForObject("SELECT COUNT(*) FROM uploaded_image WHERE id = ?", Long.class, imageId) > 0;
	}

	/**
	 * @param profileImage JSON의 {@code "profileImageId": …} 조각. null이면 키를 보내지 않는다
	 */
	private ResultActions save(Member member, String profileImage) throws Exception {
		String interests = steps.interestIds(3).stream().map(String::valueOf).collect(Collectors.joining(", "));
		String answers = steps.questionIds(3).stream()
				.map(id -> "{ \"introQuestionId\": %d, \"answer\": \"질문 %d에 대한 새로 쓴 답변입니다\" }".formatted(id, id))
				.collect(Collectors.joining(", "));
		String nickname = jdbcTemplate.queryForObject("SELECT nickname FROM user_profile WHERE user_id = ?",
				String.class, member.userId());
		return mockMvc.perform(patch("/api/v1/me/profile").cookie(member.session())
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
						{ "nickname": "%s", "campusFloorId": %d, "interestIds": [%s], "answers": [%s], "intro": null%s }
						""".formatted(nickname, testUsers.seoulFloorId(2), interests, answers,
						profileImage == null ? "" : ", " + profileImage)));
	}

	private ResultActions remove(Cookie session, long userId, String reason) throws Exception {
		return mockMvc.perform(post("/api/v1/admin/users/" + userId + "/profile-image-removals").cookie(session)
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
						{ "reason": "%s" }
						""".formatted(reason)));
	}

}
