package com.itting.term.domain;

import com.itting.global.error.ErrorCode;
import org.springframework.http.HttpStatus;

public enum TermErrorCode implements ErrorCode {

	/** 없거나 아직 열리지 않은 학기. */
	TERM_NOT_FOUND(HttpStatus.NOT_FOUND, "없거나 아직 열리지 않은 학기입니다."),

	/** 열려는 학기가 지금 학기의 다음 학기가 아니다. 다른 관리자가 먼저 열었을 때도 이 코드다. */
	TERM_NOT_NEXT(HttpStatus.CONFLICT, "지금 학기의 다음 학기만 열 수 있습니다. 이미 열렸는지 확인해 주세요.");

	private final HttpStatus status;

	private final String message;

	TermErrorCode(HttpStatus status, String message) {
		this.status = status;
		this.message = message;
	}

	@Override
	public HttpStatus status() {
		return status;
	}

	@Override
	public String message() {
		return message;
	}

}
