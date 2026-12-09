package com.itting.notification.service;

/**
 * 구독에 저장된 키가 쓸 수 없는 모양이다({@link PushSubscriptionKeys}). 몇 번을 보내도 암호화할 수 없으므로 그 구독은 지운다.
 * 메시지에 키를 담지 않는다.
 */
class InvalidPushKeysException extends IllegalArgumentException {

	InvalidPushKeysException() {
		super("푸시 구독의 키가 올바르지 않습니다.");
	}

}
