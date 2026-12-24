package com.itting.user.dto;

import com.itting.user.domain.UserProjectLink;
import io.swagger.v3.oas.annotations.media.Schema;

/** 땅굴에 올린 관통 프로젝트 링크 하나. 내 땅굴, 남의 땅굴, 들판의 입구가 주는 {@code projects}의 항목이다. */
public record ProjectLinkResponse(
		@Schema(description = "프로젝트 링크의 id. 내 정보를 저장할 때 이 값을 보내면 그 줄을 고친다", example = "3") Long id,
		@Schema(description = "제목. 1 ~ 30자", example = "잇팅") String title,
		@Schema(description = "한 줄 소개. 60자 이하. 쓰지 않았으면 null", example = "두더지로 만나는 SSAFY 친구 찾기", nullable = true) String summary,
		@Schema(description = "주소. http:// 또는 https://로 시작한다", example = "https://github.com/example/project") String url) {

	public static ProjectLinkResponse from(UserProjectLink link) {
		return new ProjectLinkResponse(link.getId(), link.getTitle(), link.getSummary(), link.getUrl());
	}

}
