package com.itting.generation.dto;

import java.time.Instant;

import com.itting.generation.domain.MattermostWebhook;
import io.swagger.v3.oas.annotations.media.Schema;

/**
 * 관리자가 보는 웹후크 하나. 주소 전체는 주지 않는다.
 */
public record MattermostWebhookResponse(
		@Schema(description = "웹후크 id") Long id,
		@Schema(description = "메모", example = "준환 계정") String memo,
		@Schema(description = "주소의 끝 4글자", example = "x7kq") String urlTail,
		@Schema(description = "등록한 시각") Instant createdAt) {

	public static MattermostWebhookResponse from(MattermostWebhook webhook) {
		return new MattermostWebhookResponse(webhook.getId(), webhook.getMemo(), webhook.urlTail(),
				webhook.getCreatedAt());
	}

}
