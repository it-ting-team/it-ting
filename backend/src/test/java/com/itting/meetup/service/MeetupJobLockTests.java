package com.itting.meetup.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.util.List;

import com.itting.global.scheduling.JobLock;
import com.itting.meetup.repository.MeetupParticipationRepository;
import com.itting.meetup.repository.MeetupRepository;
import com.itting.notification.service.NotificationService;
import com.itting.support.TestcontainersConfiguration;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.transaction.PlatformTransactionManager;

/**
 * 1분마다 도는 모임 작업 두 개가 {@link JobLock}을 잡은 서버에서만 도는지 본다. 잠금은 실제 Redis에 걸고, 작업이 DB를
 * 읽으러 갔는지는 가짜 저장소로 본다. 작업이 하는 일 자체는 {@code MeetupApplicationApiTests}와 {@code MeetupCoreApiTests}가 본다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class MeetupJobLockTests {

	private static final String DEADLINE_KEY = "itting:job-lock:" + MeetupApplicationDeadlineJob.LOCK_NAME;

	private static final String REMINDER_KEY = "itting:job-lock:" + MeetupReminderJob.LOCK_NAME;

	@Autowired
	JobLock jobLock;

	@Autowired
	StringRedisTemplate redis;

	@Autowired
	PlatformTransactionManager transactionManager;

	MeetupRepository meetups;

	MeetupParticipationRepository participation;

	NotificationService notifications;

	MeetupApplicationDeadlineJob deadlineJob;

	MeetupReminderJob reminderJob;

	@BeforeEach
	void setUp() {
		meetups = mock(MeetupRepository.class);
		participation = mock(MeetupParticipationRepository.class);
		notifications = mock(NotificationService.class);
		when(participation.findExpiredWithPending(any(), anyLong(), anyInt())).thenReturn(List.of());
		when(meetups.findReminderCandidates(any(), any(), any())).thenReturn(List.of());
		Clock clock = Clock.systemUTC();
		deadlineJob = new MeetupApplicationDeadlineJob(meetups, participation, notifications, transactionManager,
				jobLock, clock);
		reminderJob = new MeetupReminderJob(meetups, participation, notifications, transactionManager, jobLock, clock);
		redis.delete(List.of(DEADLINE_KEY, REMINDER_KEY));
	}

	@AfterEach
	void tearDown() {
		redis.delete(List.of(DEADLINE_KEY, REMINDER_KEY));
	}

	@Test
	void 다른_서버가_잠금을_잡고_있으면_신청_마감_작업이_돌지_않고_풀리면_돈다() {
		redis.opsForValue().set(DEADLINE_KEY, "other-server", Duration.ofMinutes(5));

		deadlineJob.rejectExpiredApplications();

		verifyNoInteractions(participation, meetups, notifications);
		assertThat(redis.opsForValue().get(DEADLINE_KEY)).as("남의 잠금은 풀지 않는다").isEqualTo("other-server");

		redis.delete(DEADLINE_KEY);
		deadlineJob.rejectExpiredApplications();

		verify(participation, atLeastOnce()).findExpiredWithPending(any(), anyLong(), anyInt());
		assertThat(redis.hasKey(DEADLINE_KEY)).as("끝나면 잠금을 푼다").isFalse();
	}

	@Test
	void 다른_서버가_잠금을_잡고_있으면_모임_알림_작업이_돌지_않고_풀리면_돈다() {
		redis.opsForValue().set(REMINDER_KEY, "other-server", Duration.ofMinutes(5));

		reminderJob.sendDueReminders();

		verifyNoInteractions(participation, meetups, notifications);
		assertThat(redis.opsForValue().get(REMINDER_KEY)).as("남의 잠금은 풀지 않는다").isEqualTo("other-server");

		redis.delete(REMINDER_KEY);
		reminderJob.sendDueReminders();

		verify(meetups, atLeastOnce()).findReminderCandidates(any(), any(), any());
		assertThat(redis.hasKey(REMINDER_KEY)).as("끝나면 잠금을 푼다").isFalse();
	}

	@Test
	void 두_작업의_잠금은_서로_다르다() {
		redis.opsForValue().set(DEADLINE_KEY, "other-server", Duration.ofMinutes(5));

		reminderJob.sendDueReminders();

		verify(meetups, atLeastOnce()).findReminderCandidates(any(), any(), any());
	}

}
