package com.itting.interest;

import static org.assertj.core.api.Assertions.assertThat;

import com.itting.support.TestcontainersConfiguration;
import java.sql.Timestamp;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfo;
import org.flywaydb.core.api.MigrationVersion;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.mysql.MySQLContainer;

/**
 * 관심사 목록을 199개로 늘리는 마이그레이션({@code V20261203_2052__expand_interest_list.sql})이 이미 있는 데이터를
 * 어떻게 바꾸는지 본다. 다른 테스트의 DB는 빈 채로 마이그레이션이 끝나 이 길을 지나지 않으므로,
 * 같은 MySQL에 DB를 하나 더 만들어 이 마이그레이션 직전까지만 적용하고, 사람과 고른 관심사를 넣은 뒤 마저 적용한다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class InterestListMigrationTests {

	private static final String SCHEMA = "interest_list_migration";

	private static final MigrationVersion THIS = MigrationVersion.fromVersion("20261203.2052");

	private static final Timestamp BEFORE = Timestamp.valueOf("2026-11-01 00:00:00");

	@Autowired
	MySQLContainer mysql;

	JdbcTemplate jdbc;

	@BeforeEach
	void migrateUntilJustBefore() {
		JdbcTemplate root = new JdbcTemplate(dataSource(""));
		root.execute("DROP DATABASE IF EXISTS " + SCHEMA);
		root.execute("CREATE DATABASE " + SCHEMA + " CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci");
		jdbc = new JdbcTemplate(dataSource(SCHEMA));

		MigrationVersion justBefore = Arrays.stream(flyway().load().info().all())
				.map(MigrationInfo::getVersion)
				.filter(Objects::nonNull)
				.filter(version -> version.compareTo(THIS) < 0)
				.max(Comparator.naturalOrder())
				.orElseThrow();
		flyway().target(justBefore).load().migrate();
	}

	@AfterEach
	void dropSchema() {
		new JdbcTemplate(dataSource("")).execute("DROP DATABASE IF EXISTS " + SCHEMA);
	}

	@Test
	void 처음_값_90개가_199개가_되고_새_110개는_id_91부터_200이다() {
		assertThat(count("SELECT COUNT(*) FROM interest")).isEqualTo(90);

		migrateThis();

		assertThat(count("SELECT COUNT(*) FROM interest WHERE deleted_at IS NULL")).isEqualTo(199);
		assertThat(count("SELECT COUNT(*) FROM interest WHERE deleted_at IS NOT NULL")).isEqualTo(1);
		assertThat(count("SELECT COUNT(*) FROM interest WHERE id BETWEEN 91 AND 200 AND deleted_at IS NULL"))
				.isEqualTo(110);
		assertThat(jdbc.queryForObject("SELECT MAX(id) FROM interest", Long.class)).isEqualTo(200L);
		assertThat(interestId("커피")).isEqualTo(92L);
		assertThat(interestId("그외동물")).isEqualTo(200L);
		// 대분류 안의 순서는 1부터 빠짐없이 이어진다. 숨긴 기타언어만 999다.
		assertThat(jdbc.queryForList("""
				SELECT COUNT(*) FROM interest WHERE deleted_at IS NULL
				GROUP BY interest_category_id
				HAVING COUNT(*) <> MAX(display_order) OR COUNT(*) <> COUNT(DISTINCT display_order) OR MIN(display_order) <> 1
				""", Long.class)).isEmpty();
		assertThat(jdbc.queryForObject("SELECT display_order FROM interest WHERE name = '기타언어'", Integer.class))
				.isEqualTo(999);
	}

	@Test
	void 이름이_바뀐_관심사는_id가_그대로라_고른_사람의_선택이_이어진다() {
		long cafe = interestId("카페/커피");
		long fitness = interestId("헬스/필라테스/요가");
		long movie = interestId("영화");
		insertUser(1);
		choose(1, cafe, fitness, movie);

		migrateThis();

		assertThat(interestId("카페")).isEqualTo(cafe);
		assertThat(interestId("헬스")).isEqualTo(fitness);
		assertThat(chosenNames(1)).containsExactly("카페", "헬스", "영화");
		assertThat(chosenOrders(1)).containsExactly(1, 2, 3);
		assertThat(updatedAts(1)).containsOnly(BEFORE);
	}

	@Test
	void 기타언어를_고른_사람은_그_줄만_지워지고_순서가_1부터_다시_매겨진다() {
		long other = interestId("기타언어");
		long english = interestId("영어");
		long japanese = interestId("일본어");
		long cafe = interestId("카페/커피");
		long soccer = interestId("축구");
		long baseball = interestId("야구");
		long climbing = interestId("클라이밍");
		insertUser(1);
		insertUser(2);
		insertUser(3);
		choose(1, english, other, japanese, cafe); // 가운데에서 빠진다
		choose(2, other, soccer, baseball); // 대표 관심사였고, 빠지면 2개가 남는다
		choose(3, soccer, baseball, climbing); // 고르지 않았다

		migrateThis();

		assertThat(count("SELECT COUNT(*) FROM user_interest WHERE interest_id = " + other)).isZero();
		assertThat(chosenNames(1)).containsExactly("영어", "일본어", "카페");
		assertThat(chosenOrders(1)).containsExactly(1, 2, 3);
		assertThat(chosenNames(2)).containsExactly("축구", "야구");
		assertThat(chosenOrders(2)).containsExactly(1, 2);
		assertThat(chosenNames(3)).containsExactly("축구", "야구", "클라이밍");
		assertThat(chosenOrders(3)).containsExactly(1, 2, 3);
		assertThat(updatedAts(3)).containsOnly(BEFORE);
		// 줄은 남기고 숨기기만 한다.
		assertThat(count("SELECT COUNT(*) FROM interest WHERE id = " + other + " AND deleted_at IS NOT NULL"))
				.isEqualTo(1);
	}

	private void migrateThis() {
		flyway().target(THIS).load().migrate();
	}

	private FluentConfiguration flyway() {
		return Flyway.configure()
				.dataSource(dataSource(SCHEMA))
				.locations("classpath:db/migration")
				.outOfOrder(true);
	}

	/** 같은 MySQL에 root로 붙는다. 테스트 계정은 자기 DB에만 권한이 있어 DB를 새로 만들지 못한다. */
	private DriverManagerDataSource dataSource(String schema) {
		String url = "jdbc:mysql://%s:%d/%s".formatted(mysql.getHost(), mysql.getMappedPort(3306), schema);
		return new DriverManagerDataSource(url, "root", mysql.getPassword());
	}

	private void insertUser(long id) {
		jdbc.update("""
				INSERT INTO `user` (id, email, ssafy_verified_at, terms_agreed_at, role, status, created_at, updated_at)
				VALUES (?, ?, ?, ?, 'USER', 'ACTIVE', ?, ?)
				""", id, "mole" + id + "@example.com", BEFORE, BEFORE, BEFORE, BEFORE);
	}

	/** 고른 순서대로 1부터 넣는다. */
	private void choose(long userId, long... interestIds) {
		for (int i = 0; i < interestIds.length; i++) {
			jdbc.update("""
					INSERT INTO user_interest (user_id, interest_id, sort_order, created_at, updated_at)
					VALUES (?, ?, ?, ?, ?)
					""", userId, interestIds[i], i + 1, BEFORE, BEFORE);
		}
	}

	private List<String> chosenNames(long userId) {
		return jdbc.queryForList("""
				SELECT i.name FROM user_interest ui JOIN interest i ON i.id = ui.interest_id
				WHERE ui.user_id = ? ORDER BY ui.sort_order
				""", String.class, userId);
	}

	private List<Integer> chosenOrders(long userId) {
		return jdbc.queryForList("SELECT sort_order FROM user_interest WHERE user_id = ? ORDER BY sort_order",
				Integer.class, userId);
	}

	private List<Timestamp> updatedAts(long userId) {
		return jdbc.queryForList("SELECT updated_at FROM user_interest WHERE user_id = ?", Timestamp.class, userId);
	}

	private long interestId(String name) {
		return jdbc.queryForObject("SELECT id FROM interest WHERE name = ?", Long.class, name);
	}

	private long count(String sql) {
		return jdbc.queryForObject(sql, Long.class);
	}

}
