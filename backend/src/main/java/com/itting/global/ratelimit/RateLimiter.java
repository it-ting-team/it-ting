package com.itting.global.ratelimit;

import com.itting.global.error.BusinessException;
import com.itting.global.error.CommonErrorCode;
import com.itting.global.ratelimit.RateLimitProperties.Rule;
import java.util.List;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.stereotype.Component;

/**
 * 요청 횟수를 Redis로 센다. 키는 {@code itting:rate:<이름>:<대상>}이고, 처음 센 때부터 기간이 지나면 사라진다.
 * 서버가 여러 대여도 같은 횟수를 본다.
 */
@Component
@EnableConfigurationProperties(RateLimitProperties.class)
public class RateLimiter {

	private static final String KEY_PREFIX = "itting:rate:";

	/** 1 올리고, 처음이면 사라질 시간을 건다. 올린 뒤의 횟수를 준다. */
	private static final RedisScript<Long> HIT = new DefaultRedisScript<>("""
			local count = redis.call('INCR', KEYS[1])
			if count == 1 then
				redis.call('PEXPIRE', KEYS[1], ARGV[1])
			end
			return count
			""", Long.class);

	private final StringRedisTemplate redis;

	private final RateLimitProperties properties;

	public RateLimiter(StringRedisTemplate redis, RateLimitProperties properties) {
		this.redis = redis;
		this.properties = properties;
	}

	/**
	 * 한 번 세고, 기준을 넘었으면 막는다.
	 *
	 * @throws BusinessException {@code 429 TOO_MANY_REQUESTS}
	 */
	public void consume(String name, String subject, Rule rule) {
		if (!properties.enabled()) {
			return;
		}
		if (hit(name, subject, rule) > rule.limit()) {
			throw new BusinessException(CommonErrorCode.TOO_MANY_REQUESTS);
		}
	}

	/**
	 * 세지 않고, 이미 기준만큼 찼으면 막는다. 실패만 세는 곳({@link #record})에서 먼저 부른다.
	 *
	 * @throws BusinessException {@code 429 TOO_MANY_REQUESTS}
	 */
	public void check(String name, String subject, Rule rule) {
		if (!properties.enabled()) {
			return;
		}
		String count = redis.opsForValue().get(key(name, subject));
		if (count != null && Long.parseLong(count) >= rule.limit()) {
			throw new BusinessException(CommonErrorCode.TOO_MANY_REQUESTS);
		}
	}

	/** 막지 않고 한 번 센다. */
	public void record(String name, String subject, Rule rule) {
		if (properties.enabled()) {
			hit(name, subject, rule);
		}
	}

	/** 센 것을 지운다. */
	public void reset(String name, String subject) {
		if (properties.enabled()) {
			redis.delete(key(name, subject));
		}
	}

	private long hit(String name, String subject, Rule rule) {
		Long count = redis.execute(HIT, List.of(key(name, subject)), String.valueOf(rule.window().toMillis()));
		return count == null ? 0 : count;
	}

	private static String key(String name, String subject) {
		return KEY_PREFIX + name + ":" + subject;
	}

}
