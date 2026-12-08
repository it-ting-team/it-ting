package com.itting.dashboard.service;

import com.itting.community.domain.ReportTargetStatus;
import com.itting.community.repository.ReportAdminQueryRepository;
import com.itting.dashboard.dto.AdminDashboardResponse;
import com.itting.dashboard.repository.DashboardQueryRepository;
import com.itting.user.repository.UserVisitRepository;
import com.itting.user.service.UserVisitService;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 관리자 현황. 읽기만 한다. "오늘"과 "이번 주"(월요일부터)는 한국 시간으로 자른다.
 */
@Service
@Transactional(readOnly = true)
public class DashboardAdminService {

	private final DashboardQueryRepository dashboardQueryRepository;

	private final UserVisitRepository userVisitRepository;

	private final ReportAdminQueryRepository reportAdminQueryRepository;

	private final Clock clock;

	public DashboardAdminService(DashboardQueryRepository dashboardQueryRepository,
			UserVisitRepository userVisitRepository, ReportAdminQueryRepository reportAdminQueryRepository,
			Clock clock) {
		this.dashboardQueryRepository = dashboardQueryRepository;
		this.userVisitRepository = userVisitRepository;
		this.reportAdminQueryRepository = reportAdminQueryRepository;
		this.clock = clock;
	}

	public AdminDashboardResponse getDashboard() {
		LocalDate today = LocalDate.ofInstant(clock.instant(), UserVisitService.ZONE);
		LocalDate monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
		return new AdminDashboardResponse(dashboardQueryRepository.countUsers(),
				dashboardQueryRepository.countUsersCreatedSince(today.atStartOfDay(UserVisitService.ZONE).toInstant()),
				userVisitRepository.countVisitors(today, today), userVisitRepository.countVisitors(monday, today),
				reportAdminQueryRepository.countTargets(ReportTargetStatus.OPEN, null),
				dashboardQueryRepository.countByCampus(), dashboardQueryRepository.countByGeneration());
	}

}
