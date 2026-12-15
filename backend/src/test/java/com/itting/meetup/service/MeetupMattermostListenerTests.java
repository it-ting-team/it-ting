package com.itting.meetup.service;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Set;

import com.itting.auth.domain.AuthErrorCode;
import com.itting.auth.service.MattermostService;
import com.itting.global.config.FrontendProperties;
import com.itting.global.error.BusinessException;
import com.itting.notification.domain.NotificationSetting;
import com.itting.notification.repository.NotificationSettingRepository;
import com.itting.user.domain.User;
import com.itting.user.domain.UserProfile;
import com.itting.user.repository.UserProfileRepository;
import com.itting.user.repository.UserRepository;
import org.junit.jupiter.api.Test;

class MeetupMattermostListenerTests {

	/** 메시지 맨 밑에 붙는 끄는 방법. */
	private static final String GUIDE = "\n\nMattermost 알림은 [디굴디굴 설정](https://front.example/settings/notifications)에서 끌 수 있어요.";

	private final MattermostService mattermost = mock();
	private final NotificationSettingRepository settings = mock();
	private final UserRepository users = mock();
	private final UserProfileRepository profiles = mock();
	private final MeetupMattermostListener listener = new MeetupMattermostListener(mattermost, settings, users,
			profiles, new FrontendProperties("https://front.example"), Runnable::run);

	@Test
	void 자기_기수의_Mattermost로_보내고_한_사람이_실패해도_이어서_보낸다() {
		receivers(user(1L, "first", true), user(2L, "second", true), user(3L, null, true), user(4L, "gone", false));
		doThrow(new BusinessException(AuthErrorCode.VERIFICATION_SEND_FAILED))
				.when(mattermost).sendDirectMessage(anyInt(), eq("first"), anyString());

		listener.onChanged(new MeetupScheduleChangedEvent(19L, "한강 러닝", List.of("장소: 한강 → 올림픽공원"),
				Set.of(1L, 2L, 3L, 4L)));

		String text = "[디굴디굴] '한강 러닝' 모임의 일정이 바뀌었어요.\n장소: 한강 → 올림픽공원\nhttps://front.example/meetups/19"
				+ GUIDE;
		verify(mattermost).sendDirectMessage(14, "first", text);
		verify(mattermost).sendDirectMessage(14, "second", text);
		verifyNoMoreInteractions(mattermost);
	}

	@Test
	void 사용자가_적은_글은_링크와_멘션이_되지_않는다() {
		receivers(user(1L, "first", true));

		listener.onChanged(new MeetupScheduleChangedEvent(19L, "[눌러](x) @all", List.of("장소: a\nb → <!channel>"),
				Set.of(1L)));

		verify(mattermost).sendDirectMessage(14, "first", """
				[디굴디굴] '\\[눌러\\]\\(x\\) \\@all' 모임의 일정이 바뀌었어요.
				장소: a b → \\<\\!channel\\>
				https://front.example/meetups/19""" + GUIDE);
	}

	@Test
	void 모임의_Mattermost를_켠_사람에게만_보낸다() {
		receivers(user(1L, "on", true));
		NotificationSetting off = NotificationSetting.create(2L, true, true, true, true, true);
		off.updateMattermost(false, true);
		when(settings.findAllById(any())).thenReturn(List.of(NotificationSetting.createForNewUser(1L), off));

		// 3은 설정 줄이 없는 기존 사용자다.
		listener.onChanged(new MeetupScheduleChangedEvent(19L, "한강 러닝", List.of("장소: 한강 → 올림픽공원"),
				Set.of(1L, 2L, 3L)));

		verify(users).findAllById(Set.of(1L));
		verify(mattermost).sendDirectMessage(eq(14), eq("on"), anyString());
		verifyNoMoreInteractions(mattermost);
	}

	private void receivers(User... found) {
		when(users.findAllById(any())).thenReturn(List.of(found));
		List<NotificationSetting> on = List.of(found).stream()
				.map(user -> NotificationSetting.createForNewUser(user.getId()))
				.toList();
		when(settings.findAllById(any())).thenReturn(on);
		List<UserProfile> foundProfiles = List.of(found).stream().map(User::getId).map(id -> {
			UserProfile profile = mock();
			when(profile.getUserId()).thenReturn(id);
			when(profile.getGeneration()).thenReturn(14);
			return profile;
		}).toList();
		when(profiles.findAllById(any())).thenReturn(foundProfiles);
	}

	private static User user(Long id, String mattermostId, boolean active) {
		User user = mock();
		when(user.getId()).thenReturn(id);
		when(user.getMattermostId()).thenReturn(mattermostId);
		when(user.isActive()).thenReturn(active);
		return user;
	}

}
