package com.itting.user.repository;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * 접속한 날({@code user_visit}). 한 계정에 하루 한 줄이다.
 */
@Repository
public class UserVisitRepository {

	private final NamedParameterJdbcTemplate jdbc;

	public UserVisitRepository(NamedParameterJdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	/** 그 날의 줄이 없으면 넣는다. 이미 있으면 아무 일도 하지 않는다. */
	public void saveIfAbsent(long userId, LocalDate visitedOn, Instant now) {
		jdbc.update("""
				INSERT IGNORE INTO user_visit (user_id, visited_on, created_at)
				VALUES (:userId, :visitedOn, :now)
				""", new MapSqlParameterSource("userId", userId).addValue("visitedOn", visitedOn)
			.addValue("now", LocalDateTime.ofInstant(now, ZoneOffset.UTC)));
	}

	/** 그 기간(양 끝 포함)에 하루라도 접속한 계정 수. 관리자는 뺀다. */
	public long countVisitors(LocalDate from, LocalDate to) {
		return jdbc.queryForObject("""
				SELECT COUNT(DISTINCT v.user_id)
				FROM user_visit v
				JOIN `user` u ON u.id = v.user_id
				WHERE v.visited_on BETWEEN :from AND :to
				  AND u.role <> 'ADMIN'
				""", new MapSqlParameterSource("from", from).addValue("to", to), Long.class);
	}

}
