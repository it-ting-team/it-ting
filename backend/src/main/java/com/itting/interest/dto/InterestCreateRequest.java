package com.itting.interest.dto;

import com.itting.interest.domain.Interest;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * {@code POST /api/v1/admin/interests}의 본문. 이름의 앞뒤 공백은 뺀다.
 */
public record InterestCreateRequest(
		@Schema(description = "붙일 대분류의 id", example = "1")
		@NotNull(message = "필수 값입니다.") Long interestCategoryId,
		@Schema(description = "코드. 앱에 들어 있는 가구의 코드다. 영어 소문자 · 숫자 · 밑줄 1 ~ 40자", example = "bubble_tea")
		@NotBlank(message = "필수 값입니다.")
		@Size(max = Interest.CODE_MAX_LENGTH, message = "40자 이하로 써야 합니다.")
		@Pattern(regexp = Interest.CODE_PATTERN, message = "영어 소문자, 숫자, 밑줄만 쓸 수 있습니다.") String code,
		@Schema(description = "이름. 1 ~ 30자. 다른 관심사와 겹칠 수 없다", example = "버블티")
		@NotBlank(message = "필수 값입니다.")
		@Size(max = Interest.NAME_MAX_LENGTH, message = "30자 이하로 써야 합니다.") String name) {

	public InterestCreateRequest {
		name = name == null ? null : name.strip();
	}

}
