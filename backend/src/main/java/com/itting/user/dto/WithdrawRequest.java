package com.itting.user.dto;

import com.itting.global.validation.CodePointLength;
import com.itting.user.domain.UserWithdrawal;
import com.itting.user.domain.WithdrawalReason;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

/**
 * {@code POST /api/v1/me/withdraw}의 본문. "동의" 체크는 보내지 않는다. 프론트엔드가 체크해야 버튼을 켠다.
 *
 * @param password 지금 쓰는 비밀번호. 비밀번호가 있는 계정은 반드시 보낸다(없으면 {@code INVALID_INPUT}). Google로만 가입한 계정은
 *        보내지 않는다
 * @param reason 탈퇴 사유. 반드시 고른다. 없거나 목록에 없는 값이면 {@code INVALID_INPUT}
 * @param reasonDetail "기타"의 글. {@code reason}이 {@code ETC}이면 앞뒤 공백을 뺀 1 ~ 200자로 반드시 보낸다. 그 밖에는 보내도
 *        저장하지 않는다
 */
public record WithdrawRequest(
		@Schema(description = "지금 쓰는 비밀번호. 비밀번호가 있는 계정은 반드시 보낸다. Google로만 가입한 계정은 보내지 않는다",
				example = "mole1234!", nullable = true) String password,
		@Schema(description = "탈퇴 사유. 반드시 고른다", example = "COURSE_ENDED")
		@NotNull(message = "탈퇴 사유를 골라 주세요.") WithdrawalReason reason,
		@Schema(description = "기타 사유의 글. reason이 ETC면 1 ~ 200자로 반드시 보낸다. 그 밖에는 보내도 저장하지 않는다",
				example = "알림이 너무 많아요", nullable = true)
		@CodePointLength(max = UserWithdrawal.REASON_DETAIL_MAX_LENGTH, message = "200자 이하로 써야 합니다.")
		String reasonDetail) {
}
