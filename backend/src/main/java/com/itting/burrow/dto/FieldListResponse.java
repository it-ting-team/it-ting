package com.itting.burrow.dto;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;

public record FieldListResponse(List<FieldResponse> items) {

	public record FieldResponse(Long campusFloorId,
			@Schema(description = "그 학기와 층에 입구가 하나도 없는지. 빈 층은 목록에서 빼므로 늘 false(이전 화면 호환으로 남김)") boolean isEmpty,
			@Schema(description = "그 학기와 층의 땅굴 수(활동 중인 계정만, 내 땅굴 포함). 1 이상", example = "10") int burrowCount) {
	}

}
