package com.itting.activity.service;

import java.time.Clock;
import java.util.List;

import com.itting.activity.dto.ActivityEventsRequest;
import com.itting.activity.repository.ActivityEventRepository;
import com.itting.global.error.BusinessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 화면이 보낸 행동 기록(화면 진입, 노출, 클릭)을 저장한다. */
@Service
public class ActivityEventService {

	private final ActivityEventRepository repository;

	private final Clock clock;

	public ActivityEventService(ActivityEventRepository repository, Clock clock) {
		this.repository = repository;
		this.clock = clock;
	}

	/**
	 * @param userId 로그인했으면 그 계정, 아니면 null
	 * @throws BusinessException 화면이 보낼 수 없는 종류가 있으면 {@code 400 INVALID_INPUT}
	 */
	@Transactional
	public void receive(Long userId, ActivityEventsRequest request) {
		List<ActivityEventsRequest.Event> events = request.events();
		for (int i = 0; i < events.size(); i++) {
			if (!events.get(i).name().fromClient()) {
				throw BusinessException.invalidInput("events[" + i + "].name", "화면이 보낼 수 없는 종류입니다.");
			}
		}
		// 시각은 서버가 받은 때다. 브라우저의 시계는 믿지 않는다.
		repository.saveAll(events.stream().map(e -> new ActivityEventRepository.Row(e.name(), e.target())).toList(),
				ActivityEventRepository.CLIENT, userId, request.visitId(), clock.instant());
	}

}
