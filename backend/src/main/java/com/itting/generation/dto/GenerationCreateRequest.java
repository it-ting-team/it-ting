package com.itting.generation.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * {@code POST /api/v1/admin/generations}의 본문.
 */
public record GenerationCreateRequest(
		@Schema(description = "기수. 1 ~ 99", example = "17") @NotNull @Min(1) @Max(99) Integer generation) {
}
