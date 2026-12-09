package com.itting.auth.controller;

import com.itting.activity.domain.ActivityEventName;
import com.itting.activity.service.ActivityRecorder;
import com.itting.auth.domain.AuthErrorCode;
import com.itting.auth.service.LoginAttemptLimiter;
import com.itting.global.error.BusinessException;
import com.itting.global.ratelimit.ClientIp;
import com.itting.auth.dto.LoginRequest;
import com.itting.auth.dto.LoginResponse;
import com.itting.auth.service.LoginService;
import com.itting.auth.service.LoginService.LoginResult;
import com.itting.auth.service.SessionService;
import com.itting.global.response.ApiResult;
import com.itting.global.security.AllowBeforeNewTerm;
import com.itting.global.security.AllowDuringOnboarding;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "02 로그인 · 회원가입", description = "로그인, 로그아웃, 내 계정")
@AllowDuringOnboarding
@AllowBeforeNewTerm
@RestController
@RequestMapping("/api/v1/sessions")
public class SessionController {

	private final LoginService loginService;

	private final SessionService sessionService;

	private final LoginAttemptLimiter loginAttemptLimiter;

	private final ActivityRecorder activityRecorder;

	public SessionController(LoginService loginService, SessionService sessionService,
			LoginAttemptLimiter loginAttemptLimiter, ActivityRecorder activityRecorder) {
		this.activityRecorder = activityRecorder;
		this.loginAttemptLimiter = loginAttemptLimiter;
		this.loginService = loginService;
		this.sessionService = sessionService;
	}

	@Operation(summary = "로그인", description = "이메일과 비밀번호로 로그인한다. 성공하면 세션 쿠키 ITTING_SESSION을 준다. "
			+ "10분 안에 같은 이메일로 10번, 같은 IP에서 50번 틀리면 429다.")
	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResult<LoginResponse> login(@Valid @RequestBody LoginRequest body, HttpServletRequest request,
			HttpServletResponse response) {
		String ip = ClientIp.of(request);
		loginAttemptLimiter.check(ip, body.email());
		LoginResult result;
		try {
			result = loginService.login(body.email(), body.password());
		}
		catch (BusinessException e) {
			// 비밀번호가 맞은 뒤의 실패(정지된 계정)는 세지 않는다. Google로 가입한 주소 안내도 실패로 센다.
			if (e.getErrorCode() == AuthErrorCode.LOGIN_FAILED || e.getErrorCode() == AuthErrorCode.LOGIN_GOOGLE_ACCOUNT) {
				loginAttemptLimiter.failed(ip, body.email());
				activityRecorder.record(ActivityEventName.LOGIN_FAILURE, "EMAIL");
			}
			throw e;
		}
		loginAttemptLimiter.succeeded(body.email());
		sessionService.start(request, response, result.userId(), result.role());
		activityRecorder.record(ActivityEventName.LOGIN_SUCCESS, result.userId(), "EMAIL");
		return ApiResult.ok(new LoginResponse(result.userId(), result.nextStep()));
	}

	@Operation(summary = "로그아웃", description = "지금 쓰는 기기의 세션만 지운다. 로그인이 필요하다.")
	@DeleteMapping("/current")
	public ApiResult<Void> logout(HttpServletRequest request) {
		sessionService.end(request);
		return ApiResult.ok();
	}

}
