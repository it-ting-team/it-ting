package com.itting.dashboard.repository;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;

import com.itting.dashboard.domain.WeeklyMetricValue;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * 주간 지표의 집계 결과({@code weekly_metric}). 엔티티를 두지 않고 SQL로 넣고 읽는다.
 */
@Repository
public class WeeklyMetricRepository {

	private final NamedParameterJdbcTemplate jdbc;

	public WeeklyMetricRepository(NamedParameterJdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	/** 그 주의 줄을 통째로 바꾼다. 부르는 쪽의 트랜잭션 안에서 지우고 넣는다. */
	public void replaceWeek(LocalDate weekStart, List<WeeklyMetricValue> values, Instant computedAt) {
		jdbc.update("DELETE FROM weekly_metric WHERE week_start = :week",
				new MapSqlParameterSource("week", weekStart.toString()));
		MapSqlParameterSource[] batch = values.stream()
			.map(v -> new MapSqlParameterSource().addValue("week", weekStart.toString())
				.addValue("metric", v.metric())
				.addValue("dimension", v.dimension())
				.addValue("numerator", v.numerator())
				.addValue("denominator", v.denominator())
				.addValue("value", v.value())
				.addValue("complete", v.complete())
				.addValue("now", LocalDateTime.ofInstant(computedAt, ZoneOffset.UTC)))
			.toArray(MapSqlParameterSource[]::new);
		jdbc.batchUpdate("""
				INSERT INTO weekly_metric (week_start, metric, dimension, numerator, denominator, value, complete, computed_at)
				VALUES (:week, :metric, :dimension, :numerator, :denominator, :value, :complete, :now)
				""", batch);
	}

	/** 그 주부터의 줄. 최근 주부터, 한 주 안에서는 이름순. */
	public List<Row> findSince(LocalDate firstWeek) {
		return jdbc.query("""
				SELECT week_start, metric, dimension, numerator, denominator, value, complete, computed_at
				FROM weekly_metric
				WHERE week_start >= :first
				ORDER BY week_start DESC, metric, dimension
				""", new MapSqlParameterSource("first", firstWeek.toString()), (rs, i) -> new Row(
				LocalDate.parse(rs.getString("week_start")),
				new WeeklyMetricValue(rs.getString("metric"), rs.getString("dimension"),
						(Long) rs.getObject("numerator"), (Long) rs.getObject("denominator"),
						rs.getBigDecimal("value"), rs.getBoolean("complete")),
				rs.getObject("computed_at", LocalDateTime.class).toInstant(ZoneOffset.UTC)));
	}

	public record Row(LocalDate weekStart, WeeklyMetricValue value, Instant computedAt) {
	}

}
