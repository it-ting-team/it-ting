package com.itting.user.domain;

import com.itting.global.entity.BaseCreatedTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * 관리자가 프로필 사진을 지운 기록({@code profile_image_removal}). 누가 누구의 사진을 언제 왜 지웠는지 남기고 지우지 않는다.
 * 사진 파일과 주소는 남기지 않는다.
 */
@Entity
@Table(name = "profile_image_removal")
public class ProfileImageRemoval extends BaseCreatedTimeEntity {

	public static final int REASON_MAX_LENGTH = 200;

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	/** 사진이 지워진 계정. */
	@Column(name = "user_id", nullable = false)
	private Long userId;

	@Column(nullable = false, length = REASON_MAX_LENGTH)
	private String reason;

	/** 지운 관리자. */
	@Column(name = "removed_by", nullable = false)
	private Long removedBy;

	protected ProfileImageRemoval() {
	}

	public static ProfileImageRemoval of(Long userId, String reason, Long removedBy) {
		ProfileImageRemoval removal = new ProfileImageRemoval();
		removal.userId = userId;
		removal.reason = reason;
		removal.removedBy = removedBy;
		return removal;
	}

	public Long getId() {
		return id;
	}

	public Long getUserId() {
		return userId;
	}

	public String getReason() {
		return reason;
	}

	public Long getRemovedBy() {
		return removedBy;
	}

}
