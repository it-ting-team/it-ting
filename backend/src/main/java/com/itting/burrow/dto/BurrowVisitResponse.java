package com.itting.burrow.dto;

import java.util.List;

import com.itting.burrow.dto.MyBurrowResponse.AnswerResponse;
import com.itting.burrow.dto.MyBurrowResponse.EntranceResponse;
import com.itting.interest.dto.InterestTagResponse;
import com.itting.user.dto.ProjectLinkResponse;
import com.itting.user.dto.UserDisplayResponse;
import io.swagger.v3.oas.annotations.media.Schema;

public record BurrowVisitResponse(Long burrowId, boolean isMine, UserDisplayResponse owner,
		@Schema(description = "주인의 자기소개. 쓰지 않았으면 null", nullable = true) String intro,
		@Schema(description = "주인이 고른 벽지의 코드. 고르지 않았으면 null이고 대표 관심사로 그린다", example = "WALLPAPER_02_STARS", nullable = true) String wallpaper,
		List<InterestTagResponse> interests, List<AnswerResponse> answers,
		@Schema(description = "주인이 올린 관통 프로젝트 링크. 보이는 순서이고, 없으면 빈 목록") List<ProjectLinkResponse> projects,
		long guestbookCount,
		@Schema(description = "요청자가 이 땅굴을 단골로 담았는지") boolean isRegular,
		ChatResponse chat, EntranceResponse entrance) {

	public record ChatResponse(
			@Schema(description = "대화 상태. 내 땅굴이면 NONE") ChatStatus status,
			@Schema(description = "대화방 id. CHATTING이 아니면 null", nullable = true) Long chatRoomId) {
	}

	public enum ChatStatus {
		CHATTING, REQUEST_SENT, REQUEST_RECEIVED, NONE
	}

}
