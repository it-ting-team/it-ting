package com.itting.burrow.repository;

/** 학기의 한 층에 놓인 입구 수(캠퍼스-층 고르기). */
public record FloorBurrowCountRow(Long campusFloorId, long burrowCount) {
}
