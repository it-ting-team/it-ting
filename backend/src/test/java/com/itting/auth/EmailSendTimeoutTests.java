package com.itting.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.IOException;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.time.Duration;
import java.util.Map;

import com.itting.support.SignupSteps;
import com.itting.support.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.bind.Bindable;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.core.env.Environment;
import org.springframework.http.MediaType;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.test.web.servlet.MockMvc;

/**
 * 메일 서버가 연결은 받고 답하지 않을 때 {@code POST /api/v1/email-verifications}는 정해진 시간({@code application.yml}의
 * {@code spring.mail.properties.mail.smtp.timeout}, 10초) 뒤 {@code 503}으로 끝난다. 이 설정이 없으면 끝없이 기다린다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import({ TestcontainersConfiguration.class, EmailSendTimeoutTests.SilentMailServer.class })
@ExtendWith(OutputCaptureExtension.class)
class EmailSendTimeoutTests {

	@TestConfiguration(proxyBeanMethods = false)
	static class SilentMailServer {

		/** 연결을 받아 두기만 하고 아무 말도 하지 않는 서버. 메일 서버의 첫 인사가 오지 않는다. */
		@Bean(destroyMethod = "close")
		ServerSocket silentServer() throws IOException {
			return new ServerSocket(0, 50, InetAddress.getLoopbackAddress());
		}

		/** 설정 파일의 메일 속성(제한 시간)은 그대로 쓰고 주소만 답하지 않는 서버로 바꾼 보내는 쪽. */
		@Bean
		@Primary
		JavaMailSender silentMailSender(ServerSocket silentServer, Environment environment) {
			Map<String, String> configured = Binder.get(environment)
					.bind("spring.mail.properties", Bindable.mapOf(String.class, String.class))
					.get();
			JavaMailSenderImpl sender = new JavaMailSenderImpl();
			sender.setHost(silentServer.getInetAddress().getHostAddress());
			sender.setPort(silentServer.getLocalPort());
			sender.getJavaMailProperties().putAll(configured);
			return sender;
		}

	}

	@Autowired
	MockMvc mockMvc;

	@Test
	void 메일_서버가_답하지_않으면_정해진_시간_뒤_503_VERIFICATION_SEND_FAILED다(CapturedOutput output) {
		String email = SignupSteps.newEmail();
		long startedAt = System.nanoTime();

		// 제한 시간이 걸려 있지 않으면 여기서 30초를 넘겨 실패한다.
		assertTimeoutPreemptively(Duration.ofSeconds(30), () -> mockMvc
				.perform(post("/api/v1/email-verifications")
						.contentType(MediaType.APPLICATION_JSON)
						.content("{ \"email\": \"" + email + "\" }"))
				.andExpect(status().isServiceUnavailable())
				.andExpect(jsonPath("$.error.code").value("VERIFICATION_SEND_FAILED")));

		// 바로 실패한 것이 아니라 응답을 기다리다(10초) 끝난 것이다.
		assertThat(Duration.ofNanos(System.nanoTime() - startedAt)).isGreaterThan(Duration.ofSeconds(8));
		assertThat(output).contains("메일을 보내지 못했습니다").contains("SocketTimeoutException").doesNotContain(email);
	}

}
