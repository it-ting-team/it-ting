package com.itting.generation.domain;

import com.itting.global.error.ErrorCode;
import org.springframework.http.HttpStatus;

/**
 * 기수 영역의 에러 코드. 관리자의 기수 · 웹후크 관리 API가 쓴다({@code docs/api/11-admin.md}).
 */
public enum GenerationErrorCode implements ErrorCode {

	GENERATION_NOT_FOUND(HttpStatus.NOT_FOUND, "없는 기수입니다."),
	GENERATION_DUPLICATED(HttpStatus.CONFLICT, "이미 있는 기수입니다."),
	/** 웹후크가 없는 기수는 켤 수 없고, 켜진 기수의 마지막 웹후크는 지울 수 없다. */
	GENERATION_WEBHOOK_REQUIRED(HttpStatus.CONFLICT, "SSAFY 인증이 켜진 기수에는 웹후크가 하나 이상 있어야 합니다."),
	MATTERMOST_WEBHOOK_NOT_FOUND(HttpStatus.NOT_FOUND, "없는 웹후크입니다."),
	MATTERMOST_WEBHOOK_DUPLICATED(HttpStatus.CONFLICT, "이 기수에 이미 등록한 웹후크입니다.");

	private final HttpStatus status;

	private final String message;

	GenerationErrorCode(HttpStatus status, String message) {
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
