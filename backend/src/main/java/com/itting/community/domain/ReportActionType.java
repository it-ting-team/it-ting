package com.itting.community.domain;

/**
 * 관리자 조치의 종류({@code report_action.action_type}).
 */
public enum ReportActionType {

	/** 신고를 받아들여 대상을 지우고 닫았다. */
	REPORT_ACTIONED,

	/** 대상을 그대로 두고(또는 복구하고) 신고를 닫았다. */
	REPORT_DISMISSED,

	/** 신고로 가려진 대상을 다시 공개했다. 신고 한 건이 아니라 대상에 남긴다. */
	TARGET_RESTORED

}
