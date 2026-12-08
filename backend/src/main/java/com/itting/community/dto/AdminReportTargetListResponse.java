package com.itting.community.dto;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * {@code GET /api/v1/admin/report-targets}의 {@code data}. 페이지 방식이다.
 */
public record AdminReportTargetListResponse(
		@Schema(description = "신고 대상. OPEN은 최근에 신고받은 것부터, CLOSED는 최근에 처리한 것부터")
		List<AdminReportTargetResponse> items,
		@Schema(description = "지금 페이지 번호. 1부터", example = "1") int page,
		@Schema(description = "한 페이지의 대상 수", example = "20") int size,
		@Schema(description = "대상 수", example = "3") long totalItems,
		@Schema(description = "전체 페이지 수. 대상이 없으면 0", example = "1") int totalPages) {
}
