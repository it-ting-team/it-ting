package com.itting.term.service;

import com.itting.global.error.BusinessException;
import com.itting.term.domain.Term;
import com.itting.term.domain.TermErrorCode;
import com.itting.term.dto.TermListResponse.TermResponse;
import com.itting.term.repository.TermRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 관리자의 새 학기 열기.
 *
 * 학기 한 줄이 생기면 캠퍼스-층마다 새 들판이 생긴 것이다(들판은 학기와 캠퍼스-층의 짝이다).
 * 땅굴이 있는 사용자는 다음 요청부터 새 학기의 캠퍼스 · 층을 골라야 한다({@code NextStepService}).
 */
@Service
public class TermAdminService {

	private static final Logger log = LoggerFactory.getLogger(TermAdminService.class);

	private final TermRepository termRepository;

	private final Clock clock;

	public TermAdminService(TermRepository termRepository, Clock clock) {
		this.termRepository = termRepository;
		this.clock = clock;
	}

	/**
	 * 지금 학기의 다음 학기를 연다. 요청한 학기가 다음 학기가 아니면 열지 않는다.
	 * 지금 학기를 잠그고 하므로 두 번 누르거나 두 관리자가 함께 눌러도 한 학기만 열린다.
	 */
	@Transactional
	public TermResponse openNext(Long adminId, int year, int half) {
		Instant now = clock.instant();
		Optional<Term> current = termRepository.findCurrentForUpdate(now);
		if (current.isPresent() && !isNext(current.get(), year, half)) {
			throw new BusinessException(TermErrorCode.TERM_NOT_NEXT);
		}
		// 앞으로 열리게 DB에 미리 넣어 둔 학기와 겹칠 때
		if (termRepository.existsByYearAndHalf((short) year, (byte) half)) {
			throw new BusinessException(TermErrorCode.TERM_NOT_NEXT);
		}
		Term term;
		try {
			term = termRepository.saveAndFlush(Term.open(year, half, now));
		}
		catch (DataIntegrityViolationException e) {
			throw new BusinessException(TermErrorCode.TERM_NOT_NEXT);
		}
		log.info("새 학기를 열었습니다. termId={}, year={}, half={}, adminId={}", term.getId(), year, half, adminId);
		return new TermResponse(term.getId(), term.getYear(), term.getHalf(), true);
	}

	private static boolean isNext(Term current, int year, int half) {
		int nextYear = current.getHalf() == 1 ? current.getYear() : current.getYear() + 1;
		int nextHalf = current.getHalf() == 1 ? 2 : 1;
		return year == nextYear && half == nextHalf;
	}

}
