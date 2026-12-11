package com.itting.interest;

import static org.assertj.core.api.Assertions.assertThat;

import com.itting.support.TestcontainersConfiguration;
import java.sql.Timestamp;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.stream.IntStream;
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
 * 음악·댄스에 발라드를 더하는 마이그레이션({@code V20261211_1840__add_interest_ballad.sql}, KAN-144)이
 * 이미 있는 데이터를 어떻게 바꾸는지 본다. 같은 MySQL에 DB를 하나 더 만들어 이 마이그레이션 직전까지만 적용하고,
 * 관리자가 더한 관심사 같은 데이터를 넣은 뒤 이 마이그레이션을 적용한다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class InterestBalladMigrationTests {

	private static final String SCHEMA = "interest_ballad_migration";

	private static final MigrationVersion THIS = MigrationVersion.fromVersion("20261211.1840");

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
	void 발라드가_K_POP_바로_다음에_들어가고_뒤는_한_칸씩_밀린다() {
		long music = categoryOf("kpop");
		jdbc.update("UPDATE interest SET updated_at = ? WHERE interest_category_id = ?", BEFORE, music);

		migrate();

		assertThat(count("SELECT COUNT(*) FROM interest WHERE deleted_at IS NULL")).isEqualTo(200);
		assertThat(jdbc.queryForMap("SELECT interest_category_id, name, display_order FROM interest WHERE code = 'ballad'"))
				.containsEntry("interest_category_id", music)
				.containsEntry("name", "발라드")
				.containsEntry("display_order", 2);
		assertThat(namesInOrder(music)).hasSize(22)
				.startsWith("K-POP", "발라드", "팝송/해외음악", "J-POP", "OST")
				.endsWith("작곡/미디", "DJ", "국악");
		assertThat(jdbc.queryForList("SELECT display_order FROM interest WHERE interest_category_id = ? ORDER BY display_order",
				Integer.class, music)).containsExactlyElementsOf(IntStream.rangeClosed(1, 22).boxed().toList());
		// K-POP은 그대로, 밀린 것만 바꾼 시각이 새로 찍힌다
		assertThat(jdbc.queryForObject("SELECT updated_at FROM interest WHERE code = 'kpop'", Timestamp.class))
				.isEqualTo(BEFORE);
		assertThat(jdbc.queryForObject("SELECT updated_at FROM interest WHERE code = 'gugak'", Timestamp.class))
				.isAfter(BEFORE);
	}

	@Test
	void 다른_대분류와_숨긴_관심사의_순서는_그대로다() {
		long food = categoryOf("cafe_coffee");
		List<Integer> foodBefore = orders(food);
		int hiddenBefore = jdbc.queryForObject("SELECT display_order FROM interest WHERE code = 'other_language'",
				Integer.class);

		migrate();

		assertThat(orders(food)).isEqualTo(foodBefore);
		assertThat(jdbc.queryForObject("SELECT display_order FROM interest WHERE code = 'other_language'", Integer.class))
				.isEqualTo(hiddenBefore);
	}

	@Test
	void 관리자가_음악에_더한_관심사도_맨_뒤에서_한_칸_밀린다() {
		long music = categoryOf("kpop");
		jdbc.update("""
				INSERT INTO interest (interest_category_id, code, name, display_order, created_at, updated_at)
				VALUES (?, 'music_box_extra', '오르골', 22, ?, ?)
				""", music, BEFORE, BEFORE);

		migrate();

		assertThat(jdbc.queryForObject("SELECT display_order FROM interest WHERE code = 'music_box_extra'", Integer.class))
				.isEqualTo(23);
		assertThat(namesInOrder(music)).hasSize(23).endsWith("국악", "오르골");
	}

	@Test
	void 음악에서_숨긴_관심사는_999_그대로다() {
		long music = categoryOf("kpop");
		jdbc.update("""
				INSERT INTO interest (interest_category_id, code, name, display_order, created_at, updated_at)
				VALUES (?, 'hidden_music', '숨긴음악', 999, ?, ?)
				""", music, BEFORE, BEFORE);

		migrate();

		assertThat(jdbc.queryForObject("SELECT display_order FROM interest WHERE code = 'hidden_music'", Integer.class))
				.isEqualTo(999);
	}

	@Test
	void 관리자가_먼저_발라드를_더했으면_아무것도_바꾸지_않는다() {
		long music = categoryOf("kpop");
		jdbc.update("""
				INSERT INTO interest (interest_category_id, code, name, display_order, created_at, updated_at)
				VALUES (?, 'ballad_song', '발라드', 22, ?, ?)
				""", music, BEFORE, BEFORE);
		List<Integer> before = orders(music);

		migrate();

		assertThat(count("SELECT COUNT(*) FROM interest WHERE name = '발라드'")).isEqualTo(1);
		assertThat(count("SELECT COUNT(*) FROM interest WHERE code = 'ballad'")).isZero();
		assertThat(orders(music)).isEqualTo(before);
	}

	@Test
	void 같은_코드가_이미_있어도_아무것도_바꾸지_않는다() {
		long music = categoryOf("kpop");
		jdbc.update("""
				INSERT INTO interest (interest_category_id, code, name, display_order, created_at, updated_at)
				VALUES (?, 'ballad', '감성발라드', 22, ?, ?)
				""", music, BEFORE, BEFORE);
		List<Integer> before = orders(music);

		migrate();

		assertThat(count("SELECT COUNT(*) FROM interest WHERE name = '발라드'")).isZero();
		assertThat(orders(music)).isEqualTo(before);
	}

	private void migrate() {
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

	private long categoryOf(String code) {
		return jdbc.queryForObject("SELECT interest_category_id FROM interest WHERE code = ?", Long.class, code);
	}

	private List<String> namesInOrder(long categoryId) {
		return jdbc.queryForList("""
				SELECT name FROM interest WHERE interest_category_id = ? AND deleted_at IS NULL ORDER BY display_order, id
				""", String.class, categoryId);
	}

	private List<Integer> orders(long categoryId) {
		return jdbc.queryForList("SELECT display_order FROM interest WHERE interest_category_id = ? ORDER BY id",
				Integer.class, categoryId);
	}

	private long count(String sql) {
		return jdbc.queryForObject(sql, Long.class);
	}

}
