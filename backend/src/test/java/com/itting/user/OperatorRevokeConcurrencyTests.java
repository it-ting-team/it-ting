package com.itting.user;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;

import com.itting.global.error.BusinessException;
import com.itting.support.CommunitySteps;
import com.itting.support.TestUsers;
import com.itting.support.TestcontainersConfiguration;
import com.itting.user.service.OperatorAdminService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * 두 운영자가 동시에 서로를 빼도 운영자가 0명이 되지 않는지 본다({@code docs/work/KAN-112.md}의 정한 것 D). 두 트랜잭션이 실제로
 * 겹쳐 커밋돼야 하므로 테스트 트랜잭션을 쓰지 않고, 만든 줄은 끝에 지운다. 경합은 한 번으로는 우연히 지나갈 수 있어 여러 번 겨룬다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class OperatorRevokeConcurrencyTests {

	private static final int ROUNDS = 10;

	@Autowired
	OperatorAdminService operatorAdminService;

	@Autowired
	CommunitySteps community;

	@Autowired
	TestUsers testUsers;

	@Autowired
	JdbcTemplate jdbcTemplate;

	/** 이 테스트가 만든 계정. 끝에 모두 지운다. */
	private final List<Long> created = new ArrayList<>();

	@AfterEach
	void cleanUp() {
		if (created.isEmpty()) {
			return;
		}
		String in = created.stream().map(String::valueOf).collect(Collectors.joining(","));
		jdbcTemplate.update("DELETE FROM admin_role_history WHERE user_id IN (" + in + ") OR actor_id IN (" + in + ")");
		jdbcTemplate.update("DELETE FROM user_profile WHERE user_id IN (" + in + ")");
		jdbcTemplate.update("DELETE FROM `user` WHERE id IN (" + in + ")");
	}

	@Test
	void 두_운영자가_동시에_서로를_빼면_한쪽만_성공한다() throws Exception {
		ExecutorService pool = Executors.newFixedThreadPool(2);
		try {
			for (int round = 0; round < ROUNDS; round++) {
				long first = admin("op-a-" + round + "@example.com", "운영가" + round);
				long second = admin("op-b-" + round + "@example.com", "운영나" + round);
				CyclicBarrier start = new CyclicBarrier(2);

				Future<String> a = pool.submit(revoke(start, first, second));
				Future<String> b = pool.submit(revoke(start, second, first));

				List<String> results = List.of(a.get(30, TimeUnit.SECONDS), b.get(30, TimeUnit.SECONDS));
				assertThat(results).as("round %d", round).containsExactlyInAnyOrder("OK", "FORBIDDEN");
				assertThat(jdbcTemplate.queryForObject(
						"SELECT COUNT(*) FROM `user` WHERE role = 'ADMIN' AND id IN (?, ?)", Long.class, first, second))
						.as("round %d", round).isEqualTo(1);
				assertThat(jdbcTemplate.queryForObject(
						"SELECT COUNT(*) FROM admin_role_history WHERE action = 'REVOKED' AND user_id IN (?, ?)",
						Long.class, first, second)).as("round %d", round).isEqualTo(1);
			}
		}
		finally {
			pool.shutdownNow();
		}
	}

	private long admin(String email, String nickname) {
		long userId = community.createMember(email, nickname);
		created.add(userId);
		jdbcTemplate.update("UPDATE `user` SET role = 'ADMIN' WHERE id = ?", userId);
		return userId;
	}

	private Callable<String> revoke(CyclicBarrier start, long actor, long target) {
		return () -> {
			start.await(10, TimeUnit.SECONDS);
			try {
				operatorAdminService.revoke(actor, target);
				return "OK";
			}
			catch (BusinessException e) {
				return e.getErrorCode().name();
			}
		};
	}

}
