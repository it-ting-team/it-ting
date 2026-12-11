package com.itting.burrow.service;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

import com.itting.burrow.domain.Burrow;
import com.itting.burrow.dto.TodayVisitorCountResponse;
import com.itting.burrow.repository.BurrowRepository;
import com.itting.burrow.repository.BurrowVisitRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 땅굴에 다녀간 날을 남기고, 주인에게 오늘 다녀간 사람 수를 준다(KAN-141).
 *
 * <p>"오늘"은 한국 시간의 날짜다. 한 사람은 한 땅굴에 하루 한 번만 센다. 주인 자신은 세지 않는다.
 * 누가 다녀갔는지는 어떤 응답에도 담지 않고, 로그에도 방문자와 땅굴을 함께 남기지 않는다.
 */
@Service
@Transactional(readOnly = true)
public class BurrowVisitService {

	/** 날짜를 자르는 기준. 한국 시간이다. */
	public static final ZoneId ZONE = ZoneId.of("Asia/Seoul");

	private final BurrowService burrowService;

	private final BurrowRepository burrowRepository;

	private final BurrowVisitRepository visitRepository;

	private final Clock clock;

	public BurrowVisitService(BurrowService burrowService, BurrowRepository burrowRepository,
			BurrowVisitRepository visitRepository, Clock clock) {
		this.burrowService = burrowService;
		this.burrowRepository = burrowRepository;
		this.visitRepository = visitRepository;
		this.clock = clock;
	}

	/**
	 * 오늘 이 땅굴에 다녀간 것으로 남긴다. 같은 날 다시 불러도 한 줄이다. 내 땅굴이면 아무것도 남기지 않는다.
	 *
	 * <p>탈퇴와 동시에 불려도 탈퇴한 사람의 기록이 남지 않도록 방명록 · 단골처럼 두 계정과 땅굴을 잠근 뒤 넣는다.
	 *
	 * @throws com.itting.global.error.BusinessException 없는 땅굴이거나 주인이 탈퇴했으면 {@code BURROW_NOT_FOUND}
	 */
	@Transactional
	public void record(Long visitorId, Long burrowId) {
		Burrow burrow = burrowService.lockForInteraction(burrowId, visitorId);
		if (burrow.getUserId().equals(visitorId)) {
			return;
		}
		Instant now = clock.instant();
		visitRepository.saveIfAbsent(burrowId, visitorId, today(now), now);
	}

	/** 오늘 내 땅굴에 다녀간 사람 수. */
	public TodayVisitorCountResponse countToday(Long ownerId) {
		Burrow burrow = burrowRepository.findByUserId(ownerId)
				.orElseThrow(() -> new IllegalStateException("온보딩을 마쳤는데 땅굴이 없는 계정: " + ownerId));
		return new TodayVisitorCountResponse(visitRepository.countVisitors(burrow.getId(), today(clock.instant())));
	}

	private static LocalDate today(Instant now) {
		return LocalDate.ofInstant(now, ZONE);
	}

}
