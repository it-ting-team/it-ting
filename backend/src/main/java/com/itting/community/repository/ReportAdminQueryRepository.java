package com.itting.community.repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import com.itting.community.domain.ReportActionType;
import com.itting.community.domain.ReportReason;
import com.itting.community.domain.ReportStatus;
import com.itting.community.domain.ReportTargetState;
import com.itting.community.domain.ReportTargetStatus;
import com.itting.community.domain.ReportTargetType;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * 관리자의 신고 처리 화면이 읽는 것. 신고를 대상별로 묶고, 대상의 지금 모습과 처리 기록을 읽는다.
 * 방명록 글과 사용자는 다른 영역의 테이블이지만 읽기만 한다.
 */
@Repository
public class ReportAdminQueryRepository {

	private final NamedParameterJdbcTemplate jdbc;

	public ReportAdminQueryRepository(NamedParameterJdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	/** 신고 대상을 가리키는 값. */
	public record TargetKey(ReportTargetType targetType, long targetId) {
	}

	/**
	 * 대상의 지금 모습.
	 *
	 * @param ownerId 쓴 사람(사용자 신고면 그 사용자). 행이 없어 알 수 없으면 null
	 * @param postId 글이면 그 글, 댓글이면 달린 글
	 */
	public record TargetSnapshot(ReportTargetState state, Long ownerId, Long postId, String title, String content) {

		static final TargetSnapshot GONE = new TargetSnapshot(ReportTargetState.DELETED, null, null, null, null);

	}

	/**
	 * 신고 한 건과 그 신고를 닫은 기록.
	 *
	 * @param reporterId 신고한 사람. 탈퇴해도 남는다
	 * @param actionId 닫은 기록의 id. 아직 닫지 않았으면 null이고 뒤의 값도 모두 null이다
	 * @param actionOwnerId 닫을 때 적어 둔, 대상을 쓴 사람
	 */
	public record ReportRow(long id, long reporterId, ReportReason reason, String detail, Integer targetVersion,
			ReportStatus status, Instant createdAt, Long actionId, ReportActionType actionType, String actionReason,
			Long actionAdminId, Instant actionAt, Long actionOwnerId) {
	}

	/** 복구 기록. */
	public record RestoreRow(long id, long adminId, String reason, Instant createdAt, Long restoredThroughReportId,
			Long ownerId) {
	}

	/** 글 · 댓글의 버전. 댓글이면 {@code title}이 null이다. */
	public record VersionRow(int version, String title, String content, Instant createdAt) {
	}

	/**
	 * 한 페이지의 대상. {@code OPEN}은 닫지 않은 신고가 있는 대상을 최근에 신고받은 것부터, {@code CLOSED}는 신고를 모두 닫은
	 * 대상을 최근에 닫은 것부터 준다.
	 *
	 * @param ownerId null이 아니면 그 사람이 쓴 대상과 그 사람을 신고한 것만 준다
	 */
	public List<TargetKey> findTargets(ReportTargetStatus status, Long ownerId, int size, long offset) {
		String sql = "SELECT r.target_type, r.target_id FROM report r WHERE " + ownedBy(ownerId)
				+ " GROUP BY r.target_type, r.target_id " + (status == ReportTargetStatus.OPEN ? """
						HAVING SUM(r.status = 'RECEIVED') > 0
						ORDER BY MAX(CASE WHEN r.status = 'RECEIVED' THEN r.id END) DESC
						""" : """
						HAVING SUM(r.status = 'RECEIVED') = 0
						ORDER BY MAX(r.updated_at) DESC, MAX(r.id) DESC
						""") + " LIMIT :size OFFSET :offset";
		MapSqlParameterSource params = new MapSqlParameterSource("size", size).addValue("offset", offset)
				.addValue("ownerId", ownerId);
		return jdbc.query(sql, params,
				(rs, rowNum) -> new TargetKey(ReportTargetType.valueOf(rs.getString("target_type")),
						rs.getLong("target_id")));
	}

	public long countTargets(ReportTargetStatus status, Long ownerId) {
		String sql = "SELECT COUNT(*) FROM (SELECT 1 FROM report r WHERE " + ownedBy(ownerId)
				+ " GROUP BY r.target_type, r.target_id HAVING SUM(r.status = 'RECEIVED') "
				+ (status == ReportTargetStatus.OPEN ? "> 0" : "= 0") + ") t";
		return jdbc.queryForObject(sql, new MapSqlParameterSource("ownerId", ownerId), Long.class);
	}

	/**
	 * 그 사람이 쓴 대상이거나 그 사람을 신고한 것인지를 가리는 조건. 지운 방명록 글은 행이 없어 처리할 때 적어 둔 작성자로 찾는다.
	 * 값은 모두 바인딩하고, 여기서는 정해진 SQL 조각만 고른다.
	 */
	private static String ownedBy(Long ownerId) {
		return ownerId == null ? "1 = 1" : """
				((r.target_type = 'MEMBER' AND r.target_id = :ownerId)
				 OR (r.target_type = 'POST' AND r.target_id IN (SELECT id FROM post WHERE author_id = :ownerId))
				 OR (r.target_type = 'COMMENT' AND r.target_id IN (SELECT id FROM comment WHERE author_id = :ownerId))
				 OR (r.target_type = 'GUESTBOOK'
				     AND (r.target_id IN (SELECT id FROM guestbook_entry WHERE author_id = :ownerId)
				          OR r.id IN (SELECT report_id FROM report_action WHERE target_owner_id = :ownerId))))
				""";
	}

	/** 대상이 받은 신고를 접수한 순서로. 닫은 신고에는 닫은 기록이 붙는다. */
	public List<ReportRow> findReports(TargetKey key) {
		return jdbc.query("""
				SELECT r.id, r.reporter_id, r.reason, r.detail, r.target_version, r.status, r.created_at,
				       a.id AS action_id, a.action_type, a.reason AS action_reason, a.admin_id AS action_admin_id,
				       a.created_at AS action_at, a.target_owner_id AS action_owner_id
				FROM report r
				LEFT JOIN report_action a ON a.report_id = r.id
				WHERE r.target_type = :targetType AND r.target_id = :targetId
				ORDER BY r.id
				""", params(key), (rs, rowNum) -> {
			Long actionId = nullableLong(rs, "action_id");
			return new ReportRow(rs.getLong("id"), rs.getLong("reporter_id"),
					ReportReason.valueOf(rs.getString("reason")), rs.getString("detail"),
					(Integer) rs.getObject("target_version"),
					ReportStatus.valueOf(rs.getString("status")), instant(rs, "created_at"), actionId,
					actionId == null ? null : ReportActionType.valueOf(rs.getString("action_type")),
					rs.getString("action_reason"), nullableLong(rs, "action_admin_id"),
					actionId == null ? null : instant(rs, "action_at"), nullableLong(rs, "action_owner_id"));
		});
	}

	/** 대상을 복구한 기록을 오래된 것부터. */
	public List<RestoreRow> findRestores(TargetKey key) {
		return jdbc.query("""
				SELECT id, admin_id, reason, created_at, restored_through_report_id, target_owner_id
				FROM report_action
				WHERE action_type = 'TARGET_RESTORED' AND target_type = :targetType AND target_id = :targetId
				ORDER BY id
				""", params(key), (rs, rowNum) -> new RestoreRow(rs.getLong("id"), rs.getLong("admin_id"),
				rs.getString("reason"), instant(rs, "created_at"), nullableLong(rs, "restored_through_report_id"),
				nullableLong(rs, "target_owner_id")));
	}

	/** 대상의 지금 모습. 행이 없으면(지운 방명록 글) {@code DELETED}이고 나머지는 비어 있다. */
	public TargetSnapshot findSnapshot(TargetKey key) {
		Map<String, Object> id = Map.of("id", key.targetId());
		List<TargetSnapshot> found = switch (key.targetType()) {
			case POST -> jdbc.query("""
					SELECT p.status, p.author_id, p.id AS post_id, v.title, v.content
					FROM post p
					JOIN post_version v ON v.post_id = p.id
					    AND v.version = (SELECT MAX(version) FROM post_version WHERE post_id = p.id)
					WHERE p.id = :id
					""", id, (rs, rowNum) -> new TargetSnapshot(ReportTargetState.valueOf(rs.getString("status")),
					rs.getLong("author_id"), rs.getLong("post_id"), rs.getString("title"), rs.getString("content")));
			case COMMENT -> jdbc.query("""
					SELECT c.status, c.author_id, c.post_id, v.content
					FROM comment c
					JOIN comment_version v ON v.comment_id = c.id
					    AND v.version = (SELECT MAX(version) FROM comment_version WHERE comment_id = c.id)
					WHERE c.id = :id
					""", id, (rs, rowNum) -> new TargetSnapshot(ReportTargetState.valueOf(rs.getString("status")),
					rs.getLong("author_id"), rs.getLong("post_id"), null, rs.getString("content")));
			case GUESTBOOK -> jdbc.query("""
					SELECT status, author_id, content FROM guestbook_entry WHERE id = :id
					""", id, (rs, rowNum) -> new TargetSnapshot(ReportTargetState.valueOf(rs.getString("status")),
					rs.getLong("author_id"), null, null, rs.getString("content")));
			case MEMBER -> jdbc.query("SELECT id FROM `user` WHERE id = :id", id,
					(rs, rowNum) -> new TargetSnapshot(ReportTargetState.PUBLIC, rs.getLong("id"), null, null, null));
		};
		return found.stream().findFirst().orElse(TargetSnapshot.GONE);
	}

	/** 글 · 댓글의 버전을 번호 순으로. 그 밖의 대상은 비어 있다. */
	public List<VersionRow> findVersions(TargetKey key) {
		Map<String, Object> id = Map.of("id", key.targetId());
		return switch (key.targetType()) {
			case POST -> jdbc.query("""
					SELECT version, title, content, created_at FROM post_version WHERE post_id = :id ORDER BY version
					""", id, (rs, rowNum) -> new VersionRow(rs.getInt("version"), rs.getString("title"),
					rs.getString("content"), instant(rs, "created_at")));
			case COMMENT -> jdbc.query("""
					SELECT version, content, created_at FROM comment_version WHERE comment_id = :id ORDER BY version
					""", id, (rs, rowNum) -> new VersionRow(rs.getInt("version"), null, rs.getString("content"),
					instant(rs, "created_at")));
			case GUESTBOOK, MEMBER -> List.of();
		};
	}

	/** 이 사람의 글 · 댓글 · 방명록 글 가운데 신고로 삭제된 대상의 수. */
	public int countActionedTargets(long ownerId) {
		return jdbc.queryForObject("""
				SELECT COUNT(DISTINCT r.target_type, r.target_id)
				FROM report_action a
				JOIN report r ON r.id = a.report_id
				WHERE a.action_type = 'REPORT_ACTIONED' AND a.target_owner_id = :ownerId
				""", Map.of("ownerId", ownerId), Integer.class);
	}

	/** 이 사람이 정지된 횟수. 해제한 정지도 센다. */
	public int countSuspensions(long userId) {
		return jdbc.queryForObject("SELECT COUNT(*) FROM user_suspension WHERE user_id = :userId",
				Map.of("userId", userId), Integer.class);
	}

	/** 닉네임. 탈퇴해 프로필이 없으면 비어 있다. */
	public Optional<String> findNickname(long userId) {
		return jdbc.queryForList("SELECT nickname FROM user_profile WHERE user_id = :userId",
				Map.of("userId", userId), String.class).stream().findFirst();
	}

	private static Map<String, Object> params(TargetKey key) {
		return Map.of("targetType", key.targetType().name(), "targetId", key.targetId());
	}

	private static Long nullableLong(ResultSet rs, String column) throws SQLException {
		long value = rs.getLong(column);
		return rs.wasNull() ? null : value;
	}

	private static Instant instant(ResultSet rs, String column) throws SQLException {
		return rs.getObject(column, LocalDateTime.class).toInstant(ZoneOffset.UTC);
	}

}
