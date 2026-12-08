package com.itting.generation.domain;

import java.time.Instant;

import com.itting.global.entity.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * 기수({@code generation}). 관리자 화면에서 더하고, SSAFY 인증을 켜고 끈다. 지우지 않는다.
 */
@Entity
@Table(name = "generation")
public class Generation extends BaseTimeEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	/** 기수(15). */
	@Column(nullable = false)
	private int number;

	/** SSAFY 인증을 켠 시각. 비어 있으면 꺼져 있어 이 기수로는 가입할 수 없다. */
	@Column(name = "verification_enabled_at")
	private Instant verificationEnabledAt;

	protected Generation() {
	}

	/** 새 기수. SSAFY 인증은 꺼진 상태로 만든다(웹후크를 등록한 뒤에 켠다). */
	public static Generation create(int number) {
		Generation generation = new Generation();
		generation.number = number;
		return generation;
	}

	/** 이미 켜져 있으면 켠 시각을 그대로 둔다. */
	public void enableVerification(Instant now) {
		if (verificationEnabledAt == null) {
			verificationEnabledAt = now;
		}
	}

	public void disableVerification() {
		verificationEnabledAt = null;
	}

	public boolean isVerificationEnabled() {
		return verificationEnabledAt != null;
	}

	public Long getId() {
		return id;
	}

	public int getNumber() {
		return number;
	}

}
