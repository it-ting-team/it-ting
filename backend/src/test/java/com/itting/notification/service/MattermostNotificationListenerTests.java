package com.itting.notification.service;

import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.Optional;

import com.itting.auth.domain.AuthErrorCode;
import com.itting.auth.service.MattermostService;
import com.itting.global.config.FrontendProperties;
import com.itting.global.error.BusinessException;
import com.itting.notification.domain.NotificationSetting;
import com.itting.notification.domain.NotificationTargetType;
import com.itting.notification.domain.NotificationType;
import com.itting.notification.dto.NotificationItemResponse;
import com.itting.notification.repository.NotificationSettingRepository;
import com.itting.user.domain.User;
import com.itting.user.domain.UserProfile;
import com.itting.user.dto.UserDisplayResponse;
import com.itting.user.repository.UserProfileRepository;
import com.itting.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;

class MattermostNotificationListenerTests {

	/** 메시지 맨 밑에 붙는 끄는 방법. */
	private static final String GUIDE = "\n\nMattermost 알림은 [디굴디굴 설정](https://front.example/settings/notifications)에서 끌 수 있어요.";

	private static final long ME = 1L;

	private final MattermostService mattermost = mock();

	private final NotificationQueryService notifications = mock();

	private final NotificationSettingRepository settings = mock();

	private final UserRepository users = mock();

	private final UserProfileRepository profiles = mock();

	private final User user = mock();

	private final MattermostNotificationListener listener = new MattermostNotificationListener(mattermost, notifications,
			settings, users, profiles, new FrontendProperties("https://front.example"), Runnable::run);

	@BeforeEach
	void setUp() {
		when(user.isActive()).thenReturn(true);
		when(user.getMattermostId()).thenReturn("mole.me");
		when(users.findById(ME)).thenReturn(Optional.of(user));
		UserProfile profile = mock();
		when(profile.getGeneration()).thenReturn(15);
		when(profiles.findById(ME)).thenReturn(Optional.of(profile));
		mattermostOn(true, true);
	}

	@ParameterizedTest
	@CsvSource(delimiter = '|', quoteCharacter = '"', textBlock = """
			MEETUP_APPLICATION_RECEIVED | 새벽산책님이 '한강 러닝' 모임에 참여를 신청했어요. | /meetups/me?tab=hosting&manage=23
			MEETUP_APPLICATION_ACCEPTED | '한강 러닝' 모임 참여 신청이 수락됐어요. | /meetups/23
			MEETUP_CANCELED | '한강 러닝' 모임이 취소됐어요. | /meetups/23
			CHAT_REQUEST_RECEIVED | 새벽산책님이 대화를 요청했어요. | /chat/requests
			CHAT_REQUEST_ACCEPTED | 새벽산책님이 대화 요청을 수락했어요. | /chat/23
			""")
	void 종류마다_문구와_링크를_자기_기수의_Mattermost로_보낸다(NotificationType type, String sentence, String path) {
		created(type, "새벽산책", "한강 러닝");

		verify(mattermost).sendDirectMessage(15, "mole.me", "[디굴디굴] " + sentence + "\nhttps://front.example" + path + GUIDE);
	}

	@Test
	void 삭제된_모임은_지운_모임의_이름을_읽고_모임_목록으로_보낸다() {
		when(notifications.deletedTargetTitle(NotificationTargetType.MEETUP, 23L)).thenReturn(Optional.of("한강 러닝"));

		created(NotificationType.MEETUP_DELETED, null, null);

		verify(mattermost).sendDirectMessage(15, "mole.me",
				"[디굴디굴] 신청한 '한강 러닝' 모임이 삭제됐어요.\nhttps://front.example/meetups" + GUIDE);
	}

	@ParameterizedTest
	@EnumSource(value = NotificationType.class, mode = EnumSource.Mode.EXCLUDE,
			names = { "MEETUP_APPLICATION_RECEIVED", "MEETUP_APPLICATION_ACCEPTED", "MEETUP_CANCELED", "MEETUP_DELETED",
					"CHAT_REQUEST_RECEIVED", "CHAT_REQUEST_ACCEPTED" })
	void 그_밖의_알림은_보내지_않는다(NotificationType type) {
		created(type, "새벽산책", "한강 러닝");

		verifyNoInteractions(mattermost);
	}

	@Test
	void 그_갈래의_Mattermost를_켠_사람에게만_보낸다() {
		mattermostOn(false, true);
		created(NotificationType.MEETUP_CANCELED, null, "한강 러닝");
		mattermostOn(true, false);
		created(NotificationType.CHAT_REQUEST_RECEIVED, "새벽산책", null);
		// 설정 줄이 없는 계정(기존 사용자)은 끈 것으로 본다.
		when(settings.findById(ME)).thenReturn(Optional.empty());
		created(NotificationType.MEETUP_CANCELED, null, "한강 러닝");
		created(NotificationType.CHAT_REQUEST_RECEIVED, "새벽산책", null);
		verifyNoInteractions(mattermost);

		mattermostOn(false, true);
		created(NotificationType.CHAT_REQUEST_RECEIVED, "새벽산책", null);
		verify(mattermost).sendDirectMessage(anyInt(), anyString(), anyString());
	}

	@Test
	void 닉네임과_모임_이름은_링크와_멘션이_되지_않는다() {
		created(NotificationType.MEETUP_APPLICATION_RECEIVED, "@all", "[눌러](x)");

		verify(mattermost).sendDirectMessage(15, "mole.me", """
				[디굴디굴] \\@all님이 '\\[눌러\\]\\(x\\)' 모임에 참여를 신청했어요.
				https://front.example/meetups/me?tab=hosting&manage=23""" + GUIDE);
	}

	@Test
	void Mattermost_ID가_없거나_활성이_아니면_보내지_않는다() {
		when(user.getMattermostId()).thenReturn(null);
		created(NotificationType.MEETUP_CANCELED, null, "한강 러닝");
		when(user.getMattermostId()).thenReturn("mole.me");
		when(user.isActive()).thenReturn(false);
		created(NotificationType.MEETUP_CANCELED, null, "한강 러닝");

		verifyNoInteractions(mattermost);
	}

	@Test
	void 보내지_못해도_오류가_밖으로_나가지_않는다() {
		doThrow(new BusinessException(AuthErrorCode.VERIFICATION_UNAVAILABLE))
				.when(mattermost).sendDirectMessage(anyInt(), anyString(), anyString());

		created(NotificationType.MEETUP_CANCELED, null, "한강 러닝");

		verify(mattermost).sendDirectMessage(anyInt(), anyString(), anyString());
	}

	private void mattermostOn(boolean meetup, boolean chat) {
		NotificationSetting setting = NotificationSetting.create(ME, true, true, true, true, true);
		setting.updateMattermost(meetup, chat);
		when(settings.findById(ME)).thenReturn(Optional.of(setting));
	}

	private void created(NotificationType type, String actorNickname, String title) {
		UserDisplayResponse actor = actorNickname == null ? null
				: new UserDisplayResponse(2L, actorNickname, null, null, "서울", 14, 2, false);
		when(notifications.findItem(7L, ME)).thenReturn(Optional.of(new NotificationItemResponse(7L, type,
				type.category(), actor, new NotificationItemResponse.TargetResponse(type.targetType(), 23L, title, null),
				false, Instant.EPOCH)));
		listener.onCreated(new NotificationCreatedEvent(7L, ME));
	}

}
