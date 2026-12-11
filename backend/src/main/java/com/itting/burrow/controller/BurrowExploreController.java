package com.itting.burrow.controller;

import com.itting.burrow.dto.BurrowVisitResponse;
import com.itting.burrow.dto.FieldDetailResponse;
import com.itting.burrow.dto.FieldListResponse;
import com.itting.burrow.service.BurrowExploreService;
import com.itting.burrow.service.BurrowVisitService;
import com.itting.global.response.ApiResult;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "05 탐색 · 방문", description = "들판 조회, 새 학기 이사, 땅굴 방문")
@RestController
@RequestMapping("/api/v1")
public class BurrowExploreController {

	private final BurrowExploreService exploreService;

	private final BurrowVisitService visitService;

	public BurrowExploreController(BurrowExploreService exploreService, BurrowVisitService visitService) {
		this.exploreService = exploreService;
		this.visitService = visitService;
	}

	@Operation(summary = "학기별 들판 목록", description = "땅굴이 하나 이상 있는 캠퍼스-층과 그 층의 땅굴 수를 준다. 빈 층은 빼고 캠퍼스 목록 순서를 따른다.")
	@GetMapping("/terms/{termId}/fields")
	public ApiResult<FieldListResponse> getFields(@PathVariable Long termId) {
		return ApiResult.ok(exploreService.getFields(termId));
	}

	@Operation(summary = "들판과 입구 조회", description = "들판 한 곳의 모든 입구와 방노트의 내용을 자리 번호 순으로 준다.")
	@GetMapping("/terms/{termId}/fields/{campusFloorId}")
	public ApiResult<FieldDetailResponse> getField(@Parameter(hidden = true) @AuthenticationPrincipal Long userId,
			@PathVariable Long termId, @PathVariable Long campusFloorId) {
		return ApiResult.ok(exploreService.getField(userId, termId, campusFloorId));
	}

	@Operation(summary = "땅굴 방문", description = "방문 화면과 방노트의 값, 공개 방명록 글 수를 준다.")
	@GetMapping("/users/{userId}/burrow")
	public ApiResult<BurrowVisitResponse> visit(@Parameter(hidden = true) @AuthenticationPrincipal Long userId,
			@PathVariable("userId") Long ownerId) {
		return ApiResult.ok(exploreService.visit(userId, ownerId));
	}

	@Operation(summary = "땅굴 방문 남기기",
			description = "오늘(한국 시간) 이 땅굴에 다녀간 것으로 남긴다. 같은 날 다시 불러도 한 번이다. 내 땅굴이면 남기지 않고 성공으로 답한다. "
					+ "땅굴 주인의 오늘 방문자 수에만 쓰고, 누가 다녀갔는지는 어디에도 주지 않는다.")
	@PostMapping("/burrows/{burrowId}/visits")
	public ApiResult<Void> recordVisit(@Parameter(hidden = true) @AuthenticationPrincipal Long userId,
			@PathVariable Long burrowId) {
		visitService.record(userId, burrowId);
		return ApiResult.ok();
	}

}
