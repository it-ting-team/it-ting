package com.itting.dashboard.repository;

import com.itting.dashboard.dto.AdminDashboardResponse.CampusCount;
import com.itting.dashboard.dto.AdminDashboardResponse.GenerationCount;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * 관리자 현황의 가입자 수. 가입자는 탈퇴하지 않은 계정이고 관리자는 뺀다.
 */
@Repository
public class DashboardQueryRepository {

	private static final String MEMBER = "u.status = 'ACTIVE' AND u.role <> 'ADMIN'";

	private final NamedParameterJdbcTemplate jdbc;

	public DashboardQueryRepository(NamedParameterJdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	public long countUsers() {
		return jdbc.queryForObject("SELECT COUNT(*) FROM `user` u WHERE " + MEMBER, new MapSqlParameterSource(),
				Long.class);
	}

	/** 그 시각부터 가입한 수. */
	public long countUsersCreatedSince(Instant since) {
		return jdbc.queryForObject("SELECT COUNT(*) FROM `user` u WHERE " + MEMBER + " AND u.created_at >= :since",
				new MapSqlParameterSource("since", LocalDateTime.ofInstant(since, ZoneOffset.UTC)), Long.class);
	}

	/** 캠퍼스별 가입자. 사람이 없는 캠퍼스도 0으로 준다. 프로필이 아직 없는(온보딩 중인) 계정은 어디에도 들지 않는다. */
	public List<CampusCount> countByCampus() {
		return jdbc.query("""
				SELECT c.id, c.name, COUNT(u.id) AS user_count
				FROM campus c
				LEFT JOIN campus_floor f ON f.campus_id = c.id
				LEFT JOIN user_profile p ON p.campus_floor_id = f.id
				LEFT JOIN `user` u ON u.id = p.user_id AND %s
				WHERE c.deleted_at IS NULL
				GROUP BY c.id, c.name, c.sort_order
				ORDER BY c.sort_order, c.id
				""".formatted(MEMBER),
				(rs, i) -> new CampusCount(rs.getLong("id"), rs.getString("name"), rs.getLong("user_count")));
	}

	/** 기수별 가입자. 사람이 없는 기수도 0으로 준다. */
	public List<GenerationCount> countByGeneration() {
		return jdbc.query("""
				SELECT g.number, COUNT(u.id) AS user_count
				FROM generation g
				LEFT JOIN user_profile p ON p.generation = g.number
				LEFT JOIN `user` u ON u.id = p.user_id AND %s
				GROUP BY g.number
				ORDER BY g.number DESC
				""".formatted(MEMBER), (rs, i) -> new GenerationCount(rs.getInt("number"), rs.getLong("user_count")));
	}

}
