package com.itting.global.metrics;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;

import com.itting.global.metrics.ScheduledJobMetricsConfig.ScheduledJobMetricsInterceptor;
import com.itting.notification.service.NotificationCleanupJob;
import com.itting.support.TestcontainersConfiguration;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.aopalliance.intercept.MethodInvocation;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.aop.support.AopUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

/** 예약 작업이 끝나면 마지막 성공 시각이, 예외로 끝나면 실패 횟수가 지표로 남는다. */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class ScheduledJobMetricsTests {

	@Autowired
	NotificationCleanupJob cleanupJob;

	@Autowired
	MeterRegistry meterRegistry;

	@Test
	void 예약_작업이_끝나면_마지막_성공_시각이_남는다() {
		long before = Instant.now().getEpochSecond();

		cleanupJob.run();

		assertThat(AopUtils.isAopProxy(cleanupJob)).isTrue();
		Gauge gauge = meterRegistry.find(ScheduledJobMetricsConfig.LAST_SUCCESS)
				.tag("job", "NotificationCleanupJob.run")
				.gauge();
		assertThat(gauge).isNotNull();
		assertThat(gauge.value()).isGreaterThanOrEqualTo(before);
	}

	@Test
	void 예외로_끝나면_실패를_세고_성공_시각은_남기지_않는다() throws Throwable {
		SimpleMeterRegistry registry = new SimpleMeterRegistry();
		MethodInvocation invocation = Mockito.mock(MethodInvocation.class);
		Mockito.when(invocation.getMethod()).thenReturn(FailingJob.class.getDeclaredMethod("run"));
		Mockito.when(invocation.proceed()).thenThrow(new IllegalStateException("실패"));

		assertThatThrownBy(() -> new ScheduledJobMetricsInterceptor(() -> registry).invoke(invocation))
				.isInstanceOf(IllegalStateException.class);

		assertThat(registry.get(ScheduledJobMetricsConfig.FAILURES).tag("job", "FailingJob.run").counter().count())
				.isEqualTo(1.0);
		assertThat(registry.find(ScheduledJobMetricsConfig.LAST_SUCCESS).tag("job", "FailingJob.run").gauge())
				.isNull();
	}

	static class FailingJob {

		void run() {
		}

	}

}
