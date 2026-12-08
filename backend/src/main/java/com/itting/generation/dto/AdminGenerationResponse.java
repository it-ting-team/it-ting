package com.itting.generation.dto;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * 관리자가 보는 기수 하나와 그 기수의 웹후크.
 */
public record AdminGenerationResponse(
		@Schema(description = "기수", example = "15") int generation,
		@Schema(description = "SSAFY 인증이 켜져 있는지") boolean isVerificationEnabled,
		@Schema(description = "웹후크 목록. 등록한 순서") List<MattermostWebhookResponse> webhooks) {
}
