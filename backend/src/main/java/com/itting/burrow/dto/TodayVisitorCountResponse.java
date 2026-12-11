package com.itting.burrow.dto;

/**
 * 오늘(한국 시간) 내 땅굴에 다녀간 사람 수({@code GET /api/v1/me/burrow/today-visitors}). 누가 다녀갔는지는 담지 않는다.
 */
public record TodayVisitorCountResponse(long count) {
}
