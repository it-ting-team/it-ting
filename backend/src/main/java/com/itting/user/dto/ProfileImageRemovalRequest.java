package com.itting.user.dto;

import com.itting.user.domain.ProfileImageRemoval;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * {@code POST /api/v1/admin/users/{userId}/profile-image-removals}의 본문. 사유의 앞뒤 공백은 뺀다.
 */
public record ProfileImageRemovalRequest(
		@Schema(description = "지우는 사유. 1 ~ 200자", example = "다른 사람의 사진을 올림")
		@NotBlank(message = "필수 값입니다.")
		@Size(max = ProfileImageRemoval.REASON_MAX_LENGTH, message = "200자 이하로 써야 합니다.") String reason) {

	public ProfileImageRemovalRequest {
		reason = reason == null ? null : reason.strip();
	}

}
