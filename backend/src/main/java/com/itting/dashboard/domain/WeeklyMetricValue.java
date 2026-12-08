package com.itting.dashboard.domain;

import java.math.BigDecimal;

/**
 * 한 주의 지표 하나({@code weekly_metric}의 한 줄).
 *
 * @param metric 지표의 이름. 예: {@code active_users}
 * @param dimension 같은 지표를 나누는 값. 버튼 지표는 버튼의 이름이다. 없으면 빈 글
 * @param numerator 수, 또는 비율의 분자. 없으면 null
 * @param denominator 비율의 분모. 비율이 아니면 null
 * @param value 평균이나 중앙값 같은 소수. 없으면 null
 * @param complete 관찰 기간이 끝났으면 true. false면 아직 바뀔 수 있는 숫자다(집계 중)
 */
public record WeeklyMetricValue(String metric, String dimension, Long numerator, Long denominator, BigDecimal value,
		boolean complete) {

	public static WeeklyMetricValue count(String metric, long count, boolean complete) {
		return new WeeklyMetricValue(metric, "", count, null, null, complete);
	}

	public static WeeklyMetricValue ratio(String metric, long numerator, long denominator, boolean complete) {
		return new WeeklyMetricValue(metric, "", numerator, denominator, null, complete);
	}

}
