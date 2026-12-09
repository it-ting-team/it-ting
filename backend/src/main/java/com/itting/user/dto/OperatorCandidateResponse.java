package com.itting.user.dto;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * {@code POST /api/v1/admin/operators/candidate}의 {@code data}. 이메일이 정확히 같은 계정 하나다.
 */
public record OperatorCandidateResponse(
		@Schema(description = "계정의 id", example = "31") Long userId,
		@Schema(description = "사용자 표시. 프로필이 없는 계정은 null") UserDisplayResponse user,
		@Schema(description = "그 계정의 이메일. 가입 이메일, 없으면 Google 이메일", example = "mole@example.com") String email,
		@Schema(description = "이미 운영자인지", example = "false") boolean isOperator,
		@Schema(description = "운영자로 지정할 수 있는지. 이미 운영자이거나, 온보딩을 마치지 않았거나, 정지 중이면 false",
				example = "true") boolean canGrant) {
}
