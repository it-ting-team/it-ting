package com.itting.dashboard.controller;

import com.itting.dashboard.dto.AdminDashboardResponse;
import com.itting.dashboard.service.DashboardAdminService;
import com.itting.global.response.ApiResult;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 관리자 현황. {@code /api/v1/admin/**}는 관리자 역할만 부를 수 있다({@code SecurityConfig}).
 */
@Tag(name = "11 관리자", description = "현황. 관리자만 부를 수 있다")
@RestController
@RequestMapping("/api/v1/admin/dashboard")
public class DashboardAdminController {

	private final DashboardAdminService dashboardAdminService;

	public DashboardAdminController(DashboardAdminService dashboardAdminService) {
		this.dashboardAdminService = dashboardAdminService;
	}

	@Operation(summary = "현황", description = "가입자, 방문자, 처리 안 된 신고 대상 수, 캠퍼스 · 기수별 가입자를 준다.")
	@GetMapping
	public ApiResult<AdminDashboardResponse> getDashboard() {
		return ApiResult.ok(dashboardAdminService.getDashboard());
	}

}
