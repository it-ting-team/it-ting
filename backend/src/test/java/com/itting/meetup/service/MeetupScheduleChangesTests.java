package com.itting.meetup.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;

import com.itting.meetup.domain.MeetupCategory;
import com.itting.meetup.domain.MeetupDetails;
import com.itting.meetup.domain.MeetupMode;
import org.junit.jupiter.api.Test;

class MeetupScheduleChangesTests {

	private static final Instant START = Instant.parse("2026-11-27T23:00:00Z");

	@Test
	void 시간과_장소가_그대로면_비어_있다() {
		assertThat(MeetupScheduleChanges.describe(offline("이름", START, null, "한강", null),
				offline("새 이름", START, null, "한강", null))).isEmpty();
	}

	@Test
	void 끝나는_시각은_같은_날이면_시각만_적고_상세_주소는_장소_뒤에_붙인다() {
		assertThat(MeetupScheduleChanges.describe(
				offline("이름", START, START.plusSeconds(7200), "한강", null),
				offline("이름", START, START.plusSeconds(86400), "한강", "편의점 앞")))
				.containsExactly("일시: 11월 28일(토) 08:00 ~ 10:00 → 11월 28일(토) 08:00 ~ 11월 29일(일) 08:00",
						"장소: 한강 → 한강 편의점 앞");
	}

	@Test
	void 접속_링크는_주소를_적지_않는다() {
		MeetupDetails before = online("https://example.com/secret-1");
		assertThat(MeetupScheduleChanges.describe(before, online("https://example.com/secret-2")))
				.containsExactly("접속 링크가 바뀌었어요. 모임 상세에서 확인해 주세요");
		assertThat(before.isScheduleChanged(online("https://example.com/secret-2"))).isFalse();
		assertThat(MeetupScheduleChanges.describe(before, offline("이름", START, null, "한강", null)))
				.containsExactly("장소: 온라인 → 한강");
	}

	private static MeetupDetails offline(String title, Instant startsAt, Instant endsAt, String place, String detail) {
		return new MeetupDetails(title, MeetupCategory.EXERCISE, null, 4, null, true, startsAt, endsAt,
				MeetupMode.OFFLINE, place, detail, null);
	}

	private static MeetupDetails online(String joinUrl) {
		return new MeetupDetails("이름", MeetupCategory.EXERCISE, null, 4, null, true, START, null, MeetupMode.ONLINE,
				null, null, joinUrl);
	}

}
