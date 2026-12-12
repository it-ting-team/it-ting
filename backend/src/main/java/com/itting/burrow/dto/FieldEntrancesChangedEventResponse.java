package com.itting.burrow.dto;

/**
 * 실시간 소식 {@code FIELD_ENTRANCES_CHANGED}의 값({@code docs/api/05-explore-visit.md}의 "실시간 소식"). 어느 들판이
 * 바뀌었는지만 담는다. 누가 왔는지는 담지 않는다. 그 들판을 보고 있는 화면이 들판 조회 API를 다시 부른다.
 *
 * @param termId 바뀐 들판의 학기
 * @param campusFloorId 바뀐 들판의 캠퍼스-층
 */
public record FieldEntrancesChangedEventResponse(Long termId, Long campusFloorId) {
}
