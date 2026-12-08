package com.itting.activity.repository;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;

import com.itting.activity.domain.ActivityEventName;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * 행동 기록({@code activity_event}). 엔티티를 두지 않고 SQL로 넣고 지운다.
 */
@Repository
public class ActivityEventRepository {

	public static final String SERVER = "SERVER";

	public static final String CLIENT = "CLIENT";

	private static final String INSERT = """
			INSERT INTO activity_event (name, source, user_id, visit_id, target, subject_id, created_at)
			VALUES (:name, :source, :userId, :visitId, :target, :subjectId, :now)
			""";

	private final NamedParameterJdbcTemplate jdbc;

	public ActivityEventRepository(NamedParameterJdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	public void save(ActivityEventName name, String source, Long userId, String visitId, String target,
			Long subjectId, Instant now) {
		jdbc.update(INSERT, params(name, source, userId, visitId, target, subjectId, now));
	}

	/** 한 번에 여러 줄을 넣는다. */
	public void saveAll(List<Row> rows, String source, Long userId, String visitId, Instant now) {
		MapSqlParameterSource[] batch = rows.stream()
			.map(row -> params(row.name(), source, userId, visitId, row.target(), null, now))
			.toArray(MapSqlParameterSource[]::new);
		jdbc.batchUpdate(INSERT, batch);
	}

	/**
	 * 그 시각보다 먼저 생긴 줄을 {@code limit}줄까지 지운다.
	 *
	 * @return 지운 줄 수
	 */
	public int deleteCreatedBefore(Instant before, int limit) {
		return jdbc.update("""
				DELETE FROM activity_event
				WHERE created_at < :before
				ORDER BY created_at
				LIMIT :limit
				""", new MapSqlParameterSource("before", utc(before)).addValue("limit", limit));
	}

	private static MapSqlParameterSource params(ActivityEventName name, String source, Long userId, String visitId,
			String target, Long subjectId, Instant now) {
		return new MapSqlParameterSource("name", name.name()).addValue("source", source)
			.addValue("userId", userId)
			.addValue("visitId", visitId)
			.addValue("target", target)
			.addValue("subjectId", subjectId)
			.addValue("now", utc(now));
	}

	private static LocalDateTime utc(Instant instant) {
		return LocalDateTime.ofInstant(instant, ZoneOffset.UTC);
	}

	public record Row(ActivityEventName name, String target) {
	}

}
