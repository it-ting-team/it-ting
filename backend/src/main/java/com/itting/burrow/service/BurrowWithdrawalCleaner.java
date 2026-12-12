package com.itting.burrow.service;

import com.itting.burrow.domain.Burrow;
import com.itting.burrow.repository.BurrowEntranceRepository;
import com.itting.burrow.repository.BurrowRepository;
import com.itting.burrow.repository.BurrowVisitRepository;
import com.itting.burrow.repository.RegularBurrowRepository;
import com.itting.guestbook.service.GuestbookWithdrawalCleaner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 회원 탈퇴의 땅굴 영역 정리({@code docs/api/10-settings.md}의 "탈퇴할 때 하는 일"). 탈퇴 트랜잭션 안에서만 부른다.
 * 내가 담은 단골과 나를 담은 단골, 내가 다녀간 땅굴 방문 기록, 내 땅굴의 입구와 받은 방명록 글 · 방문 기록을 지운 뒤
 * 땅굴을 지운다(FK 순서).
 */
@Component
public class BurrowWithdrawalCleaner {

	private final BurrowRepository burrows;

	private final BurrowEntranceRepository entrances;

	private final RegularBurrowRepository regulars;

	private final GuestbookWithdrawalCleaner guestbook;

	private final BurrowVisitRepository visits;

	private final BurrowEventPublisher events;

	public BurrowWithdrawalCleaner(BurrowRepository burrows, BurrowEntranceRepository entrances,
			RegularBurrowRepository regulars, GuestbookWithdrawalCleaner guestbook, BurrowVisitRepository visits,
			BurrowEventPublisher events) {
		this.burrows = burrows;
		this.entrances = entrances;
		this.regulars = regulars;
		this.guestbook = guestbook;
		this.visits = visits;
		this.events = events;
	}

	@Transactional(propagation = Propagation.MANDATORY)
	public void clean(Long userId) {
		Long burrowId = burrows.findByUserId(userId).map(Burrow::getId).orElse(null);
		regulars.deleteAllByUserOrBurrow(userId, burrowId);
		// 내가 다녀간 기록은 지운다. 남의 땅굴의 오늘 방문자 수에서 바로 빠진다(KAN-141).
		visits.deleteByVisitor(userId);
		if (burrowId == null) {
			// 온보딩을 마치지 않아 땅굴이 없는 계정이다.
			return;
		}
		// 입구를 지우기 전에 어느 들판이었는지 읽어 둔다. 커밋된 뒤 그 들판이 바뀌었다고 알린다(FIELD_ENTRANCES_CHANGED).
		entrances.findByBurrowId(burrowId)
				.ifPresent(entrance -> events.fieldEntrancesChanged(entrance.getTermId(), entrance.getCampusFloorId()));
		entrances.deleteAllByBurrowId(burrowId);
		guestbook.cleanReceived(burrowId);
		// 내 땅굴이 받은 방문 기록. FK의 ON DELETE CASCADE로도 지워지지만 탈퇴가 지우는 것을 여기에 드러낸다.
		visits.deleteByBurrow(burrowId);
		burrows.deleteNow(burrowId);
	}

}
