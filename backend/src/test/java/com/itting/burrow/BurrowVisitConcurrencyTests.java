package com.itting.burrow;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import com.itting.support.Members;
import com.itting.support.Members.Member;
import com.itting.support.OnboardingSteps;
import com.itting.support.TestUsers;
import com.itting.support.TestcontainersConfiguration;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;

/**
 * 같은 사람이 같은 땅굴에 동시에 방문을 남겨도 한 줄만 남고 둘 다 성공한다(KAN-141). 동시에 커밋해야 하므로 테스트 트랜잭션 없이 돈다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class BurrowVisitConcurrencyTests {

	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate jdbc;
	@Autowired TestUsers users;
	@Autowired OnboardingSteps steps;
	private Members members;
	private final List<Member> fixtures = new ArrayList<>();

	@BeforeEach
	void setUp() {
		steps.clearNicknameHolds();
		members = new Members(mvc, users, steps, jdbc);
	}

	@AfterEach
	void cleanUp() {
		for (Member member : fixtures) {
			jdbc.update("DELETE FROM burrow_visit WHERE visitor_user_id = ? OR burrow_id = ?", member.userId(),
					member.burrowId());
			jdbc.update("DELETE FROM burrow_entrance WHERE burrow_id = ?", member.burrowId());
			for (String table : List.of("burrow", "user_answer", "user_interest", "user_profile")) {
				jdbc.update("DELETE FROM " + table + " WHERE user_id = ?", member.userId());
			}
			jdbc.update("DELETE FROM `user` WHERE id = ?", member.userId());
		}
	}

	@Test
	void 같은_사람이_동시에_두_번_남겨도_한_줄이고_둘_다_200이다() throws Exception {
		Member owner = onboard(0);
		Member visitor = onboard(1);
		Callable<MockHttpServletResponse> request = () -> mvc.perform(post("/api/v1/burrows/{burrowId}/visits",
				owner.burrowId()).cookie(visitor.session())).andReturn().getResponse();

		List<MockHttpServletResponse> responses = together(request, request);

		assertThat(responses).extracting(MockHttpServletResponse::getStatus).containsExactly(200, 200);
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM burrow_visit WHERE burrow_id = ? AND visitor_user_id = ?",
				Integer.class, owner.burrowId(), visitor.userId())).isEqualTo(1);
	}

	private Member onboard(int index) throws Exception {
		Member member = members.onboard("kan141-concurrent-" + index + "@example.com", "동시방문" + index);
		fixtures.add(member);
		return member;
	}

	private static <T> List<T> together(Callable<T> first, Callable<T> second) throws Exception {
		CountDownLatch ready = new CountDownLatch(2);
		CountDownLatch start = new CountDownLatch(1);
		var executor = Executors.newFixedThreadPool(2);
		try {
			var firstResult = executor.submit(() -> afterStart(first, ready, start));
			var secondResult = executor.submit(() -> afterStart(second, ready, start));
			assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
			start.countDown();
			return List.of(firstResult.get(30, TimeUnit.SECONDS), secondResult.get(30, TimeUnit.SECONDS));
		}
		finally {
			executor.shutdownNow();
		}
	}

	private static <T> T afterStart(Callable<T> task, CountDownLatch ready, CountDownLatch start) throws Exception {
		ready.countDown();
		start.await();
		return task.call();
	}

}
