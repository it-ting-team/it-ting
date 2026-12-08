package com.itting.global.ratelimit;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class ClientIpTests {

	@Test
	void IPv4는_그대로_쓴다() {
		assertThat(ClientIp.normalize("203.0.113.7")).isEqualTo("203.0.113.7");
	}

	@Test
	void IPv6은_앞_64비트가_같으면_같은_곳으로_본다() {
		String a = ClientIp.normalize("2001:db8:1:2:aaaa:bbbb:cccc:dddd");
		String b = ClientIp.normalize("2001:db8:1:2::1");
		String other = ClientIp.normalize("2001:db8:1:3::1");

		assertThat(a).isEqualTo("20010db800010002/64").isEqualTo(b);
		assertThat(other).isNotEqualTo(a);
	}

	@Test
	void IPv4를_IPv6_모양으로_적은_주소는_IPv4로_본다() {
		assertThat(ClientIp.normalize("::ffff:203.0.113.7")).isEqualTo("203.0.113.7");
	}

}
