package com.itting.burrow.controller;

import com.itting.burrow.dto.BurrowUpdateRequest;
import com.itting.burrow.dto.BurrowWallpaperResponse;
import com.itting.burrow.dto.MyBurrowResponse;
import com.itting.burrow.dto.TodayVisitorCountResponse;
import com.itting.burrow.service.BurrowService;
import com.itting.burrow.service.BurrowVisitService;
import com.itting.burrow.service.MyBurrowService;
import com.itting.global.response.ApiResult;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "04 내 땅굴", description = "내 땅굴 조회, 두더지 · 땅굴 벽지 · 내 정보 저장, 방명록 목록 · 삭제")
@RestController
@RequestMapping("/api/v1/me/burrow")
public class MyBurrowController {

	private final MyBurrowService myBurrowService;

	private final BurrowVisitService burrowVisitService;

	private final BurrowService burrowService;

	public MyBurrowController(MyBurrowService myBurrowService, BurrowVisitService burrowVisitService,
			BurrowService burrowService) {
		this.myBurrowService = myBurrowService;
		this.burrowVisitService = burrowVisitService;
		this.burrowService = burrowService;
	}

	@Operation(summary = "내 땅굴",
			description = "내 땅굴과 내 정보 카드에 보여 줄 값을 한 번에 준다. 꾸미기 모드와 내 정보 수정도 이 값을 지금 값으로 쓴다. "
					+ "로그인이 필요하다.")
	@GetMapping
	public ApiResult<MyBurrowResponse> getMyBurrow(@Parameter(hidden = true) @AuthenticationPrincipal Long userId) {
		return ApiResult.ok(myBurrowService.getMyBurrow(userId));
	}

	@Operation(summary = "땅굴 벽지 저장",
			description = "꾸미기 모드에서 고른 벽지를 저장하고 저장한 값을 준다. wallpaper 키를 꼭 보낸다. "
					+ "null을 보내면 고른 벽지를 비워 대표 관심사를 따르게 한다(\"자동\"). 벽지 코드는 모양만 검사한다. "
					+ "로그인이 필요하다(KAN-161).")
	@PatchMapping
	public ApiResult<BurrowWallpaperResponse> changeWallpaper(
			@Parameter(hidden = true) @AuthenticationPrincipal Long userId,
			@Valid @RequestBody BurrowUpdateRequest body) {
		return ApiResult.ok(burrowService.changeWallpaper(userId, body));
	}

	@Operation(summary = "내 땅굴 오늘 방문자 수",
			description = "오늘(한국 시간) 내 땅굴에 다녀간 사람 수를 준다. 같은 사람은 하루 한 번만 세고 나는 세지 않는다. "
					+ "누가 다녀갔는지는 주지 않는다. 로그인이 필요하다. 내 땅굴의 \"방문자수\" 배지에 쓴다(KAN-141).")
	@GetMapping("/today-visitors")
	public ApiResult<TodayVisitorCountResponse> getTodayVisitorCount(
			@Parameter(hidden = true) @AuthenticationPrincipal Long userId) {
		return ApiResult.ok(burrowVisitService.countToday(userId));
	}

}
