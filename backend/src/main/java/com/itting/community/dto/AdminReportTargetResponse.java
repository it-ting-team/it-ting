package com.itting.community.dto;

import java.time.Instant;
import java.util.List;

import com.itting.community.domain.ReportHandling;
import com.itting.community.domain.ReportReason;
import com.itting.community.domain.ReportTargetState;
import com.itting.community.domain.ReportTargetStatus;
import com.itting.community.domain.ReportTargetType;
import com.itting.user.dto.UserDisplayResponse;
import io.swagger.v3.oas.annotations.media.Schema;

/**
 * 관리자에게 보여 주는 신고 대상 하나. 신고 한 건이 아니라 대상(글 · 댓글 · 방명록 글 · 사용자)마다 한 줄이다.
 * 계정 정보(이메일, Mattermost ID)는 담지 않는다. 신고한 사람은 여기에 담지 않고 상세의 신고마다 준다
 * ({@link AdminReportTargetDetailResponse.ReportItem}).
 */
public record AdminReportTargetResponse(
		@Schema(description = "POST(글), COMMENT(댓글이나 답글), MEMBER(사용자), GUESTBOOK(방명록 글)",
				example = "POST") ReportTargetType targetType,
		@Schema(description = "대상의 id", example = "903") Long targetId,
		@Schema(description = "대상의 지금 상태. PUBLIC(보임), HIDDEN(신고로 가려짐), DELETED(지워짐). 사용자는 늘 PUBLIC",
				example = "HIDDEN") ReportTargetState targetState,
		@Schema(description = "글이면 그 글의 id, 댓글이면 달린 글의 id. 그 밖에는 null", example = "41") Long postId,
		@Schema(description = "글의 지금 제목. 글이 아니면 null", example = "주말 러닝 모임 후기") String title,
		@Schema(description = "글 · 댓글 · 방명록 글의 지금 본문. 사용자이거나 지운 방명록 글이면 null") String content,
		@Schema(description = "대상을 쓴 사람(사용자 신고면 그 사용자)의 사용자 표시. 지운 방명록 글처럼 알 수 없으면 null")
		UserDisplayResponse owner,
		@Schema(description = "그 사람의 이전 이력. owner가 null이면 null") OwnerHistory ownerHistory,
		@Schema(description = "신고 사유. 겹치는 것은 한 번만, 처음 들어온 순서") List<ReportReason> reasons,
		@Schema(description = "status가 OPEN이면 아직 닫지 않은 신고 수, CLOSED면 지금까지 받은 신고 수", example = "3")
		int reportCount,
		@Schema(description = "가장 최근에 신고받은 시각", example = "2026-12-08T02:10:11Z") Instant lastReportedAt,
		@Schema(description = "OPEN(닫지 않은 신고가 있음), CLOSED(모두 닫음)", example = "OPEN") ReportTargetStatus status,
		@Schema(description = "지금 할 수 있는 처리. RESTORE(복구), DELETE(삭제), DISMISS(문제없음). CLOSED면 비어 있다")
		List<ReportHandling> allowedActions,
		@Schema(description = "가장 최근 처리. 처리한 적이 없으면 null") Handling lastAction) {

	/**
	 * 대상을 쓴 사람의 이전 이력.
	 */
	public record OwnerHistory(
			@Schema(description = "이 사람의 글 · 댓글 · 방명록 글이 신고로 삭제된 횟수(대상 수)", example = "1") int actionedCount,
			@Schema(description = "이 사람이 정지된 횟수. 해제한 정지도 센다", example = "0") int suspensionCount) {
	}

	/**
	 * 관리자의 처리 한 번.
	 */
	public record Handling(
			@Schema(description = "RESTORE(복구), DELETE(삭제), DISMISS(문제없음)", example = "RESTORE") ReportHandling action,
			@Schema(description = "처리 사유", example = "문제없는 글") String reason,
			@Schema(description = "처리한 관리자") Admin admin,
			@Schema(description = "처리한 시각", example = "2026-12-08T03:00:00Z") Instant createdAt) {
	}

	/**
	 * 처리한 관리자.
	 */
	public record Admin(
			@Schema(description = "관리자 계정의 id", example = "1") Long id,
			@Schema(description = "닉네임. 탈퇴했으면 null", example = "운영두더지") String nickname) {
	}

}
