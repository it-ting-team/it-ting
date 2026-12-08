package com.itting.community.domain;

/**
 * 신고의 규칙({@code docs/api/08-community.md}의 신고).
 */
public final class ReportRules {

	/** 마지막 복구 뒤에, 관리자가 아직 닫지 않은 신고가 이만큼 쌓이면(서로 다른 사람의 신고다) 글 · 댓글 · 방명록 글을 가린다. */
	public static final int HIDE_THRESHOLD = 3;

	/** 기타 사유의 최대 글자 수. */
	public static final int DETAIL_MAX_LENGTH = 100;

	/** 관리자가 남기는 처리 사유의 최대 글자 수. */
	public static final int ACTION_REASON_MAX_LENGTH = 200;

	private ReportRules() {
	}

}
