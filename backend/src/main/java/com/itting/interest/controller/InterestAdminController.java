package com.itting.interest.controller;

import com.itting.global.response.ApiResult;
import com.itting.interest.dto.AdminInterestResponse;
import com.itting.interest.dto.InterestCreateRequest;
import com.itting.interest.dto.InterestRenameRequest;
import com.itting.interest.service.InterestAdminService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 관리자의 관심사 이름 고치기 · 새 관심사. 목록은 사용자와 같은 {@code GET /api/v1/interest-categories}를 쓴다.
 */
@Tag(name = "11 관리자", description = "관심사. 관리자만 부를 수 있다")
@RestController
@RequestMapping("/api/v1/admin/interests")
public class InterestAdminController {

	private final InterestAdminService interestAdminService;

	public InterestAdminController(InterestAdminService interestAdminService) {
		this.interestAdminService = interestAdminService;
	}

	@Operation(summary = "새 관심사 더하기",
			description = "대분류, 코드(앱에 들어 있는 가구의 코드), 이름으로 세부 관심사를 더한다. 그 대분류의 맨 뒤에 붙는다. "
					+ "이미 있는 코드면 409 INTEREST_CODE_DUPLICATED, 이미 있는 이름이면 409 INTEREST_NAME_DUPLICATED.")
	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResult<AdminInterestResponse> create(@Parameter(hidden = true) @AuthenticationPrincipal Long adminId,
			@Valid @RequestBody InterestCreateRequest request) {
		return ApiResult.ok(interestAdminService.create(adminId, request));
	}

	@Operation(summary = "관심사 이름 고치기",
			description = "세부 관심사의 이름을 고친다. 코드와 순서는 그대로라 그 관심사를 고른 사람의 관심사 · 가구는 변하지 않는다. "
					+ "다른 관심사가 쓰는 이름이면 409 INTEREST_NAME_DUPLICATED.")
	@PutMapping("/{interestId}")
	public ApiResult<AdminInterestResponse> rename(@Parameter(hidden = true) @AuthenticationPrincipal Long adminId,
			@Parameter(description = "세부 관심사의 id") @PathVariable Long interestId,
			@Valid @RequestBody InterestRenameRequest request) {
		return ApiResult.ok(interestAdminService.rename(adminId, interestId, request));
	}

}
