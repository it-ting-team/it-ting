package com.itting.user.controller;

import com.itting.global.response.ApiResult;
import com.itting.user.dto.AdminUserResponse;
import com.itting.user.dto.ProfileImageRemovalRequest;
import com.itting.user.dto.SuspensionCreateRequest;
import com.itting.user.dto.SuspensionLiftRequest;
import com.itting.user.service.UserAdminService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 관리자의 사용자 조치. {@code /api/v1/admin/**}는 관리자 역할만 부를 수 있다({@code SecurityConfig}).
 */
@Tag(name = "11 관리자", description = "사용자 조치. 관리자만 부를 수 있다")
@RestController
@RequestMapping("/api/v1/admin/users")
public class UserAdminController {

	private final UserAdminService userAdminService;

	public UserAdminController(UserAdminService userAdminService) {
		this.userAdminService = userAdminService;
	}

	@Operation(summary = "사용자 조치 정보",
			description = "사용자 표시, 지금 정지 중인지, 정지 이력을 준다. 계정 정보(이메일, Mattermost ID)는 담지 않는다. "
					+ "그 사람이 받은 신고는 신고 대상 목록의 ownerId로 읽는다.")
	@GetMapping("/{userId}")
	public ApiResult<AdminUserResponse> getUser(@PathVariable Long userId) {
		return ApiResult.ok(userAdminService.getUser(userId));
	}

	@Operation(summary = "계정 정지",
			description = "지금부터 7일 동안 정지한다. 그 사람의 세션을 모든 기기에서 지우고, 정지된 동안에는 로그인할 수 없다. "
					+ "자기 자신과 다른 관리자는 정지할 수 없다.")
	@PostMapping("/{userId}/suspensions")
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResult<AdminUserResponse> suspend(@Parameter(hidden = true) @AuthenticationPrincipal Long adminId,
			@PathVariable Long userId, @Valid @RequestBody SuspensionCreateRequest request) {
		return ApiResult.ok(userAdminService.suspend(adminId, userId, request.reason(), request.note()));
	}

	@Operation(summary = "프로필 사진 지우기",
			description = "그 사람의 프로필 사진을 없애고 사유를 남긴다. 그 사람은 두더지로만 보인다. 정지와는 따로다.")
	@PostMapping("/{userId}/profile-image-removals")
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResult<AdminUserResponse> removeProfileImage(
			@Parameter(hidden = true) @AuthenticationPrincipal Long adminId, @PathVariable Long userId,
			@Valid @RequestBody ProfileImageRemovalRequest request) {
		return ApiResult.ok(userAdminService.removeProfileImage(adminId, userId, request.reason()));
	}

	@Operation(summary = "정지 해제", description = "끝나기 전의 정지를 사유를 남기고 해제한다. 해제하면 바로 로그인할 수 있다.")
	@PutMapping("/{userId}/suspensions/{suspensionId}/lift")
	public ApiResult<AdminUserResponse> lift(@Parameter(hidden = true) @AuthenticationPrincipal Long adminId,
			@PathVariable Long userId, @PathVariable Long suspensionId,
			@Valid @RequestBody SuspensionLiftRequest request) {
		return ApiResult.ok(userAdminService.lift(adminId, userId, suspensionId, request.reason()));
	}

}
