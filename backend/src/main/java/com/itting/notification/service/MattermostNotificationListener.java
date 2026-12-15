package com.itting.notification.service;

import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

import com.itting.auth.service.MattermostService;
import com.itting.global.config.FrontendProperties;
import com.itting.notification.domain.NotificationSetting;
import com.itting.notification.dto.NotificationItemResponse;
import com.itting.notification.repository.NotificationSettingRepository;
import com.itting.user.domain.User;
import com.itting.user.domain.UserProfile;
import com.itting.user.repository.UserProfileRepository;
import com.itting.user.repository.UserRepository;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * 모임 신청 · 수락 · 취소 · 삭제와 대화 요청 · 수락 알림이 생기면({@link NotificationCreatedEvent}) Mattermost DM도 보낸다.
 * 다른 종류의 알림은 보내지 않는다.
 *
 * <ul>
 * <li>이벤트는 알림을 만든 트랜잭션이 커밋된 뒤에 나온다. 그 갈래의 알림을 끈 사람에게는 알림이 생기지 않으므로 DM도 없다.
 * <li>알림 설정에서 그 갈래의 Mattermost를 켠 사람에게만 보낸다({@link NotificationSetting#isMattermostOn}).
 * <li>닉네임 · 모임 이름 · 링크만 담는다. 대화 요청에 적은 인사는 담지 않는다.
 * <li>맨 밑에 Mattermost 알림을 끄는 방법을 붙인다({@link MattermostService#settingsGuide}).
 * <li>스레드 하나로 차례대로 보낸다. 실패하면 로그만 남기고 다시 보내지 않는다(앱 안 알림은 남아 있다).
 * <li>로그에는 알림의 id만 남긴다. Mattermost ID와 글은 남기지 않는다.
 * </ul>
 */
@Component
class MattermostNotificationListener {

	/** 보내길 기다리는 알림의 한도. 넘으면 그 알림은 Mattermost로 보내지 않는다. */
	static final int QUEUE_CAPACITY = 1_000;

	private static final Logger log = LoggerFactory.getLogger(MattermostNotificationListener.class);

	private final MattermostService mattermost;

	private final NotificationQueryService notifications;

	private final NotificationSettingRepository settings;

	private final UserRepository users;

	private final UserProfileRepository profiles;

	private final FrontendProperties frontend;

	private final Executor executor;

	/** 직접 만든 실행기. 서버가 꺼질 때 끈다. 테스트가 넘긴 실행기는 끄지 않으므로 null이다. */
	private final ExecutorService ownedExecutor;

	@Autowired
	MattermostNotificationListener(MattermostService mattermost, NotificationQueryService notifications,
			NotificationSettingRepository settings, UserRepository users, UserProfileRepository profiles,
			FrontendProperties frontend) {
		this(mattermost, notifications, settings, users, profiles, frontend, newExecutor(), true);
	}

	/** 보내는 일을 돌릴 실행기를 정한다. 테스트가 같은 스레드에서 돌려 기다리지 않고 확인할 때 쓴다. */
	MattermostNotificationListener(MattermostService mattermost, NotificationQueryService notifications,
			NotificationSettingRepository settings, UserRepository users, UserProfileRepository profiles,
			FrontendProperties frontend, Executor executor) {
		this(mattermost, notifications, settings, users, profiles, frontend, executor, false);
	}

	private MattermostNotificationListener(MattermostService mattermost, NotificationQueryService notifications,
			NotificationSettingRepository settings, UserRepository users, UserProfileRepository profiles,
			FrontendProperties frontend, Executor executor,
			boolean owned) {
		this.mattermost = mattermost;
		this.notifications = notifications;
		this.settings = settings;
		this.users = users;
		this.profiles = profiles;
		this.frontend = frontend;
		this.executor = executor;
		this.ownedExecutor = owned ? (ExecutorService) executor : null;
	}

	@EventListener
	void onCreated(NotificationCreatedEvent event) {
		try {
			executor.execute(() -> deliver(event));
		}
		catch (RejectedExecutionException e) {
			log.warn("기다리는 알림이 너무 많아 Mattermost로 보내지 않습니다. notificationId={}", event.notificationId());
		}
	}

	private void deliver(NotificationCreatedEvent event) {
		try {
			NotificationItemResponse item = notifications.findItem(event.notificationId(), event.userId()).orElse(null);
			if (item == null || !settings.findById(event.userId())
					.filter(setting -> setting.isMattermostOn(item.category()))
					.isPresent()) {
				return;
			}
			String text = text(item);
			if (text == null) {
				return;
			}
			User user = users.findById(event.userId()).orElse(null);
			UserProfile profile = profiles.findById(event.userId()).orElse(null);
			if (user == null || profile == null || !user.isActive() || user.getMattermostId() == null) {
				return;
			}
			mattermost.sendDirectMessage(profile.getGeneration(), user.getMattermostId(),
					"[디굴디굴] " + text + MattermostService.settingsGuide(frontend.frontendUrl()));
		}
		catch (RuntimeException e) {
			log.warn("알림을 Mattermost로 보내지 못했습니다. notificationId={}, 원인={}", event.notificationId(),
					e.getClass().getSimpleName());
		}
	}

	/** 보낼 글과 링크. Mattermost로 보내지 않는 종류면 null. 링크는 앱에서 그 알림을 눌렀을 때 가는 곳과 같다. */
	private String text(NotificationItemResponse item) {
		Long targetId = item.target().id();
		return switch (item.type()) {
			case MEETUP_APPLICATION_RECEIVED -> line("%s님이 %s에 참여를 신청했어요.".formatted(actor(item), meetup(item)),
					"/meetups/me?tab=hosting&manage=" + targetId);
			case MEETUP_APPLICATION_ACCEPTED -> line("%s 참여 신청이 수락됐어요.".formatted(meetup(item)), "/meetups/" + targetId);
			case MEETUP_CANCELED -> line("%s이 취소됐어요.".formatted(meetup(item)), "/meetups/" + targetId);
			// 지운 모임은 열 수 없으므로 모임 목록으로 보낸다.
			case MEETUP_DELETED -> line("신청한 %s이 삭제됐어요.".formatted(meetup(notifications
					.deletedTargetTitle(item.target().type(), targetId).orElse(null))), "/meetups");
			case CHAT_REQUEST_RECEIVED -> line("%s님이 대화를 요청했어요.".formatted(actor(item)), "/chat/requests");
			case CHAT_REQUEST_ACCEPTED -> line("%s님이 대화 요청을 수락했어요.".formatted(actor(item)), "/chat/" + targetId);
			default -> null;
		};
	}

	private String line(String sentence, String path) {
		return sentence + "\n" + frontend.frontendUrl() + path;
	}

	/** 그 사이에 탈퇴했으면 닉네임이 없다. */
	private static String actor(NotificationItemResponse item) {
		return item.actor() == null || item.actor().nickname() == null ? "탈퇴한 사용자"
				: MattermostService.plain(item.actor().nickname());
	}

	private static String meetup(NotificationItemResponse item) {
		return meetup(item.target().title());
	}

	private static String meetup(String title) {
		return title == null ? "모임" : "'%s' 모임".formatted(MattermostService.plain(title));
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
					Thread thread = new Thread(task, "notification-mattermost");
					thread.setDaemon(true);
					return thread;
				}, new ThreadPoolExecutor.AbortPolicy());
		pool.allowCoreThreadTimeOut(true);
		return pool;
	}

}
