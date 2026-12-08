package com.itting.generation.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * {@code POST /api/v1/admin/generations/{generation}/webhooks}의 본문. 두 값 모두 앞뒤 공백을 뗀다.
 */
public record MattermostWebhookCreateRequest(
		@Schema(description = "Incoming Webhook 주소. https://로 시작하고 공백이 없다. 500자까지")
		@NotBlank @Size(max = 500) @Pattern(regexp = "^https://\\S+$", message = "https://로 시작하는 주소여야 합니다.")
		String url,
		@Schema(description = "누구 계정의 웹후크인지 알아보는 메모. 20자까지", example = "준환 계정")
		@NotBlank @Size(max = 20) String memo) {

	/** 앞뒤 공백을 뗀 뒤에 검사한다(복사해 붙이다 딸려 온 공백 때문에 거절하지 않는다). */
	public MattermostWebhookCreateRequest {
		url = url == null ? null : url.strip();
		memo = memo == null ? null : memo.strip();
	}

}
