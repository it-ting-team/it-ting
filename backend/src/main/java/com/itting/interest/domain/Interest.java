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
 * 이름은 대분류가 달라도 겹치지 않는다.
 */
@Entity
@Table(name = "interest")
public class Interest extends BaseTimeEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "interest_category_id", nullable = false)
	private Long interestCategoryId;

	@Column(nullable = false, length = 30)
	private String name;

	/** 대분류 안에서 보여 주는 순서. 1부터이고 명세 00 공통 5의 표 순서와 같다. id 순서와는 다르다. */
	@Column(name = "display_order", nullable = false)
	private short displayOrder;

	/** 지운 시각. 비어 있으면 지우지 않은 관심사다. */
	@Column(name = "deleted_at")
	private Instant deletedAt;

	protected Interest() {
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
