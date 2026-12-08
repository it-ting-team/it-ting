package com.itting.user.dto;

import com.itting.user.domain.SuspensionReason;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * {@code POST /api/v1/admin/users/{userId}/suspensions}의 본문. 덧붙인 글의 앞뒤 공백은 빼고, 빈 글은 없는 것으로 본다.
 */
public record SuspensionCreateRequest(
		@Schema(description = "SPAM(스팸·홍보), ABUSE(욕설·비하·괴롭힘), OBSCENE(음란물), SERVICE_ABUSE(서비스 악용), "
				+ "PRIVACY_EXPOSURE(개인정보 노출), ETC(기타) 가운데 하나", example = "SPAM")
		@NotNull(message = "필수 값입니다.") SuspensionReason reason,
		@Schema(description = "덧붙이는 글. 없으면 null. 100자 이하", example = "외부 판매 링크 반복")
		@Size(max = SuspensionReason.NOTE_MAX_LENGTH, message = "100자 이하로 써야 합니다.") String note) {

	public SuspensionCreateRequest {
		note = note == null || note.isBlank() ? null : note.strip();
	}

}
