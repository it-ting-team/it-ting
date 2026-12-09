package com.itting.user.dto;

import java.time.Instant;
import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * {@code GET /api/v1/admin/users/{userId}}의 {@code data}. 이메일, Mattermost ID 같은 계정 정보는 담지 않는다.
 */
public record AdminUserResponse(
		@Schema(description = "사용자 표시. 탈퇴한 사람은 id와 isWithdrawn만 값이 있다") UserDisplayResponse user,
		@Schema(description = "관리자인지. 관리자는 정지할 수 없다", example = "false") boolean isAdmin,
		@Schema(description = "지금 정지 중이면 그 기록. 아니면 null") Suspension currentSuspension,
		@Schema(description = "정지 기록. 최근 것부터. 지금 정지 중인 것도 들어 있다") List<Suspension> suspensions,
		@Schema(description = "관리자가 프로필 사진을 지운 기록. 최근 것부터") List<ProfileImageRemoval> profileImageRemovals) {

	/**
	 * 관리자가 프로필 사진을 지운 기록 하나.
	 */
	public record ProfileImageRemoval(
			@Schema(description = "기록의 id", example = "3") Long id,
			@Schema(description = "지운 사유", example = "다른 사람의 사진을 올림") String reason,
			@Schema(description = "지운 관리자") AdminName removedBy,
			@Schema(description = "지운 시각", example = "2026-12-09T03:00:00Z") Instant removedAt) {
	}

	/**
	 * 정지 기록 하나.
	 */
	public record Suspension(
			@Schema(description = "정지 기록의 id", example = "5") Long id,
			@Schema(description = "정지 사유. 고른 사유와 덧붙인 글", example = "스팸·홍보: 외부 판매 링크 반복") String reason,
			@Schema(description = "시작한 시각", example = "2026-12-08T03:00:00Z") Instant startsAt,
			@Schema(description = "끝나는 시각", example = "2026-12-15T03:00:00Z") Instant endsAt,
			@Schema(description = "정지한 관리자") AdminName imposedBy,
			@Schema(description = "지금 정지 중인지", example = "true") boolean isActive,
			@Schema(description = "관리자가 해제한 시각. 해제하지 않았으면 null") Instant liftedAt,
			@Schema(description = "해제한 관리자. 해제하지 않았으면 null") AdminName liftedBy,
			@Schema(description = "해제 사유. 해제하지 않았으면 null") String liftReason) {
	}

	/**
	 * 조치한 관리자.
	 */
	public record AdminName(
			@Schema(description = "관리자 계정의 id", example = "1") Long id,
			@Schema(description = "닉네임. 탈퇴했으면 null", example = "운영두더지") String nickname) {
	}

}
