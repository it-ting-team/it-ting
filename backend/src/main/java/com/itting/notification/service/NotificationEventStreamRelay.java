package com.itting.notification.service;

import java.util.Map;
import java.util.Set;

import com.itting.realtime.service.EventStreamBus;
import com.itting.realtime.service.EventStreamConnections;
import com.itting.realtime.service.EventStreamRelay;
import com.itting.realtime.service.EventStreamSignal;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * 알림의 실시간 소식을 브라우저로 보낸다({@code docs/api/09-notification.md}의 "실시간 소식").
 *
 * <ul>
 * <li>{@code NOTIFICATION_CREATED}: 새 알림이 생겼다. 값은 알림 목록의 한 줄과 같다(브라우저 푸시의 내용과 같다). 화면이 새 알림
 * 카드를 띄우는 데 쓴다. 새 메시지 알림은 묶인 줄의 시각이 바뀔 때도 나온다(메시지마다 한 번).
 * <li>{@code NOTIFICATION_UNREAD_CHANGED}: 새 알림이 생겼거나, 알림을 읽었거나, 알림 설정을 바꿔 빨간 점이 달라졌다. 값은 안
 * 읽은 수 API와 같다.
 * </ul>
 *
 * <p>알림 서비스가 커밋 뒤에 내는 {@link NotificationCreatedEvent} · {@link NotificationUnreadChangedEvent}를 받아 신호를
 * 싣고, 신호가 돌아오면 그 계정이 이 서버에 붙어 있을 때만 값을 계산해 보낸다. 받는 사람은 신호에 담긴 그 계정 하나다.
 */
@Component
class NotificationEventStreamRelay implements EventStreamRelay {

	static final String CREATED = "NOTIFICATION_CREATED";

	static final String UNREAD_CHANGED = "NOTIFICATION_UNREAD_CHANGED";

	private static final String USER_ID = "userId";

	private static final String NOTIFICATION_ID = "notificationId";

	private final EventStreamBus bus;

	private final EventStreamConnections connections;

	private final NotificationQueryService notificationQueryService;

	NotificationEventStreamRelay(EventStreamBus bus, EventStreamConnections connections,
			NotificationQueryService notificationQueryService) {
		this.bus = bus;
		this.connections = connections;
		this.notificationQueryService = notificationQueryService;
	}

	@EventListener
	void onCreated(NotificationCreatedEvent event) {
		bus.publish(CREATED, Map.of(USER_ID, event.userId(), NOTIFICATION_ID, event.notificationId()));
	}

	@EventListener
	void onUnreadChanged(NotificationUnreadChangedEvent event) {
		bus.publish(UNREAD_CHANGED, Map.of(USER_ID, event.userId()));
	}

	@Override
	public Set<String> signalTypes() {
		return Set.of(CREATED, UNREAD_CHANGED);
	}

	@Override
	public void deliver(EventStreamSignal signal) {
		Long userId = signal.arg(USER_ID);
		if (!connections.isConnected(userId)) {
			return;
		}
		if (CREATED.equals(signal.type())) {
			// 받는 사람의 알림일 때만 값이 나온다(findItem). 그 사이에 지워졌으면 보내지 않는다.
			notificationQueryService.findItem(signal.arg(NOTIFICATION_ID), userId)
					.ifPresent(item -> connections.send(userId, CREATED, item));
			return;
		}
		connections.send(userId, UNREAD_CHANGED, notificationQueryService.unreadCount(userId));
	}

}
