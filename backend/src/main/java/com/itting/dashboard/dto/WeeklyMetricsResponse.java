package com.itting.dashboard.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * {@code GET /api/v1/admin/weekly-metrics}의 응답.
 *
 * @param weeks 보여 줄 주의 월요일(한국 날짜). 이번 주부터 지난 주 순서
 * @param computedAt 마지막으로 집계한 시각. 한 번도 집계하지 않았으면 null
 * @param items 지표. 집계한 적 없는 주의 줄은 없다
 */
public record WeeklyMetricsResponse(List<LocalDate> weeks, Instant computedAt, List<Item> items) {

	/**
	 * @param weekStart 그 주의 월요일
	 * @param metric 지표의 이름
	 * @param dimension 같은 지표를 나누는 값(버튼의 이름). 없으면 빈 글
	 * @param numerator 수, 또는 비율의 분자
	 * @param denominator 비율의 분모. 비율이 아니면 null
	 * @param value 평균 · 중앙값 · 횟수 같은 곁들이는 숫자. 없으면 null
	 * @param complete 관찰 기간이 끝났는지. false면 아직 바뀔 수 있다
	 */
	public record Item(LocalDate weekStart, String metric, String dimension, Long numerator, Long denominator,
			BigDecimal value, boolean complete) {
	}

}
