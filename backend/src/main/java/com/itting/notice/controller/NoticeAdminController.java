package com.itting.notice.controller;

import com.itting.global.response.ApiResult;
import com.itting.notice.dto.NoticeResponse;
import com.itting.notice.dto.NoticeSaveRequest;
import com.itting.notice.service.NoticeAdminService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 관리자의 공지 작성 · 수정 · 삭제. {@code /api/v1/admin/**}는 관리자 역할만 부를 수 있다({@code SecurityConfig}).
 * 목록과 한 건 읽기는 사용자와 같은 {@code GET /api/v1/notices}를 쓴다.
 */
@Tag(name = "11 관리자", description = "공지. 관리자만 부를 수 있다")
@RestController
@RequestMapping("/api/v1/admin/notices")
public class NoticeAdminController {

	private final NoticeAdminService noticeAdminService;

	public NoticeAdminController(NoticeAdminService noticeAdminService) {
		this.noticeAdminService = noticeAdminService;
	}

	@Operation(summary = "공지 올리기",
			description = "공지를 올리고 모든 사용자에게 공지 알림을 보낸다. 올린 관리자와 공지 알림을 끈 사람은 받지 않는다.")
	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public ApiResult<NoticeResponse> create(@Parameter(hidden = true) @AuthenticationPrincipal Long adminId,
			@Valid @RequestBody NoticeSaveRequest request) {
		return ApiResult.ok(noticeAdminService.create(adminId, request));
	}

	@Operation(summary = "공지 고치기",
			description = "분류, 제목, 본문을 보낸 값으로 바꾼다. 올린 시각은 그대로이고 알림을 다시 보내지 않는다. "
					+ "없거나 삭제한 공지면 404 NOTICE_NOT_FOUND.")
	@PutMapping("/{noticeId}")
	public ApiResult<NoticeResponse> update(@Parameter(hidden = true) @AuthenticationPrincipal Long adminId,
			@Parameter(description = "공지의 id") @PathVariable Long noticeId,
			@Valid @RequestBody NoticeSaveRequest request) {
		return ApiResult.ok(noticeAdminService.update(adminId, noticeId, request));
	}

	@Operation(summary = "공지 지우기",
			description = "공지를 지운다. 목록에서 빠지고 상세는 404 NOTICE_NOT_FOUND가 된다. 이미 간 공지 알림은 그대로 둔다.")
	@DeleteMapping("/{noticeId}")
	public ApiResult<Void> delete(@Parameter(hidden = true) @AuthenticationPrincipal Long adminId,
			@Parameter(description = "공지의 id") @PathVariable Long noticeId) {
		noticeAdminService.delete(adminId, noticeId);
		return ApiResult.ok();
	}

}
