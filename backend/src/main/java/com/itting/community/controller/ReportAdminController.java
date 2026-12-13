package com.itting.community.controller;

import com.itting.community.domain.ReportTargetStatus;
import com.itting.community.domain.ReportTargetType;
import com.itting.community.dto.AdminReportActionRequest;
import com.itting.community.dto.AdminReportTargetDetailResponse;
import com.itting.community.dto.AdminReportTargetListResponse;
import com.itting.community.service.ReportAdminService;
import com.itting.global.response.ApiResult;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 관리자의 신고 처리. {@code /api/v1/admin/**}는 관리자 역할만 부를 수 있다({@code SecurityConfig}).
 */
@Tag(name = "11 관리자", description = "신고 처리. 관리자만 부를 수 있다")
@RestController
@RequestMapping("/api/v1/admin/report-targets")
public class ReportAdminController {

	private final ReportAdminService reportAdminService;

	public ReportAdminController(ReportAdminService reportAdminService) {
		this.reportAdminService = reportAdminService;
	}

	@Operation(summary = "신고 대상 목록",
			description = "신고를 대상(글 · 댓글 · 방명록 글 · 사용자)별로 묶어 준다. OPEN은 닫지 않은 신고가 있는 대상, "
					+ "CLOSED는 신고를 모두 닫은 대상이다. 계정 정보는 담지 않는다. 신고한 사람은 상세에서 준다.")
	@GetMapping
	public ApiResult<AdminReportTargetListResponse> getTargets(
			@RequestParam(defaultValue = "OPEN") ReportTargetStatus status,
			@Parameter(description = "이 사람이 쓴 대상과 이 사람을 신고한 것만 준다(사용자 조치 화면)")
			@RequestParam(required = false) Long ownerId,
			@RequestParam(defaultValue = "1") @Min(value = 1, message = "1 이상이어야 합니다.") int page,
			@RequestParam(defaultValue = "20") @Min(value = 1, message = "1 이상이어야 합니다.")
			@Max(value = 50, message = "50 이하여야 합니다.") int size) {
		return ApiResult.ok(reportAdminService.getTargets(status, ownerId, page, size));
	}

	@Operation(summary = "신고 대상 상세",
			description = "대상의 고치기 전 버전, 받은 신고 하나하나와 신고한 사람, 처리 기록을 준다. "
					+ "신고한 사람은 닉네임과 소속까지이고 계정 정보는 담지 않는다. "
					+ "부른 관리자가 그 대상의 신고당한 사람이거나, 신고당한 사람을 알 수 없는 대상(지워진 방명록 글)이면 "
					+ "신고한 사람은 null이다.")
	@GetMapping("/{targetType}/{targetId}")
	public ApiResult<AdminReportTargetDetailResponse> getTarget(
			@Parameter(hidden = true) @AuthenticationPrincipal Long userId, @PathVariable ReportTargetType targetType,
			@PathVariable Long targetId) {
		return ApiResult.ok(reportAdminService.getTarget(userId, targetType, targetId));
	}

	@Operation(summary = "신고 처리",
			description = "대상을 복구 · 삭제하거나 문제없음으로 두고, 그 대상의 닫지 않은 신고를 모두 닫는다. "
					+ "가려진 대상에는 RESTORE · DELETE, 가려지지 않은 대상에는 DISMISS · DELETE, 사용자와 이미 지워진 대상에는 "
					+ "DISMISS만 할 수 있다.")
	@PostMapping("/{targetType}/{targetId}/actions")
	public ApiResult<Void> handle(@Parameter(hidden = true) @AuthenticationPrincipal Long userId,
			@PathVariable ReportTargetType targetType, @PathVariable Long targetId,
			@Valid @RequestBody AdminReportActionRequest request) {
		reportAdminService.handle(userId, targetType, targetId, request.action(), request.reason());
		return ApiResult.ok();
	}

}
