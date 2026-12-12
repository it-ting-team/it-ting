package com.itting.burrow.domain;

import com.itting.global.entity.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * 사람의 땅굴({@code burrow}). 온보딩을 확정할 때 만들고, 한 계정에 하나다.
 * 방 안의 가구와 색은 저장하지 않고 주인의 관심사로 그린다. 주인이 직접 고른 벽지만 코드로 저장한다(KAN-161).
 * 들판에서의 자리는 {@link BurrowEntrance}에 있다.
 */
@Entity
@Table(name = "burrow")
public class Burrow extends BaseTimeEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "user_id", nullable = false, updatable = false)
	private Long userId;

	/** 주인이 고른 벽지의 코드. 고르지 않았으면 null이고, 프론트엔드가 대표 관심사로 그린다. */
	@Column(name = "wallpaper", length = 30)
	private String wallpaper;

	protected Burrow() {
	}

	public static Burrow create(Long userId) {
		Burrow burrow = new Burrow();
		burrow.userId = userId;
		return burrow;
	}

	public Long getId() {
		return id;
	}

	public Long getUserId() {
		return userId;
	}

	public String getWallpaper() {
		return wallpaper;
	}

	/** 벽지를 바꾼다. null이면 고른 값을 비워 "자동"(대표 관심사를 따름)으로 되돌린다. */
	public void changeWallpaper(String wallpaper) {
		this.wallpaper = wallpaper;
	}

}
