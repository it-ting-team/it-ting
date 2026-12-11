package com.itting.burrow.service;

import java.time.Clock;
import java.time.LocalDate;

import com.itting.burrow.repository.BurrowVisitRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 보관 기간이 지난 땅굴 방문 기록을 지운다. "누가 누구의 땅굴에 갔는지"라 짧게 둔다(KAN-141, 개인정보처리방침의 보관 기간).
 * 한 번에 오래 잠그지 않도록 {@value #BATCH_SIZE}줄씩 트랜잭션을 나눠 지운다.
 */
@Component
public class BurrowVisitCleanupJob {

	/** 오늘(한국 시간)을 포함해 남겨 두는 날 수. 오늘이 12월 11일이면 12월 5일 ~ 11일이 남는다. */
	public static final int RETENTION_DAYS = 7;

	static final int BATCH_SIZE = 1_000;

	private static final Logger log = LoggerFactory.getLogger(BurrowVisitCleanupJob.class);

	private final BurrowVisitRepository repository;

	private final TransactionTemplate transactionTemplate;

	private final Clock clock;

	public BurrowVisitCleanupJob(BurrowVisitRepository repository, TransactionTemplate transactionTemplate,
			Clock clock) {
		this.repository = repository;
		this.transactionTemplate = transactionTemplate;
		this.clock = clock;
	}

	/** 매일 04:50(한국 시간). */
	@Scheduled(cron = "0 50 4 * * *", zone = "Asia/Seoul")
	public void run() {
		int deleted = deleteExpired();
		log.info("보관 기간이 지난 땅굴 방문 기록 {}줄을 지웠습니다.", deleted);
	}

	/**
	 * @return 지운 줄 수
	 */
	public int deleteExpired() {
		LocalDate before = LocalDate.ofInstant(clock.instant(), BurrowVisitService.ZONE).minusDays(RETENTION_DAYS - 1);
		int total = 0;
		int deleted;
		do {
			deleted = transactionTemplate.execute(status -> repository.deleteVisitedBefore(before, BATCH_SIZE));
			total += deleted;
		}
		while (deleted == BATCH_SIZE);
		return total;
	}

}
