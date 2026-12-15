package com.itting.meetup.service;

import java.util.Map;
import java.util.Set;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.function.Function;
import java.util.stream.Collectors;

import com.itting.auth.service.MattermostService;
import com.itting.global.config.FrontendProperties;
import com.itting.notification.domain.NotificationCategory;
import com.itting.notification.domain.NotificationSetting;
import com.itting.notification.repository.NotificationSettingRepository;
import com.itting.user.domain.User;
import com.itting.user.domain.UserProfile;
import com.itting.user.repository.UserProfileRepository;
import com.itting.user.repository.UserRepository;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * 모임의 시간 · 장소가 바뀌면({@link MeetupScheduleChangedEvent}) 신청자와 참여자에게 Mattermost DM을 보낸다.
 *
 * <ul>
 * <li>알림 설정에서 모임의 Mattermost를 켠 사람에게만 보낸다({@link NotificationSetting#isMattermostOn}).
 * <li>수정이 커밋된 뒤에, 요청을 기다리게 하지 않도록 따로 보낸다. 실패하면 로그만 남기고 다시 보내지 않는다(앱 안 알림은 남아 있다).
 * <li>SSAFY 인증 코드와 같은 웹후크를 쓴다. 한 번에 몰리지 않게 스레드 하나로 차례대로 보낸다.
 * <li>로그에는 모임과 사용자의 id만 남긴다. Mattermost ID와 글은 남기지 않는다.
 * </ul>
 */
@Component
class MeetupMattermostListener {

	/** 보내길 기다리는 수정의 한도. 넘으면 그 수정은 Mattermost로 알리지 않는다. */
	static final int QUEUE_CAPACITY = 200;

	private static final Logger log = LoggerFactory.getLogger(MeetupMattermostListener.class);

	private final MattermostService mattermost;
	private final NotificationSettingRepository settings;
	private final UserRepository users;
	private final UserProfileRepository profiles;
	private final FrontendProperties frontend;
	private final Executor executor;

	/** 직접 만든 실행기. 서버가 꺼질 때 끈다. 테스트가 넘긴 실행기는 끄지 않으므로 null이다. */
	private final ExecutorService ownedExecutor;

	@Autowired
	MeetupMattermostListener(MattermostService mattermost, NotificationSettingRepository settings,
			UserRepository users, UserProfileRepository profiles, FrontendProperties frontend) {
		this(mattermost, settings, users, profiles, frontend, newExecutor(), true);
	}

	/** 보내는 일을 돌릴 실행기를 정한다. 테스트가 같은 스레드에서 돌려 기다리지 않고 확인할 때 쓴다. */
	MeetupMattermostListener(MattermostService mattermost, NotificationSettingRepository settings,
			UserRepository users, UserProfileRepository profiles, FrontendProperties frontend, Executor executor) {
		this(mattermost, settings, users, profiles, frontend, executor, false);
	}

	private MeetupMattermostListener(MattermostService mattermost, NotificationSettingRepository settings,
			UserRepository users, UserProfileRepository profiles, FrontendProperties frontend, Executor executor,
			boolean owned) {
		this.mattermost = mattermost;
		this.settings = settings;
		this.users = users;
		this.profiles = profiles;
		this.frontend = frontend;
		this.executor = executor;
		this.ownedExecutor = owned ? (ExecutorService) executor : null;
	}

	@TransactionalEventListener
	void onChanged(MeetupScheduleChangedEvent event) {
		if (event.receiverIds().isEmpty()) {
			return;
		}
		try {
			executor.execute(() -> deliver(event));
		}
		catch (RejectedExecutionException e) {
			log.warn("기다리는 일이 너무 많아 모임 변경을 Mattermost로 알리지 않습니다. meetupId={}", event.meetupId());
		}
	}

	private void deliver(MeetupScheduleChangedEvent event) {
		try {
			Set<Long> receiverIds = settings.findAllById(event.receiverIds()).stream()
					.filter(setting -> setting.isMattermostOn(NotificationCategory.MEETUP))
					.map(NotificationSetting::getUserId)
					.collect(Collectors.toSet());
			if (receiverIds.isEmpty()) {
				return;
			}
			Map<Long, UserProfile> receivers = profiles.findAllById(receiverIds).stream()
					.collect(Collectors.toMap(UserProfile::getUserId, Function.identity()));
			String text = text(event);
			for (User user : users.findAllById(receiverIds)) {
				UserProfile profile = receivers.get(user.getId());
				if (user.isActive() && user.getMattermostId() != null && profile != null) {
					send(event.meetupId(), user, profile.getGeneration(), text);
				}
			}
		}
		catch (RuntimeException e) {
			log.warn("모임 변경을 Mattermost로 알리지 못했습니다. meetupId={}, 원인={}", event.meetupId(),
					e.getClass().getSimpleName());
		}
	}

	/** 한 사람에게 보낸다. 실패해도 다음 사람으로 간다. */
	private void send(Long meetupId, User user, int generation, String text) {
		try {
			mattermost.sendDirectMessage(generation, user.getMattermostId(), text);
		}
		catch (RuntimeException e) {
			log.warn("모임 변경을 Mattermost로 알리지 못했습니다. meetupId={}, userId={}, 원인={}", meetupId, user.getId(),
					e.getClass().getSimpleName());
		}
	}

	private String text(MeetupScheduleChangedEvent event) {
		return "[디굴디굴] '%s' 모임의 일정이 바뀌었어요.\n%s\n%s/meetups/%d".formatted(MattermostService.plain(event.title()),
				event.changes().stream().map(MattermostService::plain).collect(Collectors.joining("\n")),
				frontend.frontendUrl(), event.meetupId()) + MattermostService.settingsGuide(frontend.frontendUrl());
	}

	@PreDestroy
	void shutdown() {
		if (ownedExecutor != null) {
			ownedExecutor.shutdown();
			try {
				ownedExecutor.awaitTermination(5, TimeUnit.SECONDS);
			}
			catch (InterruptedException e) {
				Thread.currentThread().interrupt();
			}
		}
	}

	private static ThreadPoolExecutor newExecutor() {
		ThreadPoolExecutor pool = new ThreadPoolExecutor(1, 1, 30, TimeUnit.SECONDS,
				new ArrayBlockingQueue<>(QUEUE_CAPACITY), task -> {
					Thread thread = new Thread(task, "meetup-mattermost");
					thread.setDaemon(true);
					return thread;
				}, new ThreadPoolExecutor.AbortPolicy());
		pool.allowCoreThreadTimeOut(true);
		return pool;
	}

}
