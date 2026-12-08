package com.itting.community.domain;

/**
 * 관리자가 신고된 대상에 하는 처리({@code docs/spec/11-admin.md}의 신고 처리 4).
 */
public enum ReportHandling {

	/** 신고로 가려진 대상을 다시 공개하고 신고를 닫는다. */
	RESTORE,

	/** 대상을 지우고 신고를 닫는다. */
	DELETE,

	/** 대상을 그대로 두고 신고를 닫는다(문제없음). */
	DISMISS

}
