package com.itting.question.service;

import com.itting.global.error.BusinessException;
import com.itting.interest.domain.InterestErrorCode;
import com.itting.interest.repository.InterestCategoryRepository;
import com.itting.question.domain.IntroQuestion;
import com.itting.question.domain.IntroQuestionErrorCode;
import com.itting.question.domain.IntroQuestionType;
import com.itting.question.dto.IntroQuestionListResponse.IntroQuestionResponse;
import com.itting.question.dto.IntroQuestionSaveRequest;
import com.itting.question.repository.IntroQuestionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 관리자가 자기소개 질문을 더하고 고친다({@code docs/spec/11-admin.md}의 기능 목록 2 ~ 4). 숨기거나 지우지 않는다.
 */
@Service
@Transactional
public class IntroQuestionAdminService {

	private static final Logger log = LoggerFactory.getLogger(IntroQuestionAdminService.class);

	private final IntroQuestionRepository introQuestionRepository;

	private final InterestCategoryRepository interestCategoryRepository;

	public IntroQuestionAdminService(IntroQuestionRepository introQuestionRepository,
			InterestCategoryRepository interestCategoryRepository) {
		this.introQuestionRepository = introQuestionRepository;
		this.interestCategoryRepository = interestCategoryRepository;
	}

	/**
	 * @throws BusinessException 종류와 대분류의 짝이 맞지 않으면 {@code INVALID_INPUT}, 없거나 지운 대분류면
	 * {@code INTEREST_CATEGORY_NOT_FOUND}
	 */
	public IntroQuestionResponse create(Long adminId, IntroQuestionSaveRequest request) {
		check(request);
		IntroQuestion question = introQuestionRepository.saveAndFlush(
				IntroQuestion.create(request.type(), request.interestCategoryId(), request.content()));
		log.info("자기소개 질문을 더했습니다. adminId={}, introQuestionId={}", adminId, question.getId());
		return toResponse(question);
	}

	/**
	 * 문구, 종류, 대분류를 보낸 값으로 바꾼다. 이미 이 질문에 답한 사람의 답은 그대로 둔다.
	 *
	 * @throws BusinessException 없는 질문이면 {@code INTRO_QUESTION_NOT_FOUND}, 그 밖에는 더할 때와 같다
	 */
	public IntroQuestionResponse update(Long adminId, Long introQuestionId, IntroQuestionSaveRequest request) {
		IntroQuestion question = introQuestionRepository.findForUpdate(introQuestionId)
				.orElseThrow(() -> new BusinessException(IntroQuestionErrorCode.INTRO_QUESTION_NOT_FOUND));
		check(request);
		question.update(request.type(), request.interestCategoryId(), request.content());
		introQuestionRepository.flush();
		log.info("자기소개 질문을 고쳤습니다. adminId={}, introQuestionId={}", adminId, introQuestionId);
		return toResponse(question);
	}

	/** 관심사 질문은 대분류가 꼭 있고 TMI 질문은 없어야 한다(DB의 CHECK와 같은 규칙). */
	private void check(IntroQuestionSaveRequest request) {
		if (request.type() == IntroQuestionType.TMI) {
			if (request.interestCategoryId() != null) {
				throw BusinessException.invalidInput("interestCategoryId", "TMI 질문에는 대분류를 보낼 수 없습니다.");
			}
			return;
		}
		if (request.interestCategoryId() == null) {
			throw BusinessException.invalidInput("interestCategoryId", "관심사 질문은 대분류가 필요합니다.");
		}
		if (!interestCategoryRepository.existsByIdAndDeletedAtIsNull(request.interestCategoryId())) {
			throw new BusinessException(InterestErrorCode.INTEREST_CATEGORY_NOT_FOUND);
		}
	}

	private static IntroQuestionResponse toResponse(IntroQuestion question) {
		return new IntroQuestionResponse(question.getId(), question.getType(), question.getInterestCategoryId(),
				question.getContent());
	}

}
