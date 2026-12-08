package com.itting.activity.dto;

import java.util.List;

import com.itting.activity.domain.ActivityEventName;
import com.itting.activity.service.VisitId;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * {@code POST /api/v1/activity-events}의 본문.
 *
 * @param visitId 방문 식별자. 화면이 탭을 열 때 만든 UUID(소문자)
 * @param events 한 번에 1 ~ {@value #MAX_EVENTS}개
 */
public record ActivityEventsRequest(
		@NotNull @Pattern(regexp = VisitId.PATTERN, message = "UUID 모양이어야 합니다.") String visitId,
		@NotEmpty @Size(max = MAX_EVENTS) List<@NotNull @Valid Event> events) {

	public static final int MAX_EVENTS = 20;

	/** 화면의 경로 틀이나 버튼 이름. 사람이 넣은 글이나 id가 들어오지 않게 글자를 좁힌다. */
	public static final String TARGET_PATTERN = "^[a-z0-9_./\\[\\]-]{1,80}$";

	/**
	 * @param name {@code SCREEN_VIEW}, {@code IMPRESSION}, {@code CLICK} 가운데 하나
	 * @param target 화면의 경로 틀(예: {@code /meetups/[id]})이나 버튼 · 카드의 이름(예: {@code landing.signup})
	 */
	public record Event(@NotNull ActivityEventName name,
			@NotNull @Pattern(regexp = TARGET_PATTERN,
					message = "영어 소문자, 숫자, _ . / [ ] - 로 80자까지입니다.") String target) {
	}

}
