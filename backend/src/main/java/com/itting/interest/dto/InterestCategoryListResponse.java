package com.itting.interest.dto;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * {@code GET /api/v1/interest-categories}의 {@code data}.
 */
public record InterestCategoryListResponse(
		@Schema(description = "대분류 목록. id 순") List<InterestCategoryResponse> items) {

	public record InterestCategoryResponse(
			@Schema(description = "대분류의 id", example = "1") Long id,
			@Schema(description = "대분류 이름", example = "음식·음료") String name,
			@Schema(description = "그 대분류의 세부 관심사 목록. 보여 주는 순서(명세 00 공통 5의 표 순서)이고 id 순이 아니다") List<InterestResponse> interests) {
	}

	public record InterestResponse(
			@Schema(description = "세부 관심사의 id. 관심사를 저장하는 API의 interestIds에는 이 값을 보낸다", example = "1") Long id,
			@Schema(description = "바뀌지 않는 코드. 앱이 이 코드로 가구 · 무드를 고른다", example = "restaurant_tour") String code,
			@Schema(description = "세부 관심사 이름. 관리자가 고칠 수 있다", example = "맛집탐방") String name,
			@Schema(description = "그 관심사를 고른 사람 수. 아무도 고르지 않았으면 0", example = "57") long userCount) {
	}

}
