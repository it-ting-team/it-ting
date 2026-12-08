package com.itting.activity.domain;

/**
 * 행동 기록의 종류({@code activity_event.name}). 무엇을 세는지는 {@code docs/db/activity.md}에 있다.
 *
 * 화면이 보낼 수 있는 것은 {@link #fromClient()}가 true인 셋뿐이다. 나머지는 서버가 처리 결과를 보고 남긴다.
 */
public enum ActivityEventName {

	/** 화면에 들어옴. target은 화면의 경로 틀(예: {@code /meetups/[id]}). */
	SCREEN_VIEW(true),
	/** 버튼이나 카드가 화면에 보임. target은 그것의 이름. */
	IMPRESSION(true),
	/** 버튼이나 카드를 누름. target은 그것의 이름. */
	CLICK(true),

	/** 로그인 성공. target은 방법({@code EMAIL}, {@code GOOGLE}). */
	LOGIN_SUCCESS(false),
	/** 이메일 · 비밀번호가 틀려 로그인 실패. */
	LOGIN_FAILURE(false),
	/** 이메일 인증 코드를 보냄(다시 보내기 포함). */
	EMAIL_CODE_SENT(false),
	/** 이메일 인증 코드를 맞힘. */
	EMAIL_CODE_VERIFIED(false),
	/** 이메일 인증 코드가 틀림. */
	EMAIL_CODE_MISMATCH(false),
	/** 만료됐거나 5번 틀려 지워진 이메일 인증 코드를 넣음. */
	EMAIL_CODE_EXPIRED(false),
	/** SSAFY 인증 코드를 보냄(다시 보내기 포함). target은 기수. */
	SSAFY_CODE_SENT(false),
	/** SSAFY 인증 코드를 맞힘. target은 기수. */
	SSAFY_CODE_VERIFIED(false),
	/** SSAFY 인증 코드가 틀림. */
	SSAFY_CODE_MISMATCH(false),
	/** 만료됐거나 5번 틀려 지워진 SSAFY 인증 코드를 넣음. */
	SSAFY_CODE_EXPIRED(false),
	/** 가입을 마쳐 계정이 생김. target은 방법({@code EMAIL}, {@code GOOGLE}). */
	SIGNUP_COMPLETED(false),
	/** 메일 한 통을 보냄. target은 종류({@code VERIFICATION}, {@code PASSWORD_RESET}). Gmail 하루 한도를 본다. */
	MAIL_SENT(false),

	/** 방명록을 씀. subject는 받은 사람(땅굴 주인)의 계정 id. 내용은 남기지 않는다. */
	GUESTBOOK_WRITTEN(false),
	/** 글에 좋아요를 누름(처음 누른 때만). subject는 글 id. */
	POST_LIKED(false),
	/** 댓글에 좋아요를 누름(처음 누른 때만). subject는 댓글 id. */
	COMMENT_LIKED(false),
	/** 단골로 등록함(처음 등록한 때만). subject는 땅굴 주인의 계정 id. */
	REGULAR_ADDED(false);

	private final boolean fromClient;

	ActivityEventName(boolean fromClient) {
		this.fromClient = fromClient;
	}

	public boolean fromClient() {
		return fromClient;
	}

}
