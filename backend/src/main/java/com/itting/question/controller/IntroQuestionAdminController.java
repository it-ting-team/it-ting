package com.itting.question.controller;

import com.itting.global.response.ApiResult;
import com.itting.question.dto.IntroQuestionListResponse.IntroQuestionResponse;
import com.itting.question.dto.IntroQuestionSaveRequest;
import com.itting.question.service.IntroQuestionAdminService;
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
 * 관리자의 자기소개 질문 추가 · 수정. 목록은 사용자와 같은 {@code GET /api/v1/intro-questions}를 쓴다.
 */
@Tag(name = "11 관리자", description = "자기소개 질문. 관리자만 부를 수 있다")
@RestController
@RequestMapping("/api/v1/admin/intro-questions")
public class IntroQuestionAdminController {

	private final IntroQuestionAdminService introQuestionAdminService;

	public IntroQuestionAdminController(IntroQuestionAdminService introQuestionAdminService) {
		this.introQuestionAdminService = introQuestionAdminService;
	}

	@Operation(summary = "자기소개 질문 더하기",
			description = "문구, 종류, 관심사 질문이면 대분류로 질문을 더한다. 종류와 대분류의 짝이 맞지 않으면 400 INVALID_INPUT, "
					+ "없는 대분류면 404 INTEREST_CATEGORY_NOT_FOUND.")
	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResult<IntroQuestionResponse> create(@Parameter(hidden = true) @AuthenticationPrincipal Long adminId,
			@Valid @RequestBody IntroQuestionSaveRequest request) {
		return ApiResult.ok(introQuestionAdminService.create(adminId, request));
	}

	@Operation(summary = "자기소개 질문 고치기",
			description = "문구, 종류, 대분류를 보낸 값으로 바꾼다. 이미 답한 사람의 답은 그대로다. 없는 질문이면 404 INTRO_QUESTION_NOT_FOUND.")
	@PutMapping("/{introQuestionId}")
	public ApiResult<IntroQuestionResponse> update(@Parameter(hidden = true) @AuthenticationPrincipal Long adminId,
			@Parameter(description = "질문의 id") @PathVariable Long introQuestionId,
			@Valid @RequestBody IntroQuestionSaveRequest request) {
		return ApiResult.ok(introQuestionAdminService.update(adminId, introQuestionId, request));
	}

}
