package com.itting.global.error;

import java.time.Duration;
import java.util.List;

import com.itting.global.response.ApiError;

/**
 * 서비스에서 실패를 알릴 때 던진다. {@link GlobalExceptionHandler}가 응답 틀로 바꾼다.
 *
 * <pre>{@code
 * throw new BusinessException(MeetupErrorCode.MEETUP_NOT_FOUND);
 * throw new BusinessException(AuthErrorCode.ACCOUNT_SUSPENDED, new SuspensionDetail(reason, endsAt));
 * throw BusinessException.invalidInput("generation", "고를 수 있는 기수가 아닙니다.");
 * throw BusinessException.tooManyRequests(Duration.ofSeconds(40));
 * }</pre>
 */
public class BusinessException extends RuntimeException {

	private final ErrorCode errorCode;

	private final Object detail;

	private final List<ApiError.FieldError> fields;

	private final Duration retryAfter;

	public BusinessException(ErrorCode errorCode) {
		this(errorCode, null);
	}

	/**
	 * @param detail 화면에 보여 줄 값. 무엇을 담는지는 그 코드를 쓰는 API 문서에 적는다
	 */
	public BusinessException(ErrorCode errorCode, Object detail) {
		this(errorCode, detail, null);
	}

	private BusinessException(ErrorCode errorCode, Object detail, List<ApiError.FieldError> fields) {
		this(errorCode, detail, fields, null);
	}

	private BusinessException(ErrorCode errorCode, Object detail, List<ApiError.FieldError> fields,
			Duration retryAfter) {
		super(errorCode.code());
		this.errorCode = errorCode;
		this.detail = detail;
		this.fields = fields;
		this.retryAfter = retryAfter;
	}

	/**
	 * 요청 제한에 걸렸다({@code 429 TOO_MANY_REQUESTS}). 응답에 {@code Retry-After} 헤더가 붙는다.
	 *
	 * @param retryAfter 이 시간이 지나면 다시 받는다. 정확히 모르면 가장 길게 잡은 값을 준다
	 */
	public static BusinessException tooManyRequests(Duration retryAfter) {
		return new BusinessException(CommonErrorCode.TOO_MANY_REQUESTS, null, null, retryAfter);
	}

	/**
	 * Bean Validation으로 볼 수 없는 입력 오류(DB나 서버 설정과 비교해야 아는 것)를 {@code 400 INVALID_INPUT}과
	 * {@code fields}로 알린다.
	 */
	public static BusinessException invalidInput(String field, String message) {
		return invalidInput(List.of(new ApiError.FieldError(field, message)));
	}

	/** 어긋난 입력이 여럿일 때. {@code fields}에 모두 담는다. */
	public static BusinessException invalidInput(List<ApiError.FieldError> fields) {
		return new BusinessException(CommonErrorCode.INVALID_INPUT, null, List.copyOf(fields));
	}

	public ErrorCode getErrorCode() {
		return errorCode;
	}

	public Object getDetail() {
		return detail;
	}

	/** 요청 제한에 걸렸을 때만, 언제 다시 받는지. 그 밖에는 null. */
	public Duration getRetryAfter() {
		return retryAfter;
	}

	/** 입력 오류일 때만 어느 필드가 왜 틀렸는지. 그 밖에는 null. */
	public List<ApiError.FieldError> getFields() {
		return fields;
	}

}
