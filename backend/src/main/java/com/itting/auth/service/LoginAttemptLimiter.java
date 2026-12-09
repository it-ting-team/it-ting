package com.itting.auth.service;

import com.itting.global.ratelimit.RateLimitProperties;
import com.itting.global.ratelimit.RateLimiter;
import com.itting.user.repository.UserRepository;
import java.util.Locale;
import org.springframework.stereotype.Component;

/**
 * 로그인에서 틀린 횟수를 IP와 이메일(계정이 있으면 그 계정)로 센다({@code docs/api/02-auth.md}의 요청 제한). 성공한 로그인은 세지 않아
 * 같은 IP를 쓰는 여러 사람(캠퍼스)이 서로를 막지 않는다. 기준만큼 틀리면 기간이 지날 때까지 맞는 비밀번호도 받지 않는다.
 */
@Component
public class LoginAttemptLimiter {

	private static final String BY_IP = "login-fail-ip";

	private static final String BY_EMAIL = "login-fail-email";

	private final RateLimiter rateLimiter;

	private final RateLimitProperties properties;

	private final UserRepository userRepository;

	public LoginAttemptLimiter(RateLimiter rateLimiter, RateLimitProperties properties,
			UserRepository userRepository) {
		this.rateLimiter = rateLimiter;
		this.properties = properties;
		this.userRepository = userRepository;
	}

	/** 이미 기준만큼 틀렸으면 {@code 429 TOO_MANY_REQUESTS}. 비밀번호를 보기 전에 부른다. */
	public void check(String ip, String email) {
		rateLimiter.check(BY_IP, ip, properties.loginFailureByIp());
		rateLimiter.check(BY_EMAIL, key(email), properties.loginFailureByEmail());
	}

	public void failed(String ip, String email) {
		rateLimiter.record(BY_IP, ip, properties.loginFailureByIp());
		rateLimiter.record(BY_EMAIL, key(email), properties.loginFailureByEmail());
	}

	/** 그 이메일의 틀린 횟수를 지운다. IP의 횟수는 그대로 둔다(한 계정을 가진 사람이 지우지 못하게). */
	public void succeeded(String email) {
		rateLimiter.reset(BY_EMAIL, key(email));
	}

	/**
	 * 이메일 기준으로 셀 때의 대상. 그 이메일의 계정이 있으면 계정 id로 센다. DB는 대소문자와 악센트를 가리지 않고 계정을 찾으므로
	 * ({@code mole@…}와 {@code molé@…}는 같은 계정), 적은 글자로 세면 같은 계정의 횟수가 갈린다. 계정이 없으면 소문자로 바꾼
	 * 글자로 센다.
	 */
	private String key(String email) {
		return userRepository.findByEmail(email)
				.map(user -> "user:" + user.getId())
				.orElseGet(() -> "email:" + email.toLowerCase(Locale.ROOT));
	}

}
