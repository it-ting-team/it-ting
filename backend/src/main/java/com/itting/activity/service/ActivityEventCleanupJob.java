package com.itting.activity.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;

import com.itting.activity.repository.ActivityEventRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 1년이 지난 행동 기록을 지운다(개인정보처리방침의 보관 기간). 주간 집계 결과는 따로 보관하므로 지난 숫자는 남는다.
 * 한 번에 오래 잠그지 않도록 {@value #BATCH_SIZE}줄씩 트랜잭션을 나눠 지운다.
 */
@Component
public class ActivityEventCleanupJob {

	/** 행동 기록을 두는 기간. */
	public static final Duration RETENTION = Duration.ofDays(365);

	static final int BATCH_SIZE = 1_000;

	private static final Logger log = LoggerFactory.getLogger(ActivityEventCleanupJob.class);

	private final ActivityEventRepository repository;

	private final TransactionTemplate transactionTemplate;

	private final Clock clock;

	public ActivityEventCleanupJob(ActivityEventRepository repository, TransactionTemplate transactionTemplate,
			Clock clock) {
		this.repository = repository;
		this.transactionTemplate = transactionTemplate;
		this.clock = clock;
	}

	/** 매일 04:40(한국 시간). */
	@Scheduled(cron = "0 40 4 * * *", zone = "Asia/Seoul")
	public void run() {
		int deleted = deleteExpired();
		log.info("1년이 지난 행동 기록 {}줄을 지웠습니다.", deleted);
	}

	/**
	 * @return 지운 줄 수
	 */
	public int deleteExpired() {
		Instant before = Instant.now(clock).minus(RETENTION);
		int total = 0;
		int deleted;
		do {
			deleted = transactionTemplate.execute(status -> repository.deleteCreatedBefore(before, BATCH_SIZE));
			total += deleted;
		}
		while (deleted == BATCH_SIZE);
		return total;
	}

}
