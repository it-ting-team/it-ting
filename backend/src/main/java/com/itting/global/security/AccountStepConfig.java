package com.itting.global.security;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** {@link SuspensionInterceptor}와 {@link AccountStepInterceptor}를 이 순서로 {@code /api/**}에 건다. */
@Configuration
public class AccountStepConfig implements WebMvcConfigurer {

	private final SuspensionInterceptor suspensionInterceptor;

	private final AccountStepInterceptor accountStepInterceptor;

	public AccountStepConfig(SuspensionInterceptor suspensionInterceptor,
			AccountStepInterceptor accountStepInterceptor) {
		this.suspensionInterceptor = suspensionInterceptor;
		this.accountStepInterceptor = accountStepInterceptor;
	}

	@Override
	public void addInterceptors(InterceptorRegistry registry) {
		registry.addInterceptor(suspensionInterceptor).addPathPatterns("/api/**");
		registry.addInterceptor(accountStepInterceptor).addPathPatterns("/api/**");
	}

}
