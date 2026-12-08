package com.itting.question.dto;

import com.itting.question.domain.IntroQuestion;
import com.itting.question.domain.IntroQuestionType;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * 자기소개 질문을 더하고 고칠 때의 본문. 문구의 앞뒤 공백은 뺀다.
 */
public record IntroQuestionSaveRequest(
		@Schema(description = "INTEREST(관심사 질문), TMI 가운데 하나", example = "INTEREST")
		@NotNull(message = "필수 값입니다.") IntroQuestionType type,
		@Schema(description = "관심사 질문이 딸릴 대분류의 id. 관심사 질문이면 꼭 보내고, TMI 질문이면 null", example = "1",
				nullable = true) Long interestCategoryId,
		@Schema(description = "질문 문구. 1 ~ 100자", example = "요즘 가장 자주 가는 맛집이나 카페는?")
		@NotBlank(message = "필수 값입니다.")
		@Size(max = IntroQuestion.CONTENT_MAX_LENGTH, message = "100자 이하로 써야 합니다.") String content) {

	public IntroQuestionSaveRequest {
		content = content == null ? null : content.strip();
	}

}
