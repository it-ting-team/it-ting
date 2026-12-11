package com.itting.burrow.repository;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * 땅굴에 다녀간 날({@code burrow_visit}). 한 사람이 한 땅굴에 하루 한 줄이다.
 *
 * <p>누가 다녀갔는지는 밖으로 내보내지 않으므로, 줄을 읽어 돌려주는 메서드를 두지 않는다. 수만 센다.
 */
@Repository
public class BurrowVisitRepository {

	private final NamedParameterJdbcTemplate jdbc;

	public BurrowVisitRepository(NamedParameterJdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	/** 그 날의 줄이 없으면 넣는다. 이미 있으면 아무 일도 하지 않는다(동시에 불러도 한 줄). */
	public void saveIfAbsent(long burrowId, long visitorUserId, LocalDate visitedOn, Instant now) {
		jdbc.update("""
				INSERT IGNORE INTO burrow_visit (burrow_id, visited_on, visitor_user_id, created_at)
				VALUES (:burrowId, :visitedOn, :visitorUserId, :now)
				""", new MapSqlParameterSource("burrowId", burrowId).addValue("visitedOn", visitedOn)
			.addValue("visitorUserId", visitorUserId)
			.addValue("now", LocalDateTime.ofInstant(now, ZoneOffset.UTC)));
	}

	/** 그 날 이 땅굴에 다녀간 사람 수. */
	public long countVisitors(long burrowId, LocalDate visitedOn) {
		return jdbc.queryForObject("""
				SELECT COUNT(*) FROM burrow_visit
				WHERE burrow_id = :burrowId AND visited_on = :visitedOn
				""", new MapSqlParameterSource("burrowId", burrowId).addValue("visitedOn", visitedOn), Long.class);
	}

	/** 이 사람이 다녀간 줄을 모두 지운다(회원 탈퇴). */
	public int deleteByVisitor(long visitorUserId) {
		return jdbc.update("DELETE FROM burrow_visit WHERE visitor_user_id = :visitorUserId",
				new MapSqlParameterSource("visitorUserId", visitorUserId));
	}

	/** 이 땅굴이 받은 줄을 모두 지운다(회원 탈퇴. 땅굴을 지우기 전에). */
	public int deleteByBurrow(long burrowId) {
		return jdbc.update("DELETE FROM burrow_visit WHERE burrow_id = :burrowId",
				new MapSqlParameterSource("burrowId", burrowId));
	}

	/**
	 * 그 날짜보다 앞선 줄을 {@code limit}줄까지 지운다(보관 기간이 지난 기록).
	 *
	 * @return 지운 줄 수
	 */
	public int deleteVisitedBefore(LocalDate before, int limit) {
		return jdbc.update("""
				DELETE FROM burrow_visit
				WHERE visited_on < :before
				ORDER BY visited_on
				LIMIT :limit
				""", new MapSqlParameterSource("before", before).addValue("limit", limit));
	}

}
