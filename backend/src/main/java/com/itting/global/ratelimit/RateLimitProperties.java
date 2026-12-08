package com.itting.global.ratelimit;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 로그인 없이 부르는 API의 요청 제한({@code docs/api-convention.md}의 요청 제한). 넘으면 {@code 429 TOO_MANY_REQUESTS}다.
 *
 * @param enabled 끄면 세지 않는다. 한 주소로 같은 API를 수백 번 부르는 테스트에서만 끈다
 * @param verificationSend 인증 코드 발송(이메일, Mattermost 따로). IP마다
 * @param verificationSendDaily 인증 코드 발송의 하루 기준. IP마다
 * @param passwordReset 비밀번호 재설정 메일 요청. IP마다
 * @param passwordResetDaily 비밀번호 재설정 메일 요청의 하루 기준. IP마다
 * @param loginFailureByIp 로그인에서 틀린 횟수. IP마다
 * @param loginFailureByEmail 로그인에서 틀린 횟수. 이메일마다
 * @param activityEvents 행동 기록 보내기. IP마다
 */
@ConfigurationProperties("itting.rate-limit")
public record RateLimitProperties(boolean enabled, Rule verificationSend, Rule verificationSendDaily,
		Rule passwordReset, Rule passwordResetDaily, Rule loginFailureByIp, Rule loginFailureByEmail,
		Rule activityEvents) {

	/**
	 * @param limit 기간 안에 받는 횟수
	 * @param window 처음 센 때부터 이 시간이 지나면 다시 0부터 센다
	 */
	public record Rule(int limit, Duration window) {
	}

}
