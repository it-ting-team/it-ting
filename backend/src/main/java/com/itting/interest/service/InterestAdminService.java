package com.itting.interest.service;

import com.itting.global.error.BusinessException;
import com.itting.interest.domain.Interest;
import com.itting.interest.domain.InterestErrorCode;
import com.itting.interest.dto.AdminInterestResponse;
import com.itting.interest.dto.InterestCreateRequest;
import com.itting.interest.dto.InterestRenameRequest;
import com.itting.interest.repository.InterestCategoryRepository;
import com.itting.interest.repository.InterestRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 관리자가 세부 관심사의 이름을 고치고 새 관심사를 더한다({@code docs/spec/11-admin.md}의 관심사).
 * 숨기거나 지우거나 순서를 바꾸지 않는다.
 */
@Service
@Transactional
public class InterestAdminService {

	private static final Logger log = LoggerFactory.getLogger(InterestAdminService.class);

	/** {@code interest.code}의 UNIQUE 키 이름(마이그레이션 {@code add_interest_code}). */
	private static final String CODE_UNIQUE_KEY = "uk_interest_code";

	private final InterestRepository interestRepository;

	private final InterestCategoryRepository interestCategoryRepository;

	public InterestAdminService(InterestRepository interestRepository,
			InterestCategoryRepository interestCategoryRepository) {
		this.interestRepository = interestRepository;
		this.interestCategoryRepository = interestCategoryRepository;
	}

	/**
	 * 이름을 고친다. 코드와 순서는 그대로다.
	 *
	 * @throws BusinessException 없거나 지운 관심사면 {@code INTEREST_NOT_FOUND}, 다른 관심사가 쓰는 이름이면
	 * {@code INTEREST_NAME_DUPLICATED}
	 */
	public AdminInterestResponse rename(Long adminId, Long interestId, InterestRenameRequest request) {
		Interest interest = interestRepository.findForUpdate(interestId)
				.orElseThrow(() -> new BusinessException(InterestErrorCode.INTEREST_NOT_FOUND));
		if (interestRepository.existsByNameAndIdNot(request.name(), interestId) || isCode(request.name())) {
			throw new BusinessException(InterestErrorCode.INTEREST_NAME_DUPLICATED);
		}
		String before = interest.getName();
		interest.rename(request.name());
		try {
			interestRepository.flush();
		}
		catch (DataIntegrityViolationException e) {
			throw duplicated(e);
		}
		log.info("관심사 이름을 고쳤습니다. adminId={}, interestId={}, before={}, after={}", adminId, interestId, before,
				request.name());
		return toResponse(interest);
	}

	/**
	 * 새 관심사를 그 대분류의 맨 뒤에 붙인다. 대분류의 줄을 잠가 같은 대분류에 동시에 더해도 순서가 겹치지 않는다.
	 *
	 * @throws BusinessException 없거나 지운 대분류면 {@code INTEREST_CATEGORY_NOT_FOUND}, 이미 있는 코드면
	 * {@code INTEREST_CODE_DUPLICATED}, 이미 있는 이름이면 {@code INTEREST_NAME_DUPLICATED}
	 */
	public AdminInterestResponse create(Long adminId, InterestCreateRequest request) {
		interestCategoryRepository.findForUpdate(request.interestCategoryId())
				.orElseThrow(() -> new BusinessException(InterestErrorCode.INTEREST_CATEGORY_NOT_FOUND));
		if (interestRepository.existsByCode(request.code()) || interestRepository.existsByName(request.code())) {
			throw new BusinessException(InterestErrorCode.INTEREST_CODE_DUPLICATED);
		}
		if (interestRepository.existsByName(request.name()) || isCode(request.name())) {
			throw new BusinessException(InterestErrorCode.INTEREST_NAME_DUPLICATED);
		}
		int next = interestRepository.findMaxDisplayOrder(request.interestCategoryId(),
				Interest.HIDDEN_DISPLAY_ORDER) + 1;
		Interest interest;
		try {
			interest = interestRepository.saveAndFlush(
					Interest.create(request.interestCategoryId(), request.code(), request.name(), (short) next));
		}
		catch (DataIntegrityViolationException e) {
			throw duplicated(e);
		}
		log.info("관심사를 더했습니다. adminId={}, interestId={}, code={}", adminId, interest.getId(), interest.getCode());
		return toResponse(interest);
	}

	/**
	 * 이름이 어느 관심사의 코드와 같은 글자인가. 앱은 관심사를 코드로도 이름으로도 찾으므로, 이름이 코드와 같으면 다른 관심사의 가구가 놓인다.
	 * 그래서 이름과 코드는 서로도 겹칠 수 없다(자기 코드와 같은 이름도 받지 않는다).
	 */
	private boolean isCode(String name) {
		return interestRepository.existsByCode(name);
	}

	/**
	 * 위의 겹침 검사를 함께 통과한 두 요청 가운데 늦은 쪽은 DB의 UNIQUE에 걸린다. 그때도 같은 409로 답한다.
	 */
	private static BusinessException duplicated(DataIntegrityViolationException e) {
		String message = String.valueOf(e.getMostSpecificCause().getMessage());
		return new BusinessException(message.contains(CODE_UNIQUE_KEY) ? InterestErrorCode.INTEREST_CODE_DUPLICATED
				: InterestErrorCode.INTEREST_NAME_DUPLICATED);
	}

	private static AdminInterestResponse toResponse(Interest interest) {
		return new AdminInterestResponse(interest.getId(), interest.getInterestCategoryId(), interest.getCode(),
				interest.getName(), interest.getDisplayOrder());
	}

}
