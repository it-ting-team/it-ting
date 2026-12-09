package com.itting.user.dto;

import java.time.Instant;

import com.itting.user.dto.AdminUserResponse.AdminName;
import io.swagger.v3.oas.annotations.media.Schema;

/**
 * 운영자 한 명. {@code GET /api/v1/admin/operators}의 {@code data.operators[]}, {@code POST /api/v1/admin/operators}의
 * {@code data}.
 */
public record OperatorResponse(
		@Schema(description = "사용자 표시") UserDisplayResponse user,
		@Schema(description = "그 계정의 이메일. 가입 이메일, 없으면 Google 이메일", example = "mole@example.com") String email,
		@Schema(description = "나인지. 자기 자신은 뺄 수 없다", example = "false") boolean isMe,
		@Schema(description = "지정한 운영자. DB에서 직접 지정한 운영자는 null") AdminName grantedBy,
		@Schema(description = "지정한 시각. DB에서 직접 지정한 운영자는 null", example = "2026-12-09T01:00:00Z") Instant grantedAt) {
}
