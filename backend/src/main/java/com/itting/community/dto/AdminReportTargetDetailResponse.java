package com.itting.community.dto;

import java.time.Instant;
import java.util.List;

import com.itting.community.domain.ReportReason;
import com.itting.community.dto.AdminReportTargetResponse.Admin;
import com.itting.user.dto.UserDisplayResponse;
import io.swagger.v3.oas.annotations.media.Schema;

/**
 * {@code GET /api/v1/admin/report-targets/{targetType}/{targetId}}의 {@code data}. 목록의 한 줄에 고치기 전 버전, 신고 하나하나와
 * 신고한 사람, 복구 기록을 더한다.
 */
public record AdminReportTargetDetailResponse(
		@Schema(description = "목록의 한 줄과 같은 모양") AdminReportTargetResponse target,
		@Schema(description = "글 · 댓글의 버전. 번호 순(1이 처음 쓴 것). 그 밖의 대상은 비어 있다") List<Version> versions,
		@Schema(description = "이 대상이 받은 신고. 접수한 순서") List<ReportItem> reports,
		@Schema(description = "이 대상을 복구한 기록. 오래된 것부터") List<Restore> restores) {

	/**
	 * 글 · 댓글의 버전 하나.
	 */
	public record Version(
			@Schema(description = "버전 번호. 1부터", example = "2") int version,
			@Schema(description = "그 버전의 제목. 댓글이면 null") String title,
			@Schema(description = "그 버전의 본문") String content,
			@Schema(description = "그 버전을 쓴 시각", example = "2026-12-07T11:00:00Z") Instant createdAt) {
	}

	/**
	 * 신고 한 건. 신고한 사람은 사용자 표시로 주고 이메일 같은 계정 정보는 담지 않는다.
	 */
	public record ReportItem(
			@Schema(description = "신고의 id", example = "17") Long id,
			@Schema(description = "신고한 사람의 사용자 표시. 탈퇴했으면 id와 isWithdrawn만 값이 있다. "
					+ "부른 관리자가 이 대상의 신고당한 사람이거나, 신고당한 사람을 알 수 없는 대상(지워진 방명록 글)이면 null")
			UserDisplayResponse reporter,
			@Schema(description = "SPAM, ABUSE, OBSCENE, ETC", example = "ETC") ReportReason reason,
			@Schema(description = "기타 사유. reason이 ETC일 때만 있다") String detail,
			@Schema(description = "신고 당시 보이던 버전의 번호. 글 · 댓글에만 있다", example = "1") Integer targetVersion,
			@Schema(description = "접수한 시각", example = "2026-12-08T02:10:11Z") Instant createdAt,
			@Schema(description = "이 신고를 닫은 처리. 아직 닫지 않았으면 null") Closing closing) {
	}

	/**
	 * 신고를 닫은 처리.
	 */
	public record Closing(
			@Schema(description = "ACTIONED(대상을 지우고 닫음), DISMISSED(대상을 두거나 복구하고 닫음)",
					example = "DISMISSED") String result,
			@Schema(description = "처리 사유") String reason,
			@Schema(description = "처리한 관리자") Admin admin,
			@Schema(description = "처리한 시각", example = "2026-12-08T03:00:00Z") Instant createdAt) {
	}

	/**
	 * 복구 한 번.
	 */
	public record Restore(
			@Schema(description = "복구 사유") String reason,
			@Schema(description = "복구한 관리자") Admin admin,
			@Schema(description = "복구한 시각", example = "2026-12-08T03:00:00Z") Instant createdAt) {
	}

}
