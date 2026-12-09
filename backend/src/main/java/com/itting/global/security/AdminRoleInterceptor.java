package com.itting.global.security;

import com.itting.global.error.BusinessException;
import com.itting.global.error.CommonErrorCode;
import com.itting.user.domain.User;
import com.itting.user.repository.UserRepository;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * 관리자 API({@code /api/v1/admin/**})를 부른 계정이 지금도 관리자인지 DB에서 다시 본다.
 *
 * <p>역할은 로그인할 때 세션에 담기고 {@link SecurityConfig}는 그 값으로 관리자 API를 연다. 운영자에서 빼면 그 사람의 세션을
 * 지우지만, 빼는 것과 같은 순간에 로그인해 생긴 세션이나 DB에서 직접 역할을 뺀 계정의 세션에는 옛 역할이 남는다. 그런 세션으로는
 * {@code 403 FORBIDDEN}이다({@code docs/api/11-admin.md}의 "관리자만 부를 수 있다").
 *
 * <p>로그인하지 않았거나 세션의 역할이 관리자가 아닌 요청은 {@link SecurityConfig}가 먼저 막으므로 여기까지 오지 않는다.
 */
@Component
public class AdminRoleInterceptor implements HandlerInterceptor {

	private final UserRepository userRepository;

	public AdminRoleInterceptor(UserRepository userRepository) {
		this.userRepository = userRepository;
	}

	@Override
	public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		if (authentication == null || !(authentication.getPrincipal() instanceof Long userId)) {
			return true;
		}
		boolean admin = userRepository.findById(userId).filter(User::isActive).filter(User::isAdmin).isPresent();
		if (!admin) {
			throw new BusinessException(CommonErrorCode.FORBIDDEN);
		}
		return true;
	}

}
