package com.itting.user.domain;

/** 관리자 역할 기록의 종류({@code admin_role_history.action}). */
public enum AdminRoleAction {

	/** 운영자로 지정함. */
	GRANTED,

	/** 운영자에서 뺌. */
	REVOKED

}
