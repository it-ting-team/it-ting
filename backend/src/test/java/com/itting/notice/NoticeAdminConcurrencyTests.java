package com.itting.notice;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import com.itting.global.error.BusinessException;
import com.itting.notice.domain.NoticeCategory;
import com.itting.notice.domain.NoticeErrorCode;
import com.itting.notice.dto.NoticeSaveRequest;
import com.itting.notice.service.NoticeAdminService;
import com.itting.support.TestcontainersConfiguration;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * 같은 공지에 고치기와 지우기가 동시에 올 때. 트랜잭션이 따로 커밋되어야 하므로 테스트를 트랜잭션으로 감싸지 않고
 * 끝나면 만든 줄을 지운다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class NoticeAdminConcurrencyTests {

	static final int ROUNDS = 30;

	static final long ADMIN_ID = 1L;

	@Autowired
	NoticeAdminService noticeAdminService;

	@Autowired
	JdbcTemplate jdbcTemplate;

	List<Long> notices = new ArrayList<>();

	@AfterEach
	void cleanUp() {
		for (long noticeId : notices) {
			jdbcTemplate.update("DELETE FROM notice WHERE id = ?", noticeId);
		}
	}

	@Test
	void 고치기와_지우기가_동시에_와도_지운_공지가_되살아나지_않는다() throws Exception {
		NoticeSaveRequest edit = new NoticeSaveRequest(NoticeCategory.EVENT, "고친 제목", "고친 본문");
		for (int round = 0; round < ROUNDS; round++) {
			jdbcTemplate.update("""
					INSERT INTO notice (category, title, content, created_at, updated_at)
					VALUES ('NOTICE', ?, '본문', UTC_TIMESTAMP(6), UTC_TIMESTAMP(6))
					""", "경합 공지 " + round);
			long noticeId = jdbcTemplate.queryForObject("SELECT MAX(id) FROM notice", Long.class);
			notices.add(noticeId);

			List<Object> results = race(List.of(() -> noticeAdminService.update(ADMIN_ID, noticeId, edit), () -> {
				noticeAdminService.delete(ADMIN_ID, noticeId);
				return "deleted";
			}));

			// 지우기는 늘 성공하고, 고치기는 먼저 끝났거나 NOTICE_NOT_FOUND다
			assertThat(results.get(1)).isEqualTo("deleted");
			assertThat(results.get(0)).satisfiesAnyOf(
					result -> assertThat(result).isNotInstanceOf(Throwable.class),
					result -> assertThat(result).isInstanceOfSatisfying(BusinessException.class,
							e -> assertThat(e.getErrorCode()).isEqualTo(NoticeErrorCode.NOTICE_NOT_FOUND)));
			assertThat(jdbcTemplate.queryForObject("SELECT deleted_at IS NOT NULL FROM notice WHERE id = ?",
					Boolean.class, noticeId)).isTrue();
		}
	}

	/** 일들을 동시에 시작해 모두 끝날 때까지 기다린다. 결과나 던진 예외를 순서대로 준다. */
	private static List<Object> race(List<Callable<Object>> tasks) throws Exception {
		ExecutorService pool = Executors.newFixedThreadPool(tasks.size());
		try {
			CyclicBarrier start = new CyclicBarrier(tasks.size());
			List<Future<Object>> futures = new ArrayList<>();
			for (Callable<Object> task : tasks) {
				futures.add(pool.submit(() -> {
					start.await(10, TimeUnit.SECONDS);
					try {
						return task.call();
					}
					catch (Exception e) {
						return e;
					}
				}));
			}
			List<Object> results = new ArrayList<>();
			for (Future<Object> future : futures) {
				results.add(future.get(30, TimeUnit.SECONDS));
			}
			return results;
		}
		finally {
			pool.shutdownNow();
		}
	}

}
