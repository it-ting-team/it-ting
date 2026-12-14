package com.itting.burrow.dto;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * 오늘의 추천을 받을 때 고르는 값. 캠퍼스를 고르지 않으면 전체 캠퍼스, 층을 고르지 않으면 전체 층이다.
 * 층은 캠퍼스를 하나만 골랐을 때(또는 고르지 않았을 때) 그 층의 캠퍼스와 함께만 고른다.
 */
public record DailyRecommendationRequest(
		@Schema(description = "고른 캠퍼스 id. 없거나 빈 목록이면 전체 캠퍼스", example = "[1, 2]")
		@Size(max = 50) List<Long> campusIds,
		@Schema(description = "고른 캠퍼스-층 id. 없거나 null이면 전체 층", example = "12", nullable = true)
		Long campusFloorId,
		@Schema(description = "고른 기수", example = "14")
		@NotNull Integer generation) {

	public DailyRecommendationRequest {
		campusIds = campusIds == null ? List.of() : List.copyOf(campusIds.stream().distinct().toList());
	}

}
