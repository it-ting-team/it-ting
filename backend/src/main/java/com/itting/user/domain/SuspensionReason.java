package com.itting.user.domain;

/**
 * 관리자가 정지할 때 고르는 사유({@code docs/spec/11-admin.md}의 사용자 조치 2). 앞의 셋과 기타는 신고 사유와 같다.
 */
public enum SuspensionReason {

	SPAM("스팸·홍보"),
	ABUSE("욕설·비하·괴롭힘"),
	OBSCENE("음란물"),
	SERVICE_ABUSE("서비스 악용"),
	PRIVACY_EXPOSURE("개인정보 노출"),
	ETC("기타");

	/** 정지 기간(일). 고르지 않고, 여러 번 정지되어도 매번 같다. */
	public static final int DAYS = 7;

	/** 덧붙이는 글의 최대 글자 수. */
	public static final int NOTE_MAX_LENGTH = 100;

	/** 해제 사유의 최대 글자 수. */
	public static final int LIFT_REASON_MAX_LENGTH = 200;

	private final String label;

	SuspensionReason(String label) {
		this.label = label;
	}

	/**
	 * 저장하고 정지된 사람의 로그인 팝업에 보여 줄 글. 덧붙인 글이 있으면 {@code 사유: 덧붙인 글}이다.
	 *
	 * @param note 덧붙인 글. 없으면 null이나 빈 글
	 */
	public String describe(String note) {
		return note == null || note.isBlank() ? label : label + ": " + note;
	}

}
