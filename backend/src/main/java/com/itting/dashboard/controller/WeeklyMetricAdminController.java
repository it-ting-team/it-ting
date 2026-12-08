package com.itting.dashboard.controller;

import com.itting.dashboard.dto.WeeklyMetricsResponse;
import com.itting.dashboard.service.WeeklyMetricService;
import com.itting.global.response.ApiResult;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 관리자 지표. {@code /api/v1/admin/**}는 관리자 역할만 부를 수 있다({@code SecurityConfig}).
 */
@Tag(name = "11 관리자", description = "지표. 관리자만 부를 수 있다")
@RestController
@RequestMapping("/api/v1/admin/weekly-metrics")
public class WeeklyMetricAdminController {

	private final WeeklyMetricService weeklyMetricService;

	public WeeklyMetricAdminController(WeeklyMetricService weeklyMetricService) {
		this.weeklyMetricService = weeklyMetricService;
	}

	@Operation(summary = "주간 지표", description = "집계해 둔 주간 지표를 이번 주부터 거슬러 준다. 집계는 매일 05:10에 돈다.")
	@GetMapping
	public ApiResult<WeeklyMetricsResponse> get(
			@Parameter(description = "이번 주부터 몇 주를 볼지. 1 ~ 26, 기본 8") @RequestParam(defaultValue = "8")
			@Min(1) @Max(26) int weeks) {
		return ApiResult.ok(weeklyMetricService.get(weeks));
	}

	@Operation(summary = "주간 지표 다시 집계", description = "최근 6주를 지금 다시 센다. 저장된 숫자를 바꾼다.")
	@PostMapping("/refresh")
	public ApiResult<Void> refresh() {
		weeklyMetricService.refresh();
		return ApiResult.ok();
	}

}
