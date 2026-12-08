package com.itting.user.service;

import com.itting.user.repository.UserVisitRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

/**
 * 접속한 날을 남긴다. 로그인한 계정이 그 날(한국 시간) 처음 API를 부를 때 한 줄을 넣는다.
 *
 * 요청마다 DB를 쓰지 않도록 Redis에 "오늘 적음" 표시를 둔다. 표시가 사라져도 DB의 유일 키가 한 줄로 지킨다.
 * 기록에 실패해도 요청은 그대로 처리한다.
 */
@Service
public class UserVisitService {

	/** 날짜를 자르는 기준. 한국 시간이다. */
	public static final ZoneId ZONE = ZoneId.of("Asia/Seoul");

	private static final Logger log = LoggerFactory.getLogger(UserVisitService.class);

	/** 표시를 두는 시간. 하루가 지나면 키의 날짜가 달라지므로 그보다 조금 길면 된다. */
	private static final Duration MARK_TTL = Duration.ofHours(25);

	private final UserVisitRepository userVisitRepository;

	private final StringRedisTemplate redis;

	private final Clock clock;

	public UserVisitService(UserVisitRepository userVisitRepository, StringRedisTemplate redis, Clock clock) {
		this.userVisitRepository = userVisitRepository;
		this.redis = redis;
		this.clock = clock;
	}

	public void record(long userId) {
		Instant now = clock.instant();
		LocalDate today = LocalDate.ofInstant(now, ZONE);
		String key = "itting:visit:" + today + ":" + userId;
		try {
			Boolean first = redis.opsForValue().setIfAbsent(key, "1", MARK_TTL);
			if (!Boolean.TRUE.equals(first)) {
				return;
			}
			try {
				userVisitRepository.saveIfAbsent(userId, today, now);
			}
			catch (RuntimeException e) {
				redis.delete(key);
				throw e;
			}
		}
		catch (RuntimeException e) {
			log.warn("접속 기록을 남기지 못했습니다. userId={}", userId, e);
		}
	}

}
