package com.itting.dashboard.service;

import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.List;

import com.itting.dashboard.domain.WeeklyMetricValue;
import com.itting.dashboard.dto.WeeklyMetricsResponse;
import com.itting.dashboard.repository.WeeklyMetricQueryRepository;
import com.itting.dashboard.repository.WeeklyMetricRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 주간 지표의 집계와 조회({@code docs/spec/11-admin.md}의 "관리자 – 지표").
 *
 * <p>
 * 집계는 최근 {@value #REFRESH_WEEKS}주를 다시 센다. 7일 안의 재방문이나 4주차 잔존처럼 그 주가 끝난 뒤에야 정해지는 숫자가 있어
 * 지난 주도 다시 센다. 그보다 오래된 주는 건드리지 않으므로, 원본이 지워진 뒤에도 숫자가 남는다.
 */
@Service
public class WeeklyMetricService {

	/** 다시 세는 주의 수(이번 주 포함). 4주차 잔존이 정해지는 데 5주가 걸린다. */
	public static final int REFRESH_WEEKS = 6;

	private final WeeklyMetricQueryRepository queryRepository;

	private final WeeklyMetricRepository repository;

	private final TransactionTemplate transactionTemplate;

	private final Clock clock;

	public WeeklyMetricService(WeeklyMetricQueryRepository queryRepository, WeeklyMetricRepository repository,
			TransactionTemplate transactionTemplate, Clock clock) {
		this.queryRepository = queryRepository;
		this.repository = repository;
		this.transactionTemplate = transactionTemplate;
		this.clock = clock;
	}

	/**
	 * 최근 주를 다시 센다. 한 주씩 트랜잭션을 나눠, 그 주의 줄을 통째로 바꾼다.
	 *
	 * @return 다시 센 주의 수
	 */
	public int refresh() {
		Instant now = clock.instant();
		LocalDate thisWeek = weekOf(now);
		for (int back = 0; back < REFRESH_WEEKS; back++) {
			LocalDate week = thisWeek.minusWeeks(back);
			List<WeeklyMetricValue> values = queryRepository.calculate(week, now);
			transactionTemplate.executeWithoutResult(status -> repository.replaceWeek(week, values, now));
		}
		return REFRESH_WEEKS;
	}

	/**
	 * @param weeks 이번 주부터 거슬러 몇 주를 볼지
	 */
	public WeeklyMetricsResponse get(int weeks) {
		LocalDate thisWeek = weekOf(clock.instant());
		List<LocalDate> starts = java.util.stream.IntStream.range(0, weeks).mapToObj(thisWeek::minusWeeks).toList();
		List<WeeklyMetricRepository.Row> rows = repository.findSince(starts.get(starts.size() - 1));
		Instant computedAt = rows.stream().map(WeeklyMetricRepository.Row::computedAt).max(Instant::compareTo)
			.orElse(null);
		return new WeeklyMetricsResponse(starts, computedAt, rows.stream()
			.map(row -> new WeeklyMetricsResponse.Item(row.weekStart(), row.value().metric(),
					row.value().dimension(), row.value().numerator(), row.value().denominator(),
					row.value().value(), row.value().complete()))
			.toList());
	}

	private static LocalDate weekOf(Instant now) {
		return LocalDate.ofInstant(now, WeeklyMetricQueryRepository.ZONE)
			.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
	}

}
