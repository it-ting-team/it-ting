package com.itting.global;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.itting.global.error.BusinessException;
import com.itting.global.error.CommonErrorCode;
import com.itting.global.error.GlobalExceptionHandler;
import com.itting.support.TestcontainersConfiguration;
import java.sql.SQLException;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * DB 교착으로 끊긴 트랜잭션을 다시 하는지 본다({@code DeadlockRetryConfig}). 실제 MySQL에서 두 트랜잭션이 두 줄을 반대
 * 순서로 잠가 교착을 만든다. 테스트용 테이블 {@code audit_sample}을 쓰고, 실제로 커밋하므로 끝나면 지운다.
 */
@SpringBootTest
@Import({ TestcontainersConfiguration.class, DeadlockRetryTests.Config.class })
class DeadlockRetryTests {

	@Autowired
	TwoRowService twoRowService;

	@Autowired
	JdbcTemplate jdbcTemplate;

	@Autowired
	TransactionTemplate transactionTemplate;

	long firstId;

	long secondId;

	@BeforeEach
	void setUp() {
		twoRowService.reset();
		firstId = insert("deadlock-first");
		secondId = insert("deadlock-second");
	}

	@AfterEach
	void cleanUp() {
		jdbcTemplate.update("DELETE FROM audit_sample WHERE name LIKE 'deadlock-%' OR name LIKE 'by-%'");
	}

	@Test
	void 두_트랜잭션이_교착하면_끊긴_쪽을_다시_해서_둘_다_성공한다() throws Exception {
		CyclicBarrier bothLockedFirstRow = new CyclicBarrier(2);
		ExecutorService pool = Executors.newFixedThreadPool(2);
		try {
			Future<?> a = pool.submit(() -> twoRowService.lockThenUpdate(firstId, secondId, "by-a", bothLockedFirstRow));
			Future<?> b = pool.submit(() -> twoRowService.lockThenUpdate(secondId, firstId, "by-b", bothLockedFirstRow));

			a.get(30, TimeUnit.SECONDS);
			b.get(30, TimeUnit.SECONDS);
		}
		finally {
			pool.shutdownNow();
		}

		// 둘이 한 번씩, 교착으로 끊긴 쪽이 한 번 더
		assertThat(twoRowService.attempts()).isEqualTo(3);
		// 둘 다 자기가 두 번째로 잠근 줄을 고쳤다
		assertThat(nameOf(secondId)).isEqualTo("by-a");
		assertThat(nameOf(firstId)).isEqualTo("by-b");
	}

	@Test
	void 계속_교착이면_세_번_해_보고_SERVER_BUSY로_끝낸다() {
		assertThatThrownBy(() -> twoRowService.alwaysDeadlock())
			.isInstanceOfSatisfying(BusinessException.class,
					e -> assertThat(e.getErrorCode()).isEqualTo(CommonErrorCode.SERVER_BUSY));

		assertThat(twoRowService.attempts()).isEqualTo(3);
	}

	@Test
	void 이미_트랜잭션_안이면_안쪽_메서드만_다시_하지_않는다() {
		assertThatThrownBy(() -> transactionTemplate.executeWithoutResult(status -> twoRowService.alwaysDeadlock()))
			.isInstanceOf(CannotAcquireLockException.class);

		assertThat(twoRowService.attempts()).isEqualTo(1);
	}

	@Test
	void 교착이_아닌_실패는_다시_하지_않는다() {
		assertThatThrownBy(() -> twoRowService.fail()).isInstanceOf(IllegalStateException.class);

		assertThat(twoRowService.attempts()).isEqualTo(1);
	}

	@Test
	void 잠금을_얻지_못한_예외가_컨트롤러_밖으로_나오면_503_SERVER_BUSY다() throws Exception {
		var mockMvc = MockMvcBuilders.standaloneSetup(new LockTimeoutController())
			.setControllerAdvice(new GlobalExceptionHandler())
			.build();

		mockMvc.perform(get("/test/lock-timeout"))
			.andExpect(status().isServiceUnavailable())
			.andExpect(jsonPath("$.error.code").value("SERVER_BUSY"));
	}

	private long insert(String name) {
		jdbcTemplate.update(
				"INSERT INTO audit_sample (name, created_at, updated_at) VALUES (?, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6))",
				name);
		return jdbcTemplate.queryForObject("SELECT id FROM audit_sample WHERE name = ?", Long.class, name);
	}

	private String nameOf(long id) {
		return jdbcTemplate.queryForObject("SELECT name FROM audit_sample WHERE id = ?", String.class, id);
	}

	@TestConfiguration
	static class Config {

		@Bean
		TwoRowService twoRowService(JdbcTemplate jdbcTemplate) {
			return new TwoRowService(jdbcTemplate);
		}

	}

	static class TwoRowService {

		private final AtomicInteger attempts = new AtomicInteger();

		private final JdbcTemplate jdbcTemplate;

		TwoRowService(JdbcTemplate jdbcTemplate) {
			this.jdbcTemplate = jdbcTemplate;
		}

		// 프록시를 거쳐 부르므로 필드가 아니라 메서드로 읽는다.
		public int attempts() {
			return attempts.get();
		}

		public void reset() {
			attempts.set(0);
		}

		/** 한 줄을 잠그고, 상대도 자기 줄을 잠글 때까지 기다린 뒤 상대의 줄을 고친다. 다시 할 때는 기다리지 않는다. */
		@Transactional
		public void lockThenUpdate(long lockId, long updateId, String name, CyclicBarrier bothLocked) {
			attempts.incrementAndGet();
			jdbcTemplate.queryForObject("SELECT id FROM audit_sample WHERE id = ? FOR UPDATE", Long.class, lockId);
			if (!passed.get()) {
				passed.set(true);
				try {
					bothLocked.await(10, TimeUnit.SECONDS);
				}
				catch (Exception e) {
					throw new IllegalStateException(e);
				}
			}
			jdbcTemplate.update("UPDATE audit_sample SET name = ? WHERE id = ?", name, updateId);
		}

		private final ThreadLocal<Boolean> passed = ThreadLocal.withInitial(() -> false);

		@Transactional
		public void alwaysDeadlock() {
			attempts.incrementAndGet();
			throw new CannotAcquireLockException("교착",
					new SQLException("Deadlock found when trying to get lock; try restarting transaction", "40001", 1213));
		}

		@Transactional
		public void fail() {
			attempts.incrementAndGet();
			throw new IllegalStateException("교착이 아닌 실패");
		}

	}

	@RestController
	static class LockTimeoutController {

		@GetMapping("/test/lock-timeout")
		void lockTimeout() {
			throw new CannotAcquireLockException("잠금 대기",
					new SQLException("Lock wait timeout exceeded; try restarting transaction", "HY000", 1205));
		}

	}

}
