package com.itting.global.security;

import com.itting.user.service.UserVisitService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * 로그인한 계정의 API 요청에서 접속한 날을 남긴다({@link UserVisitService}).
 *
 * 정지 · 온보딩 · 새 학기 검사 뒤에 돈다. 그 검사에 막힌 요청은 접속으로 세지 않는다.
 */
@Component
public class VisitInterceptor implements HandlerInterceptor {

	private final UserVisitService userVisitService;

	public VisitInterceptor(UserVisitService userVisitService) {
		this.userVisitService = userVisitService;
	}

	@Override
	public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
		if (!(handler instanceof HandlerMethod)) {
			return true;
		}
		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		if (authentication != null && authentication.getPrincipal() instanceof Long userId) {
			userVisitService.record(userId);
		}
		return true;
	}

}
