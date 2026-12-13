package com.itting.meetup.service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

import com.itting.meetup.domain.MeetupDetails;
import com.itting.meetup.domain.MeetupMode;

/** 모임을 고치기 전과 뒤를 견줘, 모임 대화방과 Mattermost에 알릴 글을 만든다. */
final class MeetupScheduleChanges {

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	private static final DateTimeFormatter DATE_TIME = DateTimeFormatter.ofPattern("M월 d일(E) HH:mm", Locale.KOREAN);
	private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm", Locale.KOREAN);

	private MeetupScheduleChanges() {
	}

	/**
	 * 바뀐 것을 한 줄에 하나씩 적는다. 시간 · 장소 · 접속 링크가 그대로면 비어 있다. 접속 링크는 참여 확정자만 볼 수 있으므로 주소를
	 * 적지 않는다.
	 */
	static List<String> describe(MeetupDetails before, MeetupDetails after) {
		List<String> lines = new ArrayList<>();
		if (before.isTimeChanged(after)) {
			lines.add("일시: " + time(before) + " → " + time(after));
		}
		if (before.isPlaceChanged(after)) {
			lines.add("장소: " + place(before) + " → " + place(after));
		}
		if (after.mode() == MeetupMode.ONLINE && !Objects.equals(before.joinUrl(), after.joinUrl())) {
			lines.add("접속 링크가 바뀌었어요. 모임 상세에서 확인해 주세요");
		}
		return lines;
	}

	private static String time(MeetupDetails details) {
		String start = DATE_TIME.withZone(SEOUL).format(details.startsAt());
		if (details.endsAt() == null) {
			return start;
		}
		boolean sameDay = day(details.startsAt()).equals(day(details.endsAt()));
		return start + " ~ " + (sameDay ? TIME : DATE_TIME).withZone(SEOUL).format(details.endsAt());
	}

	private static LocalDate day(Instant at) {
		return LocalDate.ofInstant(at, SEOUL);
	}

	private static String place(MeetupDetails details) {
		if (details.mode() == MeetupMode.ONLINE) {
			return "온라인";
		}
		return details.placeDetail() == null ? details.place() : details.place() + " " + details.placeDetail();
	}

}
