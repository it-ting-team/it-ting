package com.itting.term.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * {@code POST /api/v1/admin/terms}의 본문. 열려는 학기를 보낸다. 지금 학기의 다음 학기여야 한다.
 */
public record TermOpenRequest(
		@Schema(description = "연도", example = "2027") @NotNull @Min(2026) @Max(2100) Integer year,
		@Schema(description = "1은 상반기, 2는 하반기", example = "1") @NotNull @Min(1) @Max(2) Integer half) {
}
