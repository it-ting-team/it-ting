package com.itting.global.metrics;

import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Supplier;

import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import org.aopalliance.intercept.MethodInterceptor;
import org.aopalliance.intercept.MethodInvocation;
import org.springframework.aop.Advisor;
import org.springframework.aop.support.DefaultPointcutAdvisor;
import org.springframework.aop.support.annotation.AnnotationMatchingPointcut;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Role;
import org.springframework.scheduling.annotation.Scheduled;

/**
 * 예약 작업({@code @Scheduled})이 마지막으로 끝난 시각과 실패 횟수를 지표로 남긴다
 * ({@code docs/infra/monitoring-metrics.md}의 "예약 작업의 마지막 성공").
 *
 * <p>예약 작업은 멈춰도 API 오류로 드러나지 않는다. 서버의 감시 스크립트가 이 값을 읽어 오래 돌지 않은 작업을 알린다.
 *
 * <ul>
 * <li>{@code itting.job.last.success}: 작업이 예외 없이 끝난 마지막 시각(1970년부터의 초). 한 번도 끝나지 않았으면 없다.
 * <li>{@code itting.job.failures}: 예외로 끝난 횟수.
 * </ul>
 *
 * 둘 다 {@code job} 태그가 {@code 클래스이름.메서드이름}이다. 서버를 다시 띄우면 처음부터 센다.
 */
@Configuration
public class ScheduledJobMetricsConfig {

	public static final String LAST_SUCCESS = "itting.job.last.success";

	public static final String FAILURES = "itting.job.failures";

	@Bean
	@Role(BeanDefinition.ROLE_INFRASTRUCTURE)
	static Advisor scheduledJobMetricsAdvisor(ObjectProvider<MeterRegistry> registry) {
		// 지표 저장소는 작업이 처음 돌 때 꺼낸다. 여기서 바로 꺼내면 다른 빈보다 먼저 만들어져 설정이 덜 붙는다.
		return new DefaultPointcutAdvisor(AnnotationMatchingPointcut.forMethodAnnotation(Scheduled.class),
				new ScheduledJobMetricsInterceptor(registry::getObject));
	}

	static class ScheduledJobMetricsInterceptor implements MethodInterceptor {

		private final ConcurrentHashMap<String, AtomicLong> lastSuccess = new ConcurrentHashMap<>();

		private final Supplier<MeterRegistry> registry;

		ScheduledJobMetricsInterceptor(Supplier<MeterRegistry> registry) {
			this.registry = registry;
		}

		@Override
		public Object invoke(MethodInvocation invocation) throws Throwable {
			String job = invocation.getMethod().getDeclaringClass().getSimpleName() + "."
					+ invocation.getMethod().getName();
			try {
				Object result = invocation.proceed();
				lastSuccess.computeIfAbsent(job, this::register)
						.set(Instant.now().getEpochSecond());
				return result;
			}
			catch (Throwable e) {
				registry.get().counter(FAILURES, "job", job).increment();
				throw e;
			}
		}

		private AtomicLong register(String job) {
			AtomicLong holder = new AtomicLong();
			Gauge.builder(LAST_SUCCESS, holder, AtomicLong::doubleValue)
					.description("예약 작업이 예외 없이 끝난 마지막 시각(1970년부터의 초)")
					.tag("job", job)
					.strongReference(true)
					.register(registry.get());
			return holder;
		}

	}

}
