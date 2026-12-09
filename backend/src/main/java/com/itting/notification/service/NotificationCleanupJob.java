package com.itting.notification.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;

import com.itting.global.scheduling.JobLock;
import com.itting.notification.repository.NotificationRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 30일이 지난 알림을 지운다({@link NotificationQueryService#RETENTION}). API는 이미 30일 안의 알림만 주므로, 표에 쌓이는
 * 것만 막는다. 한 번에 오래 잠그지 않도록 {@value #BATCH_SIZE}줄씩 트랜잭션을 나눠 지운다. 서버가 여러 대면 {@link JobLock}을
 * 잡은 서버만 돈다.
 */
@Component
public class NotificationCleanupJob {

	static final int BATCH_SIZE = 1_000;

	/** 서버가 여러 대일 때 한 서버만 돌게 하는 잠금의 이름({@link JobLock}). */
	static final String LOCK_NAME = "notification-cleanup";

	private static final Duration LOCK_TTL = Duration.ofHours(1);

	private static final Logger log = LoggerFactory.getLogger(NotificationCleanupJob.class);

	private final NotificationRepository notificationRepository;

	private final TransactionTemplate transactionTemplate;

	private final JobLock jobLock;

	private final Clock clock;

	public NotificationCleanupJob(NotificationRepository notificationRepository,
			TransactionTemplate transactionTemplate, JobLock jobLock, Clock clock) {
		this.notificationRepository = notificationRepository;
		this.transactionTemplate = transactionTemplate;
		this.jobLock = jobLock;
		this.clock = clock;
	}

	/** 매일 04:00(한국 시간). */
	@Scheduled(cron = "0 0 4 * * *", zone = "Asia/Seoul")
	public void run() {
		boolean ran = jobLock.runExclusively(LOCK_NAME, LOCK_TTL,
				() -> log.info("30일이 지난 알림 {}줄을 지웠습니다.", deleteExpired()));
		if (!ran) {
			log.info("다른 서버가 알림 정리 작업을 돌리고 있어 건너뜁니다.");
		}
	}

	/**
	 * @return 지운 줄 수
	 */
	public int deleteExpired() {
		Instant before = Instant.now(clock).minus(NotificationQueryService.RETENTION);
		int total = 0;
		int deleted;
		do {
			deleted = transactionTemplate
					.execute(status -> notificationRepository.deleteCreatedBefore(before, BATCH_SIZE));
			total += deleted;
		}
		while (deleted == BATCH_SIZE);
		return total;
	}

}
