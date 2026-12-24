package com.itting.global.validation;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;

/**
 * 화면에서 링크로 열 수 있는 웹 주소인지 본다. {@code http://}나 {@code https://}로 시작하고(대소문자는 가리지 않는다) 호스트가
 * 있어야 하며, 공백과 제어 문자가 없어야 한다. {@code javascript:}처럼 누르면 코드가 도는 주소를 막는다.
 *
 * <p>브라우저가 읽지 못하는 호스트와 포트({@code https://a<b}, {@code https://a:port})도 막는다. 경로 뒤의 글자는 보지 않는다.
 * {@link java.net.URI}는 브라우저가 여는 주소도 거절하는 일이 있어(호스트의 밑줄, 경로의 {@code |}) 쓰지 않는다.
 * null과 빈 문자열은 검사하지 않는다(필수 여부와 길이는 따로 붙인다).
 */
@Documented
@Constraint(validatedBy = HttpUrl.Validator.class)
@Target({ ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT, ElementType.TYPE_USE })
@Retention(RetentionPolicy.RUNTIME)
public @interface HttpUrl {

	String message() default "http:// 또는 https://로 시작하는 주소를 적어 주세요.";

	Class<?>[] groups() default {};

	Class<? extends Payload>[] payload() default {};

	class Validator implements ConstraintValidator<HttpUrl, CharSequence> {

		private static final int PORT_MAX = 65535;

		/** 스킴, (있으면) 사용자 정보, 호스트(이름 또는 대괄호로 싼 IPv6), (있으면) 포트. 그 뒤는 경로 · 쿼리 · 조각이다. */
		private static final Pattern URL = Pattern.compile("(?i)https?://(?:[^/?#\\\\]*@)?"
				+ "(?<host>\\[[0-9a-f:.]+]|[^/?#\\\\@:\\[\\]<>^|%]+)(?::(?<port>[0-9]{0,5}))?(?:[/?#\\\\].*)?");

		@Override
		public boolean isValid(CharSequence value, ConstraintValidatorContext context) {
			if (value == null || value.isEmpty()) {
				return true;
			}
			if (value.codePoints().anyMatch(Validator::isSpaceOrControl)) {
				return false;
			}
			Matcher matcher = URL.matcher(value);
			if (!matcher.matches() || matcher.group("host").codePoints().noneMatch(Character::isLetterOrDigit)) {
				return false;
			}
			String port = matcher.group("port");
			return port == null || port.isEmpty() || Integer.parseInt(port) <= PORT_MAX;
		}

		private static boolean isSpaceOrControl(int codePoint) {
			return Character.isWhitespace(codePoint) || Character.isSpaceChar(codePoint)
					|| Character.isISOControl(codePoint);
		}

	}

}
