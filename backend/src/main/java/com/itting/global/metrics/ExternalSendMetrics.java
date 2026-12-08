package com.itting.global.metrics;

import java.util.concurrent.TimeUnit;

import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import org.springframework.stereotype.Component;

/**
 * 밖으로 보내는 일(메일, Mattermost)이 얼마나 걸리고 몇 번 실패했는지 센다
 * ({@code docs/infra/monitoring-metrics.md}의 "의존 서비스의 지연과 실패").
 *
 * <p>지표 이름은 {@code itting.external.send}이고 {@code target}(mail, mattermost)과
 * {@code result}(success, failure)로 나뉜다. 받는 사람이나 주소는 남기지 않는다.
 */
@Component
public class ExternalSendMetrics {

	public static final String NAME = "itting.external.send";

	public static final String MAIL = "mail";

	public static final String MATTERMOST = "mattermost";

	private final MeterRegistry registry;

	public ExternalSendMetrics(MeterRegistry registry) {
		this.registry = registry;
	}

	/** 보내기 한 번의 결과와 걸린 시간을 남긴다. {@code startNanos}는 보내기 직전의 {@link System#nanoTime()}. */
	public void record(String target, boolean success, long startNanos) {
		Timer.builder(NAME)
				.description("밖으로 보내는 일(메일, Mattermost)의 걸린 시간과 결과")
				.tag("target", target)
				.tag("result", success ? "success" : "failure")
				.register(registry)
				.record(System.nanoTime() - startNanos, TimeUnit.NANOSECONDS);
	}

}
