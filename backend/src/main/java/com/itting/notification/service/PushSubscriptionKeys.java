package com.itting.notification.service;

/**
 * 브라우저가 준 푸시 구독의 키가 쓸 수 있는 모양인지 본다(RFC 8291). 등록할 때와 보낼 때 같은 기준을 쓴다.
 *
 * <ul>
 * <li>{@code p256dh}: P-256 곡선 위의 비압축 점 65바이트({@code 0x04 || X || Y})
 * <li>{@code auth}: 16바이트
 * </ul>
 *
 * 둘 다 글로는 base64url이고 끝의 {@code =}는 있어도 없어도 된다.
 */
public final class PushSubscriptionKeys {

	/** 인증 값의 길이(바이트). */
	public static final int AUTH_LENGTH = 16;

	private PushSubscriptionKeys() {
	}

	/** {@code p256dh}가 P-256 곡선 위의 비압축 점인지. */
	public static boolean isPublicKey(String text) {
		try {
			WebPushKeys.publicKey(WebPushKeys.decodeBase64Url(text));
			return true;
		}
		catch (IllegalArgumentException e) {
			return false;
		}
	}

	/** {@code auth}가 16바이트인지. */
	public static boolean isAuthSecret(String text) {
		try {
			return WebPushKeys.decodeBase64Url(text).length == AUTH_LENGTH;
		}
		catch (IllegalArgumentException e) {
			return false;
		}
	}

}
