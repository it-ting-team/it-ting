package com.itting.burrow.dto;

import java.util.Optional;

import com.itting.user.dto.KeyRequiredStringDeserializer;
import com.itting.user.dto.MoleUpdateRequest;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.valueextraction.Unwrapping;
import tools.jackson.databind.annotation.JsonDeserialize;

/**
 * {@code PATCH /api/v1/me/burrow}의 본문. 내 땅굴에서 주인이 바꿀 수 있는 값이고, 지금은 벽지 하나다.
 *
 * <p>{@code wallpaper} 키는 꼭 보낸다. 키가 빠지면 null이 되어 {@code @NotNull}에 걸리고, {@code "wallpaper": null}("자동")은
 * 빈 {@link Optional}이 된다({@link KeyRequiredStringDeserializer}). 벽지 코드는 두더지 아이템 코드처럼 모양만 본다.
 */
public record BurrowUpdateRequest(
		@Schema(description = "벽지 코드. 고르지 않고 대표 관심사를 따르게 하려면(\"자동\") null", example = "WALLPAPER_02_STARS", nullable = true, requiredMode = Schema.RequiredMode.REQUIRED, implementation = String.class)
		@JsonDeserialize(using = KeyRequiredStringDeserializer.class)
		@NotNull(message = REQUIRED, payload = Unwrapping.Skip.class) Optional<@Pattern(regexp = MoleUpdateRequest.ITEM_CODE, message = MoleUpdateRequest.ITEM_CODE_MESSAGE) String> wallpaper) {

	static final String REQUIRED = "필수 값입니다. 고르지 않았으면 null을 보내세요.";

}
