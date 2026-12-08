package com.itting.auth.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.SocketTimeoutException;
import java.util.Map;

import jakarta.mail.AuthenticationFailedException;
import jakarta.mail.MessagingException;
import jakarta.mail.SendFailedException;
import org.junit.jupiter.api.Test;
import org.springframework.mail.MailAuthenticationException;
import org.springframework.mail.MailSendException;

/**
 * 메일을 보내지 못했을 때 로그에 남기는 메일 서버의 응답 코드. 예외의 문장에는 받는 사람 주소가 들어 있어 숫자만 꺼낸다.
 */
class VerificationMailServiceTests {

	private static final String RECIPIENT = "someone@example.com";

	@Test
	void 로그인에_실패하면_문장_앞의_응답_코드를_준다() {
		Exception failure = new MailAuthenticationException(
				new AuthenticationFailedException("535-5.7.8 Username and Password not accepted."));

		assertThat(VerificationMailService.smtpReplyCode(failure)).isEqualTo("535");
	}

	@Test
	void 한_통을_보내다_거절되면_안쪽_예외의_응답_코드를_준다() {
		// 하루 한도를 넘겼을 때의 모양이다. 원인이 cause가 아니라 "보내지 못한 메일" 목록에 담긴다.
		MessagingException rejected = new SendFailedException("Invalid Addresses");
		rejected.setNextException(
				new MessagingException("550 5.4.5 Daily user sending limit exceeded for " + RECIPIENT));
		Exception failure = new MailSendException(Map.of(new Object(), rejected));

		assertThat(VerificationMailService.smtpReplyCode(failure)).isEqualTo("550").doesNotContain(RECIPIENT);
	}

	@Test
	void 메일_서버가_답하기_전에_실패하면_없음이다() {
		Exception failure = new MailSendException("Mail server connection failed",
				new MessagingException("Exception reading response", new SocketTimeoutException("Read timed out")));

		assertThat(VerificationMailService.smtpReplyCode(failure)).isEqualTo("없음");
	}

}
