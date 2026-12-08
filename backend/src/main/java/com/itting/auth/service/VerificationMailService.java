package com.itting.auth.service;

import com.itting.activity.domain.ActivityEventName;
import com.itting.activity.service.ActivityRecorder;
import java.io.UnsupportedEncodingException;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.Collections;
import java.util.Deque;
import java.util.IdentityHashMap;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.itting.auth.domain.AuthErrorCode;
import com.itting.global.error.BusinessException;
import com.itting.global.metrics.ExternalSendMetrics;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.core.NestedExceptionUtils;
import org.springframework.mail.MailException;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

/**
 * 인증 코드와 비밀번호 재설정 링크를 메일로 보낸다. 로컬과 테스트 서버에서는 Mailpit이 받고(로컬은 http://localhost:8025),
 * 운영 서버는 메일 서비스로 실제로 보낸다(docs/infra/prod-server.md의 "메일 서비스").
 */
@Service
@EnableConfigurationProperties(VerificationMailService.MailProperties.class)
public class VerificationMailService {

	private static final Logger log = LoggerFactory.getLogger(VerificationMailService.class);

	/** 메일 서버의 응답은 숫자 세 자리로 시작한다(예: "535-5.7.8 ..."). */
	private static final Pattern REPLY_CODE = Pattern.compile("^[0-9]{3}");

	private final JavaMailSender mailSender;

	private final MailProperties properties;

	private final ExternalSendMetrics sendMetrics;

	private final ActivityRecorder activityRecorder;

	public VerificationMailService(JavaMailSender mailSender, MailProperties properties,
			ExternalSendMetrics sendMetrics, ActivityRecorder activityRecorder) {
		this.activityRecorder = activityRecorder;
		this.sendMetrics = sendMetrics;
		this.mailSender = mailSender;
		this.properties = properties;
	}

	/**
	 * @throws BusinessException 메일 서버에 보내지 못하면 {@code VERIFICATION_SEND_FAILED}
	 */
	public void sendCode(String email, String code, Duration codeTtl) {
		send("VERIFICATION", email, "[디굴디굴] 이메일 인증 코드", """
				디굴디굴 가입 인증 코드는 %s입니다.
				%d분 안에 입력해 주세요.

				요청하지 않았다면 이 메일을 무시해 주세요.
				""".formatted(code, codeTtl.toMinutes()));
	}

	/**
	 * 비밀번호 재설정 링크를 메일로 보낸다.
	 *
	 * @throws BusinessException 메일 서버에 보내지 못하면 {@code VERIFICATION_SEND_FAILED}
	 */
	public void sendPasswordReset(String email, String link, Duration linkTtl) {
		send("PASSWORD_RESET", email, "[디굴디굴] 비밀번호 재설정", """
				아래 링크에서 새 비밀번호를 정해 주세요.
				%s

				링크는 %d분 동안 한 번만 쓸 수 있어요.
				요청하지 않았다면 이 메일을 무시해 주세요. 비밀번호는 바뀌지 않아요.
				""".formatted(link, linkTtl.toMinutes()));
	}

	/**
	 * @param kind 메일의 종류. 보낸 수를 종류별로 센다({@code MAIL_SENT}의 target)
	 */
	private void send(String kind, String email, String subject, String text) {
		long start = System.nanoTime();
		try {
			MimeMessage message = mailSender.createMimeMessage();
			MimeMessageHelper helper = new MimeMessageHelper(message, false, "UTF-8");
			if (StringUtils.hasText(properties.fromName())) {
				helper.setFrom(properties.from(), properties.fromName());
			}
			else {
				helper.setFrom(properties.from());
			}
			helper.setTo(email);
			helper.setSubject(subject);
			helper.setText(text);
			mailSender.send(message);
			sendMetrics.record(ExternalSendMetrics.MAIL, true, start);
			activityRecorder.record(ActivityEventName.MAIL_SENT, kind);
		}
		catch (MailException | MessagingException | UnsupportedEncodingException e) {
			sendMetrics.record(ExternalSendMetrics.MAIL, false, start);
			// 받는 사람의 이메일과 예외의 문장(서버 주소, 받는 사람 주소가 들어 있음)은 남기지 않는다.
			// 예외의 종류와 메일 서버의 응답 코드만 남긴다. 무엇을 뜻하는지는 docs/infra/prod-server.md의 "메일 서비스".
			log.warn("메일을 보내지 못했습니다: {} (원인 {}, SMTP 응답 코드 {})", e.getClass().getSimpleName(),
					NestedExceptionUtils.getMostSpecificCause(e).getClass().getSimpleName(), smtpReplyCode(e));
			throw new BusinessException(AuthErrorCode.VERIFICATION_SEND_FAILED);
		}
	}

	/**
	 * 메일 서버가 거절하며 준 응답 코드(예: 로그인 실패 {@code 535}, 하루 한도 넘음 {@code 550}).
	 * 메일 서버가 답하기 전에 실패했으면(연결 안 됨, 시간 넘김) {@code 없음}이다.
	 */
	static String smtpReplyCode(Exception failure) {
		Deque<Throwable> queue = new ArrayDeque<>();
		Set<Throwable> seen = Collections.newSetFromMap(new IdentityHashMap<>());
		queue.add(failure);
		while (!queue.isEmpty()) {
			Throwable current = queue.poll();
			if (!seen.add(current)) {
				continue;
			}
			if (current instanceof MessagingException && current.getMessage() != null) {
				// Java Mail은 메일 서버의 응답을 예외의 문장에 그대로 담는다. 앞의 숫자 세 자리만 꺼내고 문장은 버린다.
				Matcher matcher = REPLY_CODE.matcher(current.getMessage());
				if (matcher.find()) {
					return matcher.group();
				}
			}
			// 한 통을 보내다 실패하면 원인이 cause가 아니라 여기에 담긴다.
			if (current instanceof MailSendException sendException) {
				for (Exception each : sendException.getMessageExceptions()) {
					queue.add(each);
				}
			}
			if (current instanceof MessagingException messaging && messaging.getNextException() != null) {
				queue.add(messaging.getNextException());
			}
			if (current.getCause() != null) {
				queue.add(current.getCause());
			}
		}
		return "없음";
	}

	/**
	 * @param from 보내는 사람 주소({@code itting.mail.from})
	 * @param fromName 주소 앞에 보이는 이름({@code itting.mail.from-name}). 비우면 주소만 보인다
	 */
	@ConfigurationProperties("itting.mail")
	public record MailProperties(String from, String fromName) {
	}

}
