package com.itting.global.security;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * {@link SuspensionInterceptor}와 {@link AccountStepInterceptor}를 이 순서로 {@code /api/**}에 건다.
 * {@link AdminRoleInterceptor}는 그 사이에서 관리자 API에만 건다.
 */
@Configuration
public class AccountStepConfig implements WebMvcConfigurer {

	private final SuspensionInterceptor suspensionInterceptor;

	private final AccountStepInterceptor accountStepInterceptor;

	private final VisitInterceptor visitInterceptor;

	private final AdminRoleInterceptor adminRoleInterceptor;

	public AccountStepConfig(SuspensionInterceptor suspensionInterceptor,
			AccountStepInterceptor accountStepInterceptor, VisitInterceptor visitInterceptor,
			AdminRoleInterceptor adminRoleInterceptor) {
		this.adminRoleInterceptor = adminRoleInterceptor;
		this.visitInterceptor = visitInterceptor;
		this.suspensionInterceptor = suspensionInterceptor;
		this.accountStepInterceptor = accountStepInterceptor;
	}

	@Override
	public void addInterceptors(InterceptorRegistry registry) {
		registry.addInterceptor(suspensionInterceptor).addPathPatterns("/api/**");
		registry.addInterceptor(adminRoleInterceptor).addPathPatterns(SecurityConfig.ADMIN_API);
		registry.addInterceptor(accountStepInterceptor).addPathPatterns("/api/**");
		registry.addInterceptor(visitInterceptor).addPathPatterns("/api/**");
	}

}
