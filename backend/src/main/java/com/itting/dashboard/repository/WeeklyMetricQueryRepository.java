package com.itting.dashboard.repository;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

import com.itting.dashboard.domain.WeeklyMetricValue;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * 한 주의 지표를 센다({@code docs/infra/monitoring-metrics.md}). 읽기만 한다.
 *
 * <ul>
 * <li>한 주는 한국 시간 월요일 00:00부터 다음 월요일 00:00 전까지다.</li>
 * <li>관리자 계정이 한 일은 세지 않는다. 행동 기록은 계정이 붙은 줄이 관리자의 것이면 빼고, 대화 · 모임 · 글은 관리자가 낀 것을 뺀다.
 * 로그인하기 전의 줄(계정이 없는 줄)은 누구인지 몰라 빼지 못한다.</li>
 * <li>관찰 기간이 끝나지 않은 지표는 {@code complete = false}로 준다(예: 7일 안의 재방문은 그 주가 끝나고 7일이 더 지나야 한다).</li>
 * </ul>
 */
@Repository
public class WeeklyMetricQueryRepository {

	public static final ZoneId ZONE = ZoneId.of("Asia/Seoul");

	private static final String MEMBER = "u.role <> 'ADMIN'";

	/** 그 주의 행동 기록. 관리자 계정이 남긴 줄은 뺀다(계정이 없는 줄은 남는다). */
	private static final String EVENT_RANGE = "e.created_at >= :from AND e.created_at < :to AND "
			+ notAdmin("e.user_id");

	private final NamedParameterJdbcTemplate jdbc;

	public WeeklyMetricQueryRepository(NamedParameterJdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	/**
	 * @param weekStart 그 주의 월요일(한국 날짜)
	 * @param now 지금. 아직 끝나지 않은 주와 관찰 기간을 가른다
	 */
	public List<WeeklyMetricValue> calculate(LocalDate weekStart, Instant now) {
		Instant from = weekStart.atStartOfDay(ZONE).toInstant();
		Instant to = from.plus(7, ChronoUnit.DAYS);
		LocalDate today = LocalDate.ofInstant(now, ZONE);
		LocalDate lastDay = weekStart.plusDays(6);
		boolean weekDone = !now.isBefore(to);
		MapSqlParameterSource p = new MapSqlParameterSource().addValue("from", utc(from))
			.addValue("to", utc(to))
			.addValue("now", utc(now))
			.addValue("asOf", utc(now.isBefore(to) ? now : to))
			.addValue("d0", weekStart.toString())
			.addValue("d7", weekStart.plusDays(7).toString())
			.addValue("p0", weekStart.minusDays(7).toString());
		List<WeeklyMetricValue> out = new ArrayList<>();

		activeUsers(out, p, weekStart, today, weekDone);
		revisit(out, p, weekStart, today);
		funnel(out, p, weekDone);
		buttons(out, p, weekDone);
		features(out, p, weekDone);
		health(out, p, now, to, weekDone);
		return out;
	}

	// ── 활성 사용자와 가입 ──

	private void activeUsers(List<WeeklyMetricValue> out, MapSqlParameterSource p, LocalDate weekStart, LocalDate today,
			boolean weekDone) {
		String visits = "FROM user_visit v JOIN `user` u ON u.id = v.user_id AND " + MEMBER;
		String inWeek = " WHERE v.visited_on >= :d0 AND v.visited_on < :d7";
		out.add(WeeklyMetricValue.count("active_users", count("SELECT COUNT(DISTINCT v.user_id) " + visits + inWeek, p),
				weekDone));

		// 하루 평균 활성 사용자: 사람 · 날 수를 지난 날 수로 나눈다. 아직 끝나지 않은 주는 오늘까지로 나눈다.
		long personDays = count("SELECT COUNT(*) " + visits + inWeek, p);
		long elapsed = Math.max(1, Math.min(7, ChronoUnit.DAYS.between(weekStart, today) + 1));
		out.add(new WeeklyMetricValue("dau_avg", "", personDays, null,
				BigDecimal.valueOf(personDays).divide(BigDecimal.valueOf(elapsed), 2, RoundingMode.HALF_UP), weekDone));

		// 최근 30일 활성 사용자: 그 주의 마지막 날(끝나지 않았으면 오늘)까지 30일. 수집한 지 30일이 안 됐으면 집계 중이다.
		LocalDate mauTo = today.isBefore(weekStart.plusDays(6)) ? today : weekStart.plusDays(6);
		MapSqlParameterSource mau = new MapSqlParameterSource().addValue("mauFrom", mauTo.minusDays(30).toString())
			.addValue("mauTo", mauTo.toString());
		String first = jdbc.queryForObject("SELECT MIN(visited_on) FROM user_visit", new MapSqlParameterSource(),
				String.class);
		boolean observed = first != null && !LocalDate.parse(first).isAfter(mauTo.minusDays(29));
		out.add(WeeklyMetricValue.count("mau",
				count("SELECT COUNT(DISTINCT v.user_id) " + visits
						+ " WHERE v.visited_on > :mauFrom AND v.visited_on <= :mauTo", mau),
				weekDone && observed));

		String signedUp = "FROM `user` u WHERE " + MEMBER + " AND u.created_at >= :from AND u.created_at < :to";
		long signups = count("SELECT COUNT(*) " + signedUp, p);
		out.add(WeeklyMetricValue.count("signups", signups, weekDone));
		// 가입한 뒤 7일 안에 온보딩을 마친 계정. 그 주에 가입한 마지막 계정의 7일이 지나야 끝난다.
		out.add(WeeklyMetricValue.ratio("onboarded_7d",
				count("SELECT COUNT(*) " + signedUp
						+ " AND u.onboarded_at IS NOT NULL AND u.onboarded_at < u.created_at + INTERVAL 7 DAY", p),
				signups, !today.isBefore(weekStart.plusDays(14))));

		long[] days = row("""
				SELECT COALESCE(SUM(c = 1), 0), COALESCE(SUM(c BETWEEN 2 AND 3), 0), COALESCE(SUM(c >= 4), 0)
				FROM (SELECT COUNT(*) AS c %s %s GROUP BY v.user_id) t
				""".formatted(visits, inWeek), p, 3);
		out.add(WeeklyMetricValue.count("usage_days_1", days[0], weekDone));
		out.add(WeeklyMetricValue.count("usage_days_2_3", days[1], weekDone));
		out.add(WeeklyMetricValue.count("usage_days_4plus", days[2], weekDone));

		// 그 주 활성 계정의 구성: 처음 온 계정, 지난주에도 온 계정, 쉬었다 돌아온 계정.
		long[] mix = row("""
				SELECT COALESCE(SUM(first_on >= :d0), 0), COALESCE(SUM(first_on < :d0 AND prev > 0), 0),
				       COALESCE(SUM(first_on < :d0 AND prev = 0), 0)
				FROM (SELECT MIN(v.visited_on) AS first_on,
				             SUM(v.visited_on >= :p0 AND v.visited_on < :d0) AS prev,
				             SUM(v.visited_on >= :d0) AS cur
				      %s WHERE v.visited_on < :d7 GROUP BY v.user_id HAVING cur > 0) t
				""".formatted(visits), p, 3);
		out.add(WeeklyMetricValue.count("active_new", mix[0], weekDone));
		out.add(WeeklyMetricValue.count("active_returning", mix[1], weekDone));
		out.add(WeeklyMetricValue.count("active_resurrected", mix[2], weekDone));

		out.add(WeeklyMetricValue.count("withdrawals",
				count("SELECT COUNT(*) FROM user_withdrawal w WHERE w.created_at >= :from AND w.created_at < :to", p),
				weekDone));
	}

	// ── 첫 재방문과 주차별 잔존 ──

	private void revisit(List<WeeklyMetricValue> out, MapSqlParameterSource p, LocalDate weekStart, LocalDate today) {
		// 그 주에 처음 온 계정이 다른 날 처음 다시 오기까지 걸린 일수. 마지막 날에 처음 온 계정의 7일이 지나야 끝난다.
		long[] gaps = row("""
				SELECT COUNT(*), COALESCE(SUM(gap = 1), 0), COALESCE(SUM(gap BETWEEN 2 AND 3), 0),
				       COALESCE(SUM(gap BETWEEN 4 AND 7), 0), COALESCE(SUM(gap IS NULL OR gap > 7), 0)
				FROM (SELECT (SELECT DATEDIFF(MIN(v2.visited_on), f.first_on) FROM user_visit v2
				              WHERE v2.user_id = f.user_id AND v2.visited_on > f.first_on) AS gap
				      FROM (SELECT v.user_id, MIN(v.visited_on) AS first_on
				            FROM user_visit v JOIN `user` u ON u.id = v.user_id AND %s
				            GROUP BY v.user_id HAVING first_on >= :d0 AND first_on < :d7) f) t
				""".formatted(MEMBER), p, 5);
		boolean observed = today.isAfter(weekStart.plusDays(13));
		out.add(WeeklyMetricValue.ratio("revisit_d1", gaps[1], gaps[0], observed));
		out.add(WeeklyMetricValue.ratio("revisit_d2_3", gaps[2], gaps[0], observed));
		out.add(WeeklyMetricValue.ratio("revisit_d4_7", gaps[3], gaps[0], observed));
		out.add(WeeklyMetricValue.ratio("revisit_none", gaps[4], gaps[0], observed));

		// 그 주에 가입한 계정이 가입 뒤 2 · 3 · 4주차에 한 번이라도 왔는가.
		long cohort = count("SELECT COUNT(*) FROM `user` u WHERE " + MEMBER
				+ " AND u.created_at >= :from AND u.created_at < :to", p);
		for (int week = 2; week <= 4; week++) {
			LocalDate start = weekStart.plusDays(7L * (week - 1));
			MapSqlParameterSource q = new MapSqlParameterSource().addValues(p.getValues())
				.addValue("w0", start.toString())
				.addValue("w7", start.plusDays(7).toString());
			long came = count("""
					SELECT COUNT(*) FROM `user` u
					WHERE %s AND u.created_at >= :from AND u.created_at < :to
					  AND EXISTS (SELECT 1 FROM user_visit v
					              WHERE v.user_id = u.id AND v.visited_on >= :w0 AND v.visited_on < :w7)
					""".formatted(MEMBER), q);
			out.add(WeeklyMetricValue.ratio("retention_w" + week, came, cohort, !today.isBefore(start.plusDays(7))));
		}
	}

	// ── 로그인 · 가입 단계 ──

	private void funnel(List<WeeklyMetricValue> out, MapSqlParameterSource p, boolean weekDone) {
		out.add(WeeklyMetricValue.count("login_view", visits(p, "e.name = 'SCREEN_VIEW' AND e.target = '/login'"),
				weekDone));
		out.add(WeeklyMetricValue.count("login_attempt",
				visits(p, "e.name IN ('LOGIN_SUCCESS', 'LOGIN_FAILURE')"), weekDone));
		out.add(WeeklyMetricValue.count("login_success", visits(p, "e.name = 'LOGIN_SUCCESS'"), weekDone));
		out.add(WeeklyMetricValue.count("signup_view", visits(p, "e.name = 'SCREEN_VIEW' AND e.target = '/signup'"),
				weekDone));
		out.add(WeeklyMetricValue.count("email_code_sent", visits(p, "e.name = 'EMAIL_CODE_SENT'"), weekDone));
		out.add(WeeklyMetricValue.count("email_code_verified", visits(p, "e.name = 'EMAIL_CODE_VERIFIED'"),
				weekDone));
		out.add(WeeklyMetricValue.count("ssafy_code_sent", visits(p, "e.name = 'SSAFY_CODE_SENT'"), weekDone));
		out.add(WeeklyMetricValue.count("ssafy_code_verified", visits(p, "e.name = 'SSAFY_CODE_VERIFIED'"),
				weekDone));
		out.add(WeeklyMetricValue.count("signup_completed", events(p, "e.name = 'SIGNUP_COMPLETED'"), weekDone));
		// 재전송: 한 방문 흐름에서 같은 종류의 코드를 두 번째부터 보낸 수.
		out.add(WeeklyMetricValue.count("code_resent", count("""
				SELECT COALESCE(SUM(c - 1), 0)
				FROM (SELECT COUNT(*) AS c FROM activity_event e
				      WHERE e.name IN ('EMAIL_CODE_SENT', 'SSAFY_CODE_SENT') AND e.visit_id IS NOT NULL AND %s
				      GROUP BY e.visit_id, e.name) t
				""".formatted(EVENT_RANGE), p), weekDone));
		out.add(WeeklyMetricValue.count("code_mismatch",
				events(p, "e.name IN ('EMAIL_CODE_MISMATCH', 'SSAFY_CODE_MISMATCH')"), weekDone));
		out.add(WeeklyMetricValue.count("code_expired",
				events(p, "e.name IN ('EMAIL_CODE_EXPIRED', 'SSAFY_CODE_EXPIRED')"), weekDone));
		out.add(WeeklyMetricValue.count("mail_sent", events(p, "e.name = 'MAIL_SENT'"), weekDone));
		// 하루에 가장 많이 보낸 날의 수(한국 날짜). Gmail의 하루 한도 500통과 견준다.
		out.add(WeeklyMetricValue.count("mail_sent_day_max", count("""
				SELECT COALESCE(MAX(c), 0)
				FROM (SELECT COUNT(*) AS c FROM activity_event e WHERE e.name = 'MAIL_SENT' AND %s
				      GROUP BY DATE(e.created_at + INTERVAL 9 HOUR)) t
				""".formatted(EVENT_RANGE), p), weekDone));
	}

	// ── 버튼 · 카드의 노출과 클릭 ──

	private void buttons(List<WeeklyMetricValue> out, MapSqlParameterSource p, boolean weekDone) {
		out.addAll(jdbc.query("""
				SELECT e.target,
				       COUNT(DISTINCT CASE WHEN e.name = 'IMPRESSION' THEN e.visit_id END) AS seen,
				       COUNT(DISTINCT CASE WHEN e.name = 'CLICK' THEN e.visit_id END) AS clicked,
				       COALESCE(SUM(e.name = 'CLICK'), 0) AS clicks
				FROM activity_event e
				WHERE e.name IN ('IMPRESSION', 'CLICK') AND e.target IS NOT NULL AND %s
				GROUP BY e.target
				ORDER BY e.target
				""".formatted(EVENT_RANGE), p,
				(rs, i) -> new WeeklyMetricValue("button", rs.getString("target"), rs.getLong("clicked"),
						rs.getLong("seen"), BigDecimal.valueOf(rs.getLong("clicks")), weekDone)));
	}

	// ── 기능별 주간 이용자 ──

	private void features(List<WeeklyMetricValue> out, MapSqlParameterSource p, boolean weekDone) {
		out.add(WeeklyMetricValue.count("meetup_viewers", viewers(p, "'/meetups', '/meetups/me', '/meetups/[id]'"),
				weekDone));
		out.add(WeeklyMetricValue.count("meetup_doers", count("""
				SELECT COUNT(DISTINCT t.uid)
				FROM (SELECT m.host_id AS uid FROM meetup m WHERE m.created_at >= :from AND m.created_at < :to
				      UNION
				      SELECT a.user_id FROM meetup_application_history h
				      JOIN meetup_application a ON a.id = h.application_id
				      WHERE h.status = 'PENDING' AND h.changed_at >= :from AND h.changed_at < :to) t
				JOIN `user` u ON u.id = t.uid AND %s
				""".formatted(MEMBER), p), weekDone));
		out.add(WeeklyMetricValue.count("community_viewers", viewers(p, "'/board', '/board/[postid]'"), weekDone));
		out.add(WeeklyMetricValue.count("post_writers", members(p, "post", "author_id", "x.created_at", ""),
				weekDone));
		out.add(WeeklyMetricValue.count("comment_writers", members(p, "comment", "author_id", "x.created_at", ""),
				weekDone));
		out.add(WeeklyMetricValue.count("chat_viewers", viewers(p, "'/chat', '/chat/[roomid]'"), weekDone));
		out.add(WeeklyMetricValue.count("chat_senders",
				members(p, "chat_message", "sender_id", "x.created_at", " AND x.type = 'TEXT'"), weekDone));
		out.add(WeeklyMetricValue.count("explore_viewers", viewers(p, "'/burrow/explore'"), weekDone));
		out.add(WeeklyMetricValue.count("explore_doers", count("""
				SELECT COUNT(DISTINCT t.uid)
				FROM (SELECT r.user_id AS uid FROM daily_recommendation r
				      WHERE r.created_at >= :from AND r.created_at < :to
				      UNION
				      SELECT e.user_id FROM activity_event e
				      WHERE e.name = 'SCREEN_VIEW' AND e.target = '/burrow/[userid]' AND e.user_id IS NOT NULL AND %s) t
				JOIN `user` u ON u.id = t.uid AND %s
				""".formatted(EVENT_RANGE, MEMBER), p), weekDone));
		// 다른 사람의 땅굴에 들어간 계정 수와 횟수.
		long[] burrow = row("""
				SELECT COUNT(DISTINCT e.user_id), COUNT(*)
				FROM activity_event e JOIN `user` u ON u.id = e.user_id AND %s
				WHERE e.name = 'SCREEN_VIEW' AND e.target = '/burrow/[userid]' AND %s
				""".formatted(MEMBER, EVENT_RANGE), p, 2);
		out.add(new WeeklyMetricValue("burrow_visitors", "", burrow[0], null, BigDecimal.valueOf(burrow[1]),
				weekDone));
		long[] guestbook = actors(p, "GUESTBOOK_WRITTEN");
		out.add(new WeeklyMetricValue("guestbook_writers", "", guestbook[0], null, BigDecimal.valueOf(guestbook[1]),
				weekDone));
	}

	// ── 기능이 살아 있는지 ──

	private void health(List<WeeklyMetricValue> out, MapSqlParameterSource p, Instant now, Instant to,
			boolean weekDone) {
		// 첫 대화 성사: 그 주에 열린 1:1 방 가운데 두 사람 모두 메시지를 보낸 방.
		long[] chat = row("""
				SELECT COUNT(*), COALESCE(SUM(talkers >= 2), 0)
				FROM (SELECT (SELECT COUNT(DISTINCT m.sender_id) FROM chat_message m
				              WHERE m.chat_room_id = r.id AND m.type = 'TEXT') AS talkers
				      FROM chat_room r
				      WHERE r.type = 'DIRECT' AND r.created_at >= :from AND r.created_at < :to
				        AND NOT EXISTS (SELECT 1 FROM chat_room_member cm JOIN `user` ad ON ad.id = cm.user_id
				                        WHERE cm.chat_room_id = r.id AND ad.role = 'ADMIN')) t
				""", p, 2);
		out.add(WeeklyMetricValue.ratio("first_chat_rate", chat[1], chat[0], weekDone));

		// 대화 요청 수락: 그 주에 보낸 요청. 응답 기간 5일이 지나야 끝난다.
		long[] request = row("""
				SELECT COUNT(*), COALESCE(SUM(r.status = 'ACCEPTED'), 0)
				FROM chat_request r WHERE r.created_at >= :from AND r.created_at < :to AND %s AND %s
				""".formatted(notAdmin("r.sender_id"), notAdmin("r.receiver_id")), p, 2);
		out.add(WeeklyMetricValue.ratio("chat_request_accept_rate", request[1], request[0],
				!now.isBefore(to.plus(5, ChronoUnit.DAYS))));

		// 성사 모임: 그 주에 시작 시각이 지난 모임 가운데 취소 · 삭제되지 않고 확정 참여자가 있는 모임.
		long[] meetup = row("""
				SELECT COUNT(*), COALESCE(SUM(m.canceled_at IS NULL AND m.deleted_at IS NULL AND EXISTS (
				           SELECT 1 FROM meetup_application a WHERE a.meetup_id = m.id AND a.status = 'CONFIRMED')), 0)
				FROM meetup m WHERE m.starts_at >= :from AND m.starts_at < :to AND m.starts_at < :now AND %s
				""".formatted(notAdmin("m.host_id")), p, 2);
		out.add(WeeklyMetricValue.ratio("meetup_success_rate", meetup[1], meetup[0], weekDone));

		// 신청 처리 시간: 그 주에 수락 · 거절된 신청이 신청부터 걸린 시간의 중앙값(시간).
		List<Long> waits = jdbc.queryForList("""
				SELECT TIMESTAMPDIFF(SECOND,
				         (SELECT MAX(s.changed_at) FROM meetup_application_history s
				          WHERE s.application_id = h.application_id AND s.status = 'PENDING' AND s.id < h.id),
				         h.changed_at)
				FROM meetup_application_history h JOIN meetup_application a ON a.id = h.application_id
				WHERE h.status IN ('CONFIRMED', 'REJECTED') AND h.changed_at >= :from AND h.changed_at < :to AND %s
				""".formatted(notAdmin("a.user_id")), p, Long.class).stream().filter(java.util.Objects::nonNull).sorted().toList();
		out.add(new WeeklyMetricValue("meetup_decision_hours", "", (long) waits.size(), null, medianHours(waits),
				weekDone));

		// 확정 뒤 취소 · 내보내기: 그 주의 취소 · 내보내기 수 ÷ 그 주의 확정 수.
		long[] leave = row("""
				SELECT COALESCE(SUM(h.status IN ('CANCELED', 'KICKED')), 0), COALESCE(SUM(h.status = 'CONFIRMED'), 0)
				FROM meetup_application_history h JOIN meetup_application a ON a.id = h.application_id
				WHERE h.changed_at >= :from AND h.changed_at < :to AND %s
				""".formatted(notAdmin("a.user_id")), p, 2);
		out.add(WeeklyMetricValue.ratio("meetup_cancel_after_confirm", leave[0], leave[1], weekDone));

		// 반응 받은 글: 그 주에 쓴 글 가운데 쓴 지 48시간이 지난 글 중 댓글이 달린 글.
		long[] post = row("""
				SELECT COUNT(*), COALESCE(SUM(EXISTS (SELECT 1 FROM comment c WHERE c.post_id = x.id)), 0)
				FROM post x
				WHERE x.created_at >= :from AND x.created_at < :to AND x.created_at <= :now - INTERVAL 48 HOUR AND %s
				""".formatted(notAdmin("x.author_id")), p, 2);
		out.add(WeeklyMetricValue.ratio("post_reply_rate", post[1], post[0],
				!now.isBefore(to.plus(48, ChronoUnit.HOURS))));

		out.add(WeeklyMetricValue.count("post_likes", events(p, "e.name = 'POST_LIKED'"), weekDone));
		out.add(WeeklyMetricValue.count("comment_likes", events(p, "e.name = 'COMMENT_LIKED'"), weekDone));
		long[] regular = actors(p, "REGULAR_ADDED");
		out.add(new WeeklyMetricValue("regular_adders", "", regular[0], null, BigDecimal.valueOf(regular[1]),
				weekDone));

		// 방명록 답방: 그 주에 방명록을 받은 사람이 7일 안에 쓴 사람의 땅굴에 방명록을 남겼는가. 쓴 사람 · 받은 사람 한 쌍이 하나다.
		long[] back = row("""
				SELECT COUNT(*), COALESCE(SUM(EXISTS (
				         SELECT 1 FROM activity_event b
				         WHERE b.name = 'GUESTBOOK_WRITTEN' AND b.user_id = t.receiver AND b.subject_id = t.writer
				           AND b.created_at > t.first_at AND b.created_at <= t.first_at + INTERVAL 7 DAY)), 0)
				FROM (SELECT e.user_id AS writer, e.subject_id AS receiver, MIN(e.created_at) AS first_at
				      FROM activity_event e
				      WHERE e.name = 'GUESTBOOK_WRITTEN' AND e.user_id IS NOT NULL AND e.subject_id IS NOT NULL AND %s
				        AND %s
				      GROUP BY e.user_id, e.subject_id) t
				""".formatted(EVENT_RANGE, notAdmin("e.subject_id")), p, 2);
		out.add(WeeklyMetricValue.ratio("guestbook_return_rate", back[1], back[0],
				!now.isBefore(to.plus(7, ChronoUnit.DAYS))));

		// 연결 없는 계정: 그 주가 끝난 때(끝나지 않았으면 지금) 가입한 지 2주가 지났는데 대화방도 확정된 모임도 없는 계정.
		long[] isolated = row("""
				SELECT COUNT(*), COALESCE(SUM(
				         NOT EXISTS (SELECT 1 FROM chat_room_member cm WHERE cm.user_id = u.id AND cm.joined_at < :asOf)
				         AND NOT EXISTS (SELECT 1 FROM meetup_application a
				                         JOIN meetup_application_history h ON h.application_id = a.id
				                         WHERE a.user_id = u.id AND h.status = 'CONFIRMED' AND h.changed_at < :asOf)), 0)
				FROM `user` u
				WHERE %s AND u.status = 'ACTIVE' AND u.created_at < :asOf - INTERVAL 14 DAY
				""".formatted(MEMBER), p, 2);
		out.add(WeeklyMetricValue.ratio("isolated_rate", isolated[1], isolated[0], weekDone));
	}

	// ── 도우미 ──

	/** 그 계정이 관리자가 아니라는 조건. 계정이 비어 있으면 참이다. */
	private static String notAdmin(String userColumn) {
		return "NOT EXISTS (SELECT 1 FROM `user` ad WHERE ad.id = " + userColumn + " AND ad.role = 'ADMIN')";
	}

	/** 조건에 맞는 행동 기록이 있는 방문 흐름의 수. 방문 식별자가 없는 줄은 세지 않는다. */
	private long visits(MapSqlParameterSource p, String condition) {
		return count("SELECT COUNT(DISTINCT e.visit_id) FROM activity_event e WHERE " + condition + " AND "
				+ EVENT_RANGE, p);
	}

	/** 조건에 맞는 행동 기록의 줄 수. */
	private long events(MapSqlParameterSource p, String condition) {
		return count("SELECT COUNT(*) FROM activity_event e WHERE " + condition + " AND " + EVENT_RANGE, p);
	}

	/** 그 화면들을 연 계정 수(관리자 제외). */
	private long viewers(MapSqlParameterSource p, String targets) {
		return count("SELECT COUNT(DISTINCT e.user_id) FROM activity_event e JOIN `user` u ON u.id = e.user_id AND "
				+ MEMBER + " WHERE e.name = 'SCREEN_VIEW' AND e.target IN (" + targets + ") AND " + EVENT_RANGE, p);
	}

	/** 그 종류의 행동 기록을 남긴 계정 수와 줄 수(관리자 제외). */
	private long[] actors(MapSqlParameterSource p, String name) {
		return row("SELECT COUNT(DISTINCT e.user_id), COUNT(*) FROM activity_event e JOIN `user` u ON u.id = e.user_id AND "
				+ MEMBER + " WHERE e.name = '" + name + "' AND " + EVENT_RANGE, p, 2);
	}

	/** 그 주에 그 테이블에 줄을 남긴 계정 수(관리자 제외). */
	private long members(MapSqlParameterSource p, String table, String userColumn, String timeColumn, String extra) {
		return count("SELECT COUNT(DISTINCT x." + userColumn + ") FROM " + table + " x JOIN `user` u ON u.id = x."
				+ userColumn + " AND " + MEMBER + " WHERE " + timeColumn + " >= :from AND " + timeColumn + " < :to"
				+ extra, p);
	}

	private long count(String sql, MapSqlParameterSource p) {
		Number value = jdbc.queryForObject(sql, p, Number.class);
		return value == null ? 0 : value.longValue();
	}

	private long[] row(String sql, MapSqlParameterSource p, int columns) {
		return jdbc.queryForObject(sql, p, (rs, i) -> {
			long[] values = new long[columns];
			for (int c = 0; c < columns; c++) {
				values[c] = rs.getLong(c + 1);
			}
			return values;
		});
	}

	/** 초의 중앙값을 시간으로. 없으면 null. */
	static BigDecimal medianHours(List<Long> sortedSeconds) {
		if (sortedSeconds.isEmpty()) {
			return null;
		}
		int size = sortedSeconds.size();
		double median = size % 2 == 1 ? sortedSeconds.get(size / 2)
				: (sortedSeconds.get(size / 2 - 1) + sortedSeconds.get(size / 2)) / 2.0;
		return BigDecimal.valueOf(median / 3600.0).setScale(2, RoundingMode.HALF_UP);
	}

	private static LocalDateTime utc(Instant instant) {
		return LocalDateTime.ofInstant(instant, ZoneOffset.UTC);
	}

}
