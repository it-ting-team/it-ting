package com.itting.community.domain;

/**
 * 관리자에게 보여 주는 신고 대상의 지금 상태.
 */
public enum ReportTargetState {

	/** 보인다. 사용자 신고의 대상은 늘 이 값이다. */
	PUBLIC,

	/** 신고로 가려졌다. */
	HIDDEN,

	/** 지워졌다. 지운 방명록 글처럼 행이 없는 대상도 이 값이다. */
	DELETED

}
