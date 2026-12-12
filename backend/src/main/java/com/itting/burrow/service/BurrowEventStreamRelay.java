package com.itting.burrow.service;

import java.util.Map;
import java.util.Set;

import com.itting.burrow.dto.FieldEntrancesChangedEventResponse;
import com.itting.realtime.service.EventStreamBus;
import com.itting.realtime.service.EventStreamConnections;
import com.itting.realtime.service.EventStreamRelay;
import com.itting.realtime.service.EventStreamSignal;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * 탐색의 실시간 소식을 브라우저로 보낸다({@code docs/api/05-explore-visit.md}의 "실시간 소식").
 *
 * <ul>
 * <li>{@code FIELD_ENTRANCES_CHANGED}: 들판에 땅굴 입구가 생기거나 사라졌다. 값은 그 들판의 학기와 캠퍼스-층뿐이다.
 * </ul>
 *
 * <p>{@link BurrowEventPublisher}가 커밋 뒤에 내는 {@link FieldEntrancesChangedEvent}를 받아 신호를 싣고, 신호가 돌아오면 이
 * 서버에 붙어 있는 모든 연결로 보낸다. 받는 사람을 고르지 않는다. 누가 어느 들판을 보고 있는지 서버는 모르고, 들판은 로그인한
 * 누구나 볼 수 있기 때문이다. 값에 개인 정보가 없고 DB를 읽지 않는다. 그 들판을 보고 있는 화면만 들판 조회 API를 다시 부른다.
 */
@Component
class BurrowEventStreamRelay implements EventStreamRelay {

	static final String FIELD_ENTRANCES_CHANGED = "FIELD_ENTRANCES_CHANGED";

	private static final String TERM_ID = "termId";

	private static final String CAMPUS_FLOOR_ID = "campusFloorId";

	private final EventStreamBus bus;

	private final EventStreamConnections connections;

	BurrowEventStreamRelay(EventStreamBus bus, EventStreamConnections connections) {
		this.bus = bus;
		this.connections = connections;
	}

	@EventListener
	void onFieldEntrancesChanged(FieldEntrancesChangedEvent event) {
		bus.publish(FIELD_ENTRANCES_CHANGED,
				Map.of(TERM_ID, event.termId(), CAMPUS_FLOOR_ID, event.campusFloorId()));
	}

	@Override
	public Set<String> signalTypes() {
		return Set.of(FIELD_ENTRANCES_CHANGED);
	}

	@Override
	public void deliver(EventStreamSignal signal) {
		connections.sendAll(FIELD_ENTRANCES_CHANGED,
				new FieldEntrancesChangedEventResponse(signal.arg(TERM_ID), signal.arg(CAMPUS_FLOOR_ID)));
	}

}
