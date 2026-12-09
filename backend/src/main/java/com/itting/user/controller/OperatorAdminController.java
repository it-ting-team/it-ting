package com.itting.user.controller;

import com.itting.global.response.ApiResult;
import com.itting.user.dto.OperatorCandidateRequest;
import com.itting.user.dto.OperatorCandidateResponse;
import com.itting.user.dto.OperatorGrantRequest;
import com.itting.user.dto.OperatorListResponse;
import com.itting.user.dto.OperatorResponse;
import com.itting.user.service.OperatorAdminService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 관리자의 운영자 관리. {@code /api/v1/admin/**}는 관리자 역할만 부를 수 있다({@code SecurityConfig}).
 */
@Tag(name = "11 관리자", description = "운영자. 관리자만 부를 수 있다")
@RestController
@RequestMapping("/api/v1/admin/operators")
public class OperatorAdminController {

	private final OperatorAdminService operatorAdminService;

	public OperatorAdminController(OperatorAdminService operatorAdminService) {
		this.operatorAdminService = operatorAdminService;
	}

	@Operation(summary = "운영자 목록", description = "관리자 역할이 있는 활동 중인 계정. 화면에서 지정한 운영자는 지정한 사람과 시각이 있다.")
	@GetMapping
	public ApiResult<OperatorListResponse> list(@Parameter(hidden = true) @AuthenticationPrincipal Long adminId) {
		return ApiResult.ok(operatorAdminService.list(adminId));
	}

	@Operation(summary = "운영자로 지정할 계정 찾기",
			description = "가입 이메일이나 Google 이메일이 정확히 같은 계정 하나를 준다. 일부만 적어서는 찾지 못한다. "
					+ "이메일이 주소나 로그에 남지 않게 본문으로 받는다.")
	@PostMapping("/candidate")
	public ApiResult<OperatorCandidateResponse> findCandidate(@Valid @RequestBody OperatorCandidateRequest request) {
		return ApiResult.ok(operatorAdminService.findCandidate(request.email()));
	}

	@Operation(summary = "운영자 지정",
			description = "그 계정에 관리자 역할을 준다. 그 사람이 다시 로그인하면 적용된다. "
					+ "온보딩을 마치지 않았거나 정지 중인 계정은 지정할 수 없다.")
	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResult<OperatorResponse> grant(@Parameter(hidden = true) @AuthenticationPrincipal Long adminId,
			@Valid @RequestBody OperatorGrantRequest request) {
		return ApiResult.ok(operatorAdminService.grant(adminId, request.userId()));
	}

	@Operation(summary = "운영자에서 빼기",
			description = "그 계정의 관리자 역할을 빼고, 그 사람의 세션을 모든 기기에서 지운다. 자기 자신은 뺄 수 없다.")
	@DeleteMapping("/{userId}")
	public ApiResult<Void> revoke(@Parameter(hidden = true) @AuthenticationPrincipal Long adminId,
			@PathVariable Long userId) {
		operatorAdminService.revoke(adminId, userId);
		return ApiResult.ok();
	}

}
