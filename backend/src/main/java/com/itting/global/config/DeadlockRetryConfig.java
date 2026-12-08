package com.itting.global.config;

import com.itting.global.error.BusinessException;
import com.itting.global.error.CommonErrorCode;
import java.sql.SQLException;
import java.util.concurrent.ThreadLocalRandom;
import org.aopalliance.intercept.MethodInterceptor;
import org.aopalliance.intercept.MethodInvocation;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.aop.Advisor;
import org.springframework.aop.ProxyMethodInvocation;
import org.springframework.aop.support.ComposablePointcut;
import org.springframework.aop.support.DefaultPointcutAdvisor;
import org.springframework.aop.support.annotation.AnnotationMatchingPointcut;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Role;
import org.springframework.core.Ordered;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * DB 교착으로 끊긴 트랜잭션을 다시 한다({@code docs/api-convention.md}의 "DB 교착").
 *
 * <p>같은 줄을 서로 다른 순서로 잠그는 요청이 겹치면 MySQL이 한쪽을 끊고 그 트랜잭션을 모두 되돌린다. 그래서 가장 바깥
 * {@code @Transactional} 메서드를 처음부터 다시 불러도 된다. 트랜잭션 처리보다 바깥에서 감싸고({@link Ordered#HIGHEST_PRECEDENCE}),
 * 이미 트랜잭션 안이면(안쪽 메서드) 아무것도 하지 않는다.
 *
 * <ul>
 * <li>교착(MySQL 오류 1213)만 다시 한다. 모두 {@value #MAX_ATTEMPTS}번까지 하고, 사이에 잠깐 쉰다.
 * <li>그래도 교착이면 {@code 503 SERVER_BUSY}로 답한다.
 * <li>잠금을 기다리다 시간이 넘은 것(1205)은 다시 하지 않는다. {@code GlobalExceptionHandler}가 {@code 503 SERVER_BUSY}로 바꾼다.
 * </ul>
 *
 * <p>트랜잭션 안에서 바깥으로 보내는 일(메일, 웹후크, 파일)을 하면 다시 할 때 두 번 나간다. 그런 일은 트랜잭션 밖이나 커밋 뒤에 한다.
 */
@Configuration
public class DeadlockRetryConfig {

	static final int MAX_ATTEMPTS = 3;

	private static final int MYSQL_DEADLOCK = 1213;

	private static final Logger log = LoggerFactory.getLogger(DeadlockRetryConfig.class);

	@Bean
	@Role(BeanDefinition.ROLE_INFRASTRUCTURE)
	static Advisor deadlockRetryAdvisor() {
		ComposablePointcut transactional = new ComposablePointcut(new AnnotationMatchingPointcut(Transactional.class, true))
			.union(AnnotationMatchingPointcut.forMethodAnnotation(Transactional.class));
		DefaultPointcutAdvisor advisor = new DefaultPointcutAdvisor(transactional, new DeadlockRetryInterceptor());
		advisor.setOrder(Ordered.HIGHEST_PRECEDENCE);
		return advisor;
	}

	/** 원인을 따라가며 MySQL의 교착 오류인지 본다. 스프링과 Hibernate가 어떤 예외로 감쌌는지에 기대지 않는다. */
	public static boolean isDeadlock(Throwable e) {
		for (Throwable cause = e; cause != null; cause = cause.getCause()) {
			if (cause instanceof SQLException sql && sql.getErrorCode() == MYSQL_DEADLOCK) {
				return true;
			}
			if (cause.getCause() == cause) {
				break;
			}
		}
		return false;
	}

	static class DeadlockRetryInterceptor implements MethodInterceptor {

		@Override
		public Object invoke(MethodInvocation invocation) throws Throwable {
			if (TransactionSynchronizationManager.isActualTransactionActive()
					|| !(invocation instanceof ProxyMethodInvocation proxyInvocation)) {
				return invocation.proceed();
			}
			for (int attempt = 1;; attempt++) {
				try {
					// 한 번 쓴 호출은 다시 쓸 수 없어 매번 복사해 부른다.
					return proxyInvocation.invocableClone().proceed();
				}
				catch (RuntimeException e) {
					if (!isDeadlock(e)) {
						throw e;
					}
					String method = invocation.getMethod().getDeclaringClass().getSimpleName() + "."
							+ invocation.getMethod().getName();
					if (attempt >= MAX_ATTEMPTS) {
						log.warn("DB 교착: {}을(를) {}번 했지만 끝내지 못했습니다.", method, attempt);
						throw new BusinessException(CommonErrorCode.SERVER_BUSY);
					}
					log.info("DB 교착: {}을(를) 다시 합니다({}번째).", method, attempt + 1);
					pause();
				}
			}
		}

		/** 같은 상대와 바로 다시 부딪히지 않게 50 ~ 150ms를 무작위로 쉰다. */
		private static void pause() {
			try {
				Thread.sleep(ThreadLocalRandom.current().nextLong(50, 151));
			}
			catch (InterruptedException e) {
				Thread.currentThread().interrupt();
				throw new BusinessException(CommonErrorCode.SERVER_BUSY);
			}
		}

	}

}
