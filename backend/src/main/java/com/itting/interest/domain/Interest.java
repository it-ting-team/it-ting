package com.itting.interest.domain;

import java.time.Instant;

import com.itting.global.entity.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * 세부 관심사({@code interest}). 사람이 고르는 관심사, 땅굴 가구, 겹치는 관심사는 세부 관심사로 센다.
 * 이름과 코드는 대분류가 달라도 겹치지 않는다.
 */
@Entity
@Table(name = "interest")
public class Interest extends BaseTimeEntity {

	public static final int NAME_MAX_LENGTH = 30;

	public static final int CODE_MAX_LENGTH = 40;

	/** 코드의 모양: 영어 소문자 · 숫자 · 밑줄. */
	public static final String CODE_PATTERN = "^[a-z0-9_]+$";

	/** 숨긴 관심사의 순서 값. 새 관심사의 순서를 정할 때 뺀다. */
	public static final short HIDDEN_DISPLAY_ORDER = 999;

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "interest_category_id", nullable = false)
	private Long interestCategoryId;

	/**
	 * 바뀌지 않는 코드({@code cafe_coffee} …). 앱이 이 코드로 가구 · 무드 · 이펙트를 고른다. 이름은 관리자가 고칠 수 있다.
	 */
	@Column(nullable = false, length = CODE_MAX_LENGTH, updatable = false)
	private String code;

	@Column(nullable = false, length = NAME_MAX_LENGTH)
	private String name;

	/** 대분류 안에서 보여 주는 순서. 1부터이고 명세 00 공통 5의 표 순서와 같다. id 순서와는 다르다. */
	@Column(name = "display_order", nullable = false)
	private short displayOrder;

	/** 지운 시각. 비어 있으면 지우지 않은 관심사다. */
	@Column(name = "deleted_at")
	private Instant deletedAt;

	protected Interest() {
	}

	/** 새 관심사. 그 대분류의 맨 뒤 순서로 붙인다. */
	public static Interest create(Long interestCategoryId, String code, String name, short displayOrder) {
		Interest interest = new Interest();
		interest.interestCategoryId = interestCategoryId;
		interest.code = code;
		interest.name = name;
		interest.displayOrder = displayOrder;
		return interest;
	}

	/** 이름을 고친다. 코드와 순서는 그대로라 고른 사람의 관심사 · 가구는 변하지 않는다. */
	public void rename(String name) {
		this.name = name;
	}

	public String getCode() {
		return code;
	}

	public Long getId() {
		return id;
	}

	public Long getInterestCategoryId() {
		return interestCategoryId;
	}

	public String getName() {
		return name;
	}

	public short getDisplayOrder() {
		return displayOrder;
	}

	public Instant getDeletedAt() {
		return deletedAt;
	}

}
