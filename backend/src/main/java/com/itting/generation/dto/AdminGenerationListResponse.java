package com.itting.generation.dto;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * {@code GET /api/v1/admin/generations}의 {@code data}.
 */
public record AdminGenerationListResponse(
		@Schema(description = "기수 목록. 큰 기수부터") List<AdminGenerationResponse> items) {
}
