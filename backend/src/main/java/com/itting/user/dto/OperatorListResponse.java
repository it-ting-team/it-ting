package com.itting.user.dto;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * {@code GET /api/v1/admin/operators}의 {@code data}.
 */
public record OperatorListResponse(
		@Schema(description = "운영자. 계정을 만든 순서") List<OperatorResponse> operators) {
}
