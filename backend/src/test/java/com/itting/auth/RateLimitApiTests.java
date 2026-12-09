package com.itting.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.itting.support.TestUsers;
import com.itting.support.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.ResultMatcher;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/**
 * 로그인 없이 부르는 API의 요청 제한({@code docs/api-convention.md}의 요청 제한). 기준을 작게 잡아 넘겨 본다.
 * 횟수는 Redis에 남으므로 테스트마다 다른 IP와 이메일을 쓴다.
 */
@SpringBootTest(properties = { "itting.rate-limit.enabled=true", "itting.rate-limit.verification-send.limit=3",
		"itting.rate-limit.password-reset.limit=2", "itting.rate-limit.login-failure-by-email.limit=3",
		"itting.rate-limit.login-failure-by-ip.limit=5" })
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
class RateLimitApiTests {

	private static final String PASSWORD = "mole1234!";

	@Autowired
	MockMvc mockMvc;

	@Autowired
	TestUsers testUsers;

	@Test
	void 이메일_인증_코드_발송은_한_IP에서_기준을_넘으면_429이고_다른_IP는_된다() throws Exception {
		for (int i = 1; i <= 3; i++) {
			sendEmailCode("198.51.100.1", "rate-mail-" + i + "@example.com").andExpect(status().isCreated());
		}

		sendEmailCode("198.51.100.1", "rate-mail-4@example.com").andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.error.code").value("TOO_MANY_REQUESTS"))
			.andExpect(retryAfterWithin(600));
		sendEmailCode("198.51.100.2", "rate-mail-5@example.com").andExpect(status().isCreated());
	}

	@Test
	void Mattermost_인증_코드_발송도_기준을_넘으면_429다() throws Exception {
		// 가입 쿠키가 없어 기준 안의 요청은 원래 에러로 답한다. 그 요청도 센다.
		for (int i = 1; i <= 3; i++) {
			sendSsafyCode("198.51.100.3").andExpect(status().isConflict());
		}

		sendSsafyCode("198.51.100.3").andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.error.code").value("TOO_MANY_REQUESTS"));
	}

	@Test
	void 비밀번호_재설정_메일_요청은_기준을_넘으면_429다() throws Exception {
		for (int i = 1; i <= 2; i++) {
			requestReset("198.51.100.4", "rate-reset-" + i + "@example.com").andExpect(status().isCreated());
		}

		requestReset("198.51.100.4", "rate-reset-3@example.com").andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.error.code").value("TOO_MANY_REQUESTS"));
	}

	@Test
	void 같은_이메일로_기준만큼_틀리면_맞는_비밀번호도_다른_IP에서도_429다() throws Exception {
		testUsers.createEmailUser("rate-login-a@example.com", PASSWORD);
		for (int i = 1; i <= 3; i++) {
			login("198.51.100.5", "rate-login-a@example.com", "wrong-password").andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.error.code").value("LOGIN_FAILED"));
		}

		login("198.51.100.5", "rate-login-a@example.com", PASSWORD).andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.error.code").value("TOO_MANY_REQUESTS"))
			.andExpect(retryAfterWithin(600));
		// 이메일의 대소문자를 바꾸거나 IP를 바꿔도 같다
		login("198.51.100.6", "Rate-Login-A@example.com", PASSWORD).andExpect(status().isTooManyRequests());
	}

	@Test
	void 악센트만_다르게_적은_이메일도_같은_계정으로_센다() throws Exception {
		testUsers.createEmailUser("rate-mole@example.com", PASSWORD);
		// DB는 악센트를 가리지 않아 이 주소도 같은 계정을 찾는다. 글자로 세면 따로 세진다.
		login("198.51.100.10", "rate-molé@example.com", "wrong-password").andExpect(status().isUnauthorized());
		login("198.51.100.10", "rate-mole@example.com", "wrong-password").andExpect(status().isUnauthorized());
		login("198.51.100.10", "RATE-MOLÉ@example.com", "wrong-password").andExpect(status().isUnauthorized());

		login("198.51.100.11", "rate-mole@example.com", PASSWORD).andExpect(status().isTooManyRequests());
		login("198.51.100.11", "rate-molé@example.com", PASSWORD).andExpect(status().isTooManyRequests());
	}

	@Test
	void 계정이_없는_이메일은_적은_글자로_센다() throws Exception {
		for (int i = 1; i <= 3; i++) {
			login("198.51.100.12", "rate-ghost@example.com", "wrong-password").andExpect(status().isUnauthorized());
		}

		login("198.51.100.13", "Rate-Ghost@example.com", "wrong-password").andExpect(status().isTooManyRequests());
		login("198.51.100.13", "rate-ghost-2@example.com", "wrong-password").andExpect(status().isUnauthorized());
	}

	@Test
	void 기준_안에서_틀린_뒤_로그인에_성공하면_그_이메일의_횟수가_지워진다() throws Exception {
		testUsers.createEmailUser("rate-login-b@example.com", PASSWORD);
		for (int round = 1; round <= 2; round++) {
			login("198.51.100.7", "rate-login-b@example.com", "wrong-password").andExpect(status().isUnauthorized());
			login("198.51.100.7", "rate-login-b@example.com", "wrong-password").andExpect(status().isUnauthorized());
			login("198.51.100.7", "rate-login-b@example.com", PASSWORD).andExpect(status().isCreated());
		}
	}

	@Test
	void 한_IP에서_여러_이메일로_기준만큼_틀리면_그_IP는_429이고_다른_IP는_된다() throws Exception {
		testUsers.createEmailUser("rate-login-c@example.com", PASSWORD);
		for (int i = 1; i <= 5; i++) {
			login("198.51.100.8", "rate-nobody-" + i + "@example.com", "wrong-password")
				.andExpect(status().isUnauthorized());
		}

		login("198.51.100.8", "rate-login-c@example.com", PASSWORD).andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.error.code").value("TOO_MANY_REQUESTS"));
		login("198.51.100.9", "rate-login-c@example.com", PASSWORD).andExpect(status().isCreated());
	}

	/** {@code Retry-After}가 1 이상 {@code maxSeconds} 이하의 정수(초)인지. */
	private static ResultMatcher retryAfterWithin(int maxSeconds) {
		return result -> {
			String value = result.getResponse().getHeader("Retry-After");
			assertThat(value).as("Retry-After").isNotNull().matches("[1-9][0-9]*");
			assertThat(Integer.parseInt(value)).isBetween(1, maxSeconds);
		};
	}

	private ResultActions sendEmailCode(String ip, String email) throws Exception {
		return postFrom(ip, "/api/v1/email-verifications", """
				{ "email": "%s" }
				""".formatted(email));
	}

	private ResultActions sendSsafyCode(String ip) throws Exception {
		return postFrom(ip, "/api/v1/ssafy-verifications", """
				{ "generation": 15, "mattermostId": "mole" }
				""");
	}

	private ResultActions requestReset(String ip, String email) throws Exception {
		return postFrom(ip, "/api/v1/password-resets", """
				{ "email": "%s" }
				""".formatted(email));
	}

	private ResultActions login(String ip, String email, String password) throws Exception {
		return postFrom(ip, "/api/v1/sessions", """
				{ "email": "%s", "password": "%s" }
				""".formatted(email, password));
	}

	private ResultActions postFrom(String ip, String path, String body) throws Exception {
		return mockMvc.perform(post(path).contentType(MediaType.APPLICATION_JSON).characterEncoding("UTF-8")
			.content(body).with(request -> {
			request.setRemoteAddr(ip);
			return request;
		}));
	}

}
