package com.itting.community.dto;

import com.itting.community.domain.ReportHandling;
import com.itting.community.domain.ReportRules;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * {@code POST /api/v1/admin/report-targets/{targetType}/{targetId}/actions}의 본문. 사유의 앞뒤 공백은 뺀다.
 */
public record AdminReportActionRequest(
		@Schema(description = "RESTORE(복구), DELETE(삭제), DISMISS(문제없음) 가운데 하나", example = "RESTORE")
		@NotNull(message = "필수 값입니다.") ReportHandling action,
		@Schema(description = "처리 사유. 1 ~ 200자", example = "문제없는 글")
		@NotBlank(message = "필수 값입니다.")
		@Size(max = ReportRules.ACTION_REASON_MAX_LENGTH, message = "200자 이하로 써야 합니다.") String reason) {

	public AdminReportActionRequest {
		reason = reason == null ? null : reason.strip();
	}

}
