package com.itting.activity.service;

import java.util.regex.Pattern;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * 방문 식별자. 화면이 탭을 열 때 만든 임의의 값(UUID)이고, 로그인 전의 화면 진입 · 클릭과 서버가 남긴 가입 단계를 한 흐름으로
 * 잇는 데만 쓴다. 화면은 이 값을 요청 헤더 {@value #HEADER}에 싣는다. 계정이나 기기를 가리키지 않고 탭을 닫으면 사라진다.
 */
public final class VisitId {

	public static final String HEADER = "X-Itting-Visit";

	public static final String PATTERN = "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$";

	private static final Pattern FORMAT = Pattern.compile(PATTERN);

	private VisitId() {
	}

	/** 지금 처리하는 요청의 헤더에서 읽는다. 없거나 모양이 다르면 null. 요청 밖(예약 작업)에서도 null이다. */
	public static String current() {
		if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes) {
			return of(attributes.getRequest());
		}
		return null;
	}

	public static String of(HttpServletRequest request) {
		return orNull(request.getHeader(HEADER));
	}

	/** UUID 모양이면 그대로, 아니면 null. */
	public static String orNull(String value) {
		return value != null && FORMAT.matcher(value).matches() ? value : null;
	}

}
