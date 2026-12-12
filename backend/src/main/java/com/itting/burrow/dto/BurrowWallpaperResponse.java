package com.itting.burrow.dto;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * {@code PATCH /api/v1/me/burrow}의 {@code data}. 저장한 벽지를 그대로 준다.
 */
public record BurrowWallpaperResponse(
		@Schema(description = "저장한 벽지 코드. 고른 값을 비웠으면 null", example = "WALLPAPER_02_STARS", nullable = true) String wallpaper) {
}
