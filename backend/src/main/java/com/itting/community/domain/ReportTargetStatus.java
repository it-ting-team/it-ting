package com.itting.community.domain;

/**
 * 신고 대상의 처리 상태. 관리자 목록을 나누는 기준이다.
 */
public enum ReportTargetStatus {

	/** 관리자가 아직 닫지 않은 신고가 있다. */
	OPEN,

	/** 받은 신고를 모두 닫았다. */
	CLOSED

}
