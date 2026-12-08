package com.itting.global.security;

import java.io.IOException;
import java.net.InetAddress;
import java.net.UnknownHostException;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * 헬스체크가 아닌 Actuator 주소({@code /actuator/prometheus} 등)는 서버 안에서 부른 요청만 받는다.
 *
 * <p>지표에는 API 주소와 요청 수 같은 내부 정보가 들어 있어 밖으로 열리면 안 된다. 프록시(Caddy)는
 * {@code /actuator/health}만 넘기지만, 설정이 바뀌어도 새지 않게 여기서 한 번 더 막는다.
 *
 * <p>요청이 들어온 서버 쪽 주소({@link HttpServletRequest#getLocalAddr()})가 루프백(127.0.0.1, ::1)일 때만
 * 통과시킨다. 프록시나 다른 컨테이너에서 온 요청은 컨테이너의 네트워크 주소로 들어오므로 막힌다. 보낸 쪽
 * 주소({@code getRemoteAddr})는 {@code X-Forwarded-For}로 바뀔 수 있어 쓰지 않는다. 막을 때는 주소가 있는지
 * 드러내지 않게 {@code 404}로 답한다.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class ActuatorAccessFilter extends OncePerRequestFilter {

	private static final String ACTUATOR = "/actuator";

	private static final String HEALTH = "/actuator/health";

	@Override
	protected boolean shouldNotFilter(HttpServletRequest request) {
		String path = request.getRequestURI().substring(request.getContextPath().length());
		if (!path.equals(ACTUATOR) && !path.startsWith(ACTUATOR + "/")) {
			return true;
		}
		return path.equals(HEALTH) || path.startsWith(HEALTH + "/");
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		if (isLoopback(request.getLocalAddr())) {
			chain.doFilter(request, response);
			return;
		}
		response.setStatus(HttpServletResponse.SC_NOT_FOUND);
	}

	private static boolean isLoopback(String address) {
		if (address == null) {
			return false;
		}
		try {
			return InetAddress.getByName(address).isLoopbackAddress();
		}
		catch (UnknownHostException e) {
			return false;
		}
	}

}
