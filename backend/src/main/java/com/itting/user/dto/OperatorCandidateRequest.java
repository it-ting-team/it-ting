package com.itting.user.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * {@code POST /api/v1/admin/operators/candidate}의 본문. 이메일의 앞뒤 공백은 뺀다.
 */
public record OperatorCandidateRequest(
		@Schema(description = "찾을 계정의 가입 이메일 또는 Google 이메일. 전체를 정확히 적는다", example = "mole@example.com")
		@NotBlank(message = "필수 값입니다.")
		@Email(message = "이메일 모양이 아닙니다.")
		@Size(max = 254, message = "254자 이하로 써야 합니다.") String email) {

	public OperatorCandidateRequest {
		email = email == null ? null : email.strip();
	}

}
