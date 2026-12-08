package com.itting.term.domain;

import java.time.Instant;

import com.itting.global.entity.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * 학기({@code term}). 연도와 상 · 하반기로 나눈다. 관리자가 관리자 화면에서 다음 학기를 연다.
 * 이번 학기는 열린 학기 가운데 {@code opened_at}이 가장 최근인 것이다.
 */
@Entity
@Table(name = "term")
public class Term extends BaseTimeEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false)
	private short year;

	/** 1은 상반기, 2는 하반기. */
	@Column(nullable = false)
	private byte half;

	/** 들판을 연 시각. 이 시각이 지나야 학기 목록에 나온다. */
	@Column(name = "opened_at", nullable = false)
	private Instant openedAt;

	protected Term() {
	}

	/** 새 학기. {@code openedAt}부터 이번 학기가 된다. */
	public static Term open(int year, int half, Instant openedAt) {
		Term term = new Term();
		term.year = (short) year;
		term.half = (byte) half;
		term.openedAt = openedAt;
		return term;
	}

	public Long getId() {
		return id;
	}

	public int getYear() {
		return year;
	}

	public int getHalf() {
		return half;
	}

	public Instant getOpenedAt() {
		return openedAt;
	}

}
