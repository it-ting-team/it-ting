package com.itting.dashboard.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * 주간 지표를 매일 다시 센다. 이번 주의 숫자도 하루에 한 번 새로 나온다.
 * 정리 작업(알림 04:00, 삭제한 글 04:30, 행동 기록 04:40)이 끝난 뒤에 돈다.
 */
@Component
public class WeeklyMetricJob {

	private static final Logger log = LoggerFactory.getLogger(WeeklyMetricJob.class);

	private final WeeklyMetricService weeklyMetricService;

	public WeeklyMetricJob(WeeklyMetricService weeklyMetricService) {
		this.weeklyMetricService = weeklyMetricService;
	}

	/** 매일 05:10(한국 시간). */
	@Scheduled(cron = "0 10 5 * * *", zone = "Asia/Seoul")
	public void run() {
		int weeks = weeklyMetricService.refresh();
		log.info("주간 지표 {}주를 다시 셌습니다.", weeks);
	}

}
