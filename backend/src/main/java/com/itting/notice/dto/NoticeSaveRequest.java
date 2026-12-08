package com.itting.notice.dto;

import com.itting.notice.domain.Notice;
import com.itting.notice.domain.NoticeCategory;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * 공지를 올리고 고칠 때의 본문. 제목과 본문의 앞뒤 공백은 뺀다.
 */
public record NoticeSaveRequest(
		@Schema(description = "분류. NOTICE(공지), UPDATE(업데이트), EVENT(이벤트)", example = "UPDATE")
		@NotNull(message = "필수 값입니다.") NoticeCategory category,
		@Schema(description = "제목. 1 ~ 100자", example = "모임 캘린더가 새로 생겼어요")
		@NotBlank(message = "필수 값입니다.")
		@Size(max = Notice.TITLE_MAX_LENGTH, message = "100자 이하로 써야 합니다.") String title,
		@Schema(description = "본문. 줄바꿈만 있는 글. 1 ~ 5000자", example = "내 모임에서 캘린더를 열 수 있어요.")
		@NotBlank(message = "필수 값입니다.")
		@Size(max = Notice.CONTENT_MAX_LENGTH, message = "5000자 이하로 써야 합니다.") String content) {

	public NoticeSaveRequest {
		title = title == null ? null : title.strip();
		content = content == null ? null : content.strip();
	}

}
