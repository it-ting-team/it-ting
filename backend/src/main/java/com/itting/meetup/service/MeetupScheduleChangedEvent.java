package com.itting.meetup.service;

import java.util.List;
import java.util.Set;

/**
 * 모임의 시간 · 장소 · 접속 링크가 바뀌었다.
 *
 * @param title 모임 이름
 * @param changes 바뀐 내용. 한 줄에 하나다({@link MeetupScheduleChanges})
 * @param receiverIds Mattermost로 알릴 사람. 앱 안 알림을 받은 사람이다. 이 가운데 Mattermost를 켠 사람에게만 보낸다
 */
record MeetupScheduleChangedEvent(Long meetupId, String title, List<String> changes, Set<Long> receiverIds) {
}
