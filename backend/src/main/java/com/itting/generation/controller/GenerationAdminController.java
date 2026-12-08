package com.itting.generation.controller;

import com.itting.generation.dto.AdminGenerationListResponse;
import com.itting.generation.dto.AdminGenerationResponse;
import com.itting.generation.dto.GenerationCreateRequest;
import com.itting.generation.dto.MattermostWebhookCreateRequest;
import com.itting.generation.dto.MattermostWebhookResponse;
import com.itting.generation.service.GenerationAdminService;
import com.itting.global.response.ApiResult;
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
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 관리자의 기수 · SSAFY 인증 웹후크 관리. {@code /api/v1/admin/**}는 관리자 역할만 부를 수 있다({@code SecurityConfig}).
 */
@Tag(name = "11 관리자", description = "기수와 SSAFY 인증 웹후크. 관리자만 부를 수 있다")
@RestController
@RequestMapping("/api/v1/admin/generations")
public class GenerationAdminController {

	private final GenerationAdminService generationAdminService;

	public GenerationAdminController(GenerationAdminService generationAdminService) {
		this.generationAdminService = generationAdminService;
	}

	@Operation(summary = "기수와 웹후크 목록", description = "기수를 큰 것부터 준다. 웹후크 주소는 끝 4글자만 준다.")
	@GetMapping
	public ApiResult<AdminGenerationListResponse> getGenerations() {
		return ApiResult.ok(generationAdminService.getGenerations());
	}

	@Operation(summary = "기수 추가", description = "새 기수를 SSAFY 인증이 꺼진 상태로 더한다.")
	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResult<AdminGenerationResponse> createGeneration(
			@Parameter(hidden = true) @AuthenticationPrincipal Long userId,
			@Valid @RequestBody GenerationCreateRequest request) {
		return ApiResult.ok(generationAdminService.createGeneration(userId, request.generation()));
	}

	@Operation(summary = "SSAFY 인증 켜기", description = "가입 화면에서 이 기수를 고를 수 있게 한다. 웹후크가 없으면 409다.")
	@PutMapping("/{generation}/verification")
	public ApiResult<Void> enableVerification(@Parameter(hidden = true) @AuthenticationPrincipal Long userId,
			@PathVariable int generation) {
		generationAdminService.enableVerification(userId, generation);
		return ApiResult.ok();
	}

	@Operation(summary = "SSAFY 인증 끄기", description = "가입 화면에서 이 기수를 뺀다. 이미 가입한 사람에게는 영향이 없다.")
	@DeleteMapping("/{generation}/verification")
	public ApiResult<Void> disableVerification(@Parameter(hidden = true) @AuthenticationPrincipal Long userId,
			@PathVariable int generation) {
		generationAdminService.disableVerification(userId, generation);
		return ApiResult.ok();
	}

	@Operation(summary = "웹후크 등록", description = "그 기수 Mattermost의 Incoming Webhook 주소를 등록한다.")
	@PostMapping("/{generation}/webhooks")
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResult<MattermostWebhookResponse> addWebhook(
			@Parameter(hidden = true) @AuthenticationPrincipal Long userId, @PathVariable int generation,
			@Valid @RequestBody MattermostWebhookCreateRequest request) {
		return ApiResult.ok(generationAdminService.addWebhook(userId, generation, request.url(), request.memo()));
	}

	@Operation(summary = "웹후크 삭제", description = "SSAFY 인증이 켜진 기수의 마지막 웹후크는 지울 수 없다(409).")
	@DeleteMapping("/{generation}/webhooks/{webhookId}")
	public ApiResult<Void> deleteWebhook(@Parameter(hidden = true) @AuthenticationPrincipal Long userId,
			@PathVariable int generation, @PathVariable Long webhookId) {
		generationAdminService.deleteWebhook(userId, generation, webhookId);
		return ApiResult.ok();
	}

	@Operation(summary = "웹후크 시험 발송", description = "그 웹후크로 관리자 자신의 Mattermost에 시험 메시지를 보낸다. 보내지 못하면 503이다.")
	@PostMapping("/{generation}/webhooks/{webhookId}/test-messages")
	public ApiResult<Void> sendTestMessage(@Parameter(hidden = true) @AuthenticationPrincipal Long userId,
			@PathVariable int generation, @PathVariable Long webhookId) {
		generationAdminService.sendTestMessage(userId, generation, webhookId);
		return ApiResult.ok();
	}

}
