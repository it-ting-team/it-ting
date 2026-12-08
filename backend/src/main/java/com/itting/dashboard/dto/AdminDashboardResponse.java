package com.itting.dashboard.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

/**
 * {@code GET /api/v1/admin/dashboard}의 응답. 가입자와 방문자에서 관리자 계정은 뺀다. 날짜는 한국 시간으로 자른다.
 */
public record AdminDashboardResponse(
		@Schema(description = "가입자 수. 탈퇴하지 않은 계정이고 온보딩 중인 계정도 센다", example = "128") long totalUsers,
		@Schema(description = "오늘 가입한 수", example = "3") long newUsersToday,
		@Schema(description = "오늘 접속한 계정 수", example = "41") long visitorsToday,
		@Schema(description = "이번 주 월요일부터 오늘까지 하루라도 접속한 계정 수", example = "97") long visitorsThisWeek,
		@Schema(description = "아직 처리하지 않은 신고 대상의 수", example = "2") long openReportTargets,
		@Schema(description = "캠퍼스별 가입자. 캠퍼스 순서대로") List<CampusCount> campuses,
		@Schema(description = "기수별 가입자. 기수가 큰 것부터") List<GenerationCount> generations) {

	public record CampusCount(@Schema(example = "1") long campusId, @Schema(example = "서울") String name,
			@Schema(example = "60") long userCount) {
	}

	public record GenerationCount(@Schema(example = "15") int generation, @Schema(example = "70") long userCount) {
	}

}
