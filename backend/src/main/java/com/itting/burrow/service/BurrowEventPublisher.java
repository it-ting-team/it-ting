package com.itting.burrow.service;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * 땅굴의 이벤트를 트랜잭션이 커밋된 뒤에 낸다. 되돌려진 일을 알리지 않는다. 브라우저로 보내는 일(실시간 소식)은 이 이벤트를 받는
 * {@link BurrowEventStreamRelay}가 한다.
 */
@Component
class BurrowEventPublisher {

	private final ApplicationEventPublisher publisher;

	BurrowEventPublisher(ApplicationEventPublisher publisher) {
		this.publisher = publisher;
	}

	/** 이 들판에 입구가 생기거나 사라졌다. */
	void fieldEntrancesChanged(Long termId, Long campusFloorId) {
		afterCommit(new FieldEntrancesChangedEvent(termId, campusFloorId));
	}

	private void afterCommit(Object event) {
		if (!TransactionSynchronizationManager.isSynchronizationActive()) {
			publisher.publishEvent(event);
			return;
		}
		TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
			@Override
			public void afterCommit() {
				publisher.publishEvent(event);
			}
		});
	}

}
