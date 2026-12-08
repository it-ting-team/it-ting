package com.itting.global.security;

import java.time.Clock;
import java.time.Instant;

import com.itting.auth.service.SessionService;
import com.itting.global.error.BusinessException;
import com.itting.global.error.CommonErrorCode;
import com.itting.user.repository.UserSuspensionRepository;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * 로그인한 요청마다 그 계정이 지금 정지 중인지 본다. 정지 중이면 그 세션을 지우고 {@code 401 UNAUTHENTICATED}로 답한다.
 *
 * <p>정지할 때 그 계정의 세션을 모두 지우지만({@code UserAdminService}), 정지와 같은 순간에 진행된 로그인은 정지 확인을
 * 지난 뒤에 세션을 저장해 그 삭제를 피할 수 있다. 그렇게 남은 세션도 다음 요청에서 여기에 걸린다. 다시 로그인하면
 * {@code 403 ACCOUNT_SUSPENDED}로 사유와 끝나는 시각을 본다.
 */
@Component
public class SuspensionInterceptor implements HandlerInterceptor {

	private final UserSuspensionRepository userSuspensionRepository;

	private final SessionService sessionService;

	private final Clock clock;

	public SuspensionInterceptor(UserSuspensionRepository userSuspensionRepository, SessionService sessionService,
			Clock clock) {
		this.userSuspensionRepository = userSuspensionRepository;
		this.sessionService = sessionService;
		this.clock = clock;
	}

	@Override
	public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
		if (!(handler instanceof HandlerMethod)) {
			return true;
		}
		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		if (authentication == null || !(authentication.getPrincipal() instanceof Long userId)) {
			return true;
		}
		if (userSuspensionRepository.findActive(userId, Instant.now(clock)).isEmpty()) {
			return true;
		}
		sessionService.end(request);
		throw new BusinessException(CommonErrorCode.UNAUTHENTICATED);
	}

}
