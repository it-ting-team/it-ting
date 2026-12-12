package com.itting.burrow.service;

/**
 * 들판에 땅굴 입구가 생기거나 사라졌다(온보딩 확정, 층 이사, 새 학기 이사, 탈퇴). 바꾼 트랜잭션이 커밋된 뒤에 낸다.
 * 실시간 소식(06 채팅의 이벤트 연결)이 받아 {@code FIELD_ENTRANCES_CHANGED}로 보낸다.
 *
 * @param termId 그 들판의 학기
 * @param campusFloorId 그 들판의 캠퍼스-층
 */
record FieldEntrancesChangedEvent(Long termId, Long campusFloorId) {
}
