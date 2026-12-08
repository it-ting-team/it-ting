package com.itting.interest.dto;

import com.itting.interest.domain.Interest;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * {@code PUT /api/v1/admin/interests/{interestId}}의 본문. 이름의 앞뒤 공백은 뺀다.
 */
public record InterestRenameRequest(
		@Schema(description = "새 이름. 1 ~ 30자. 다른 관심사와 겹칠 수 없다", example = "카페 투어")
		@NotBlank(message = "필수 값입니다.")
		@Size(max = Interest.NAME_MAX_LENGTH, message = "30자 이하로 써야 합니다.") String name) {

	public InterestRenameRequest {
		name = name == null ? null : name.strip();
	}

}
