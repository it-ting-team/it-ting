package com.itting.user.dto;

import com.itting.user.domain.SuspensionReason;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * {@code PUT /api/v1/admin/users/{userId}/suspensions/{suspensionId}/lift}의 본문. 사유의 앞뒤 공백은 뺀다.
 */
public record SuspensionLiftRequest(
		@Schema(description = "해제 사유. 1 ~ 200자", example = "신고 내용을 다시 확인함")
		@NotBlank(message = "필수 값입니다.")
		@Size(max = SuspensionReason.LIFT_REASON_MAX_LENGTH, message = "200자 이하로 써야 합니다.") String reason) {

	public SuspensionLiftRequest {
		reason = reason == null ? null : reason.strip();
	}

}
