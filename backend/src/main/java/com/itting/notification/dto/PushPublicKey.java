package com.itting.notification.dto;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

import com.itting.notification.service.PushSubscriptionKeys;
import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;

/**
 * 푸시 구독의 공개 키({@code p256dh})가 P-256 곡선 위의 점 65바이트인지 본다. 비었거나 base64url 글이 아닌 값은 다른
 * 검증({@code @NotBlank}, {@code @Pattern})이 알려 주므로 여기서는 지나간다.
 */
@Documented
@Constraint(validatedBy = PushPublicKey.Validator.class)
@Target({ ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT })
@Retention(RetentionPolicy.RUNTIME)
public @interface PushPublicKey {

	String message() default "브라우저가 준 공개 키가 아닙니다.";

	Class<?>[] groups() default {};

	Class<? extends Payload>[] payload() default {};

	class Validator implements ConstraintValidator<PushPublicKey, String> {

		@Override
		public boolean isValid(String value, ConstraintValidatorContext context) {
			return value == null || !value.matches(PushSubscriptionRequest.Keys.KEY_PATTERN)
					|| PushSubscriptionKeys.isPublicKey(value);
		}

	}

}
