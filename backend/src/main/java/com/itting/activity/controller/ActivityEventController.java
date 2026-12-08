package com.itting.activity.controller;

import com.itting.activity.dto.ActivityEventsRequest;
import com.itting.activity.service.ActivityEventService;
import com.itting.global.ratelimit.ClientIp;
import com.itting.global.ratelimit.RateLimitProperties;
import com.itting.global.ratelimit.RateLimiter;
import com.itting.global.response.ApiResult;
import com.itting.global.security.AllowBeforeNewTerm;
import com.itting.global.security.AllowDuringOnboarding;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "12 행동 기록", description = "화면 진입, 버튼 · 카드의 노출과 클릭을 받는다")
@AllowDuringOnboarding
@AllowBeforeNewTerm
@RestController
@RequestMapping("/api/v1/activity-events")
public class ActivityEventController {

	private final ActivityEventService activityEventService;

	private final RateLimiter rateLimiter;

	private final RateLimitProperties rateLimitProperties;

	public ActivityEventController(ActivityEventService activityEventService, RateLimiter rateLimiter,
			RateLimitProperties rateLimitProperties) {
		this.activityEventService = activityEventService;
		this.rateLimiter = rateLimiter;
		this.rateLimitProperties = rateLimitProperties;
	}

	@Operation(summary = "행동 기록 보내기",
			description = "화면 진입(SCREEN_VIEW), 노출(IMPRESSION), 클릭(CLICK)을 한 번에 20개까지 받는다. "
					+ "로그인하지 않아도 부를 수 있고, 로그인했으면 계정과 함께 남긴다. 같은 IP에서 10분에 6000번을 넘으면 429다.")
	@PostMapping
	public ApiResult<Void> receive(@Valid @RequestBody ActivityEventsRequest body,
			@Parameter(hidden = true) @AuthenticationPrincipal Long userId, HttpServletRequest request) {
		rateLimiter.consume("activity-events", ClientIp.of(request), rateLimitProperties.activityEvents());
		activityEventService.receive(userId, body);
		return ApiResult.ok();
	}

}
