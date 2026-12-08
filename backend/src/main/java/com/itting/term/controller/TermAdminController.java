package com.itting.term.controller;

import com.itting.global.response.ApiResult;
import com.itting.term.dto.TermOpenRequest;
import com.itting.term.dto.TermListResponse.TermResponse;
import com.itting.term.service.TermAdminService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 관리자의 새 학기 열기. {@code /api/v1/admin/**}는 관리자 역할만 부를 수 있다({@code SecurityConfig}).
 */
@Tag(name = "11 관리자", description = "새 학기. 관리자만 부를 수 있다")
@RestController
@RequestMapping("/api/v1/admin/terms")
public class TermAdminController {

	private final TermAdminService termAdminService;

	public TermAdminController(TermAdminService termAdminService) {
		this.termAdminService = termAdminService;
	}

	@Operation(summary = "새 학기 열기", description = "지금 학기의 다음 학기를 연다. 다음 학기가 아니거나 이미 열렸으면 409다.")
	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResult<TermResponse> openTerm(@Parameter(hidden = true) @AuthenticationPrincipal Long userId,
			@Valid @RequestBody TermOpenRequest request) {
		return ApiResult.ok(termAdminService.openNext(userId, request.year(), request.half()));
	}

}
