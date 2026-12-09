package com.itting.user.domain;

import com.itting.global.entity.BaseCreatedTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * 탈퇴 기록({@code user_withdrawal}). 탈퇴한 계정과 사유, 시각({@code created_at})을 남긴다. 계정 하나에 하나이고 바꾸지 않는다.
 */
@Entity
@Table(name = "user_withdrawal")
public class UserWithdrawal extends BaseCreatedTimeEntity {

	/** "기타" 글의 최대 길이(글자 수). */
	public static final int REASON_DETAIL_MAX_LENGTH = 200;

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "user_id", nullable = false, updatable = false)
	private Long userId;

	/** 사유를 필수로 바꾸기(hotfix-v1 36) 전에 쌓인 줄은 비어 있을 수 있다. */
	@Enumerated(EnumType.STRING)
	@Column(updatable = false)
	private WithdrawalReason reason;

	/** "기타"의 글. {@code reason}이 {@code ETC}일 때만 있다. */
	@Column(name = "reason_detail", length = REASON_DETAIL_MAX_LENGTH, updatable = false)
	private String reasonDetail;

	protected UserWithdrawal() {
	}

	/**
	 * @param reasonDetail "기타"의 글. {@code reason}이 {@code ETC}가 아니면 넘겨도 저장하지 않는다
	 */
	public static UserWithdrawal create(Long userId, WithdrawalReason reason, String reasonDetail) {
		UserWithdrawal withdrawal = new UserWithdrawal();
		withdrawal.userId = userId;
		withdrawal.reason = reason;
		withdrawal.reasonDetail = reason == WithdrawalReason.ETC ? reasonDetail : null;
		return withdrawal;
	}

	public Long getId() {
		return id;
	}

	public Long getUserId() {
		return userId;
	}

	public WithdrawalReason getReason() {
		return reason;
	}

	public String getReasonDetail() {
		return reasonDetail;
	}

}
