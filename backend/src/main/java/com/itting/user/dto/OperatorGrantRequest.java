package com.itting.user.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

/**
 * {@code POST /api/v1/admin/operators}의 본문.
 */
public record OperatorGrantRequest(
		@Schema(description = "운영자로 지정할 계정의 id. 계정 찾기가 준 userId", example = "31")
		@NotNull(message = "필수 값입니다.") Long userId) {
}
