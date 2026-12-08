package com.itting.interest.dto;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * 관리자가 관심사를 고치거나 더한 뒤의 값.
 */
public record AdminInterestResponse(
		@Schema(description = "세부 관심사의 id", example = "201") Long id,
		@Schema(description = "속한 대분류의 id", example = "1") Long interestCategoryId,
		@Schema(description = "바뀌지 않는 코드", example = "bubble_tea") String code,
		@Schema(description = "이름", example = "버블티") String name,
		@Schema(description = "대분류 안에서 보여 주는 순서", example = "23") int displayOrder) {
}
