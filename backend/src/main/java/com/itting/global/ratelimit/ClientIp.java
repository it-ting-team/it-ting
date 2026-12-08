package com.itting.global.ratelimit;

import jakarta.servlet.http.HttpServletRequest;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.HexFormat;

/**
 * 요청 제한에서 "같은 곳"으로 볼 주소. 서버가 본 요청 주소를 쓴다. 테스트 · 운영 서버에서는 프록시(Caddy)가 붙인
 * {@code X-Forwarded-For}를 Spring이 읽어 넣어 준다({@code server.forward-headers-strategy}). Caddy는 바깥에서 온
 * {@code X-Forwarded-For}를 믿지 않고 자기가 본 주소로 바꿔 쓰므로, 요청하는 쪽이 이 값을 꾸밀 수 없다.
 *
 * <p>IPv6은 한 사람이 주소를 아주 많이 가지므로 앞 64비트(보통 한 회선)로 묶는다.
 */
public final class ClientIp {

	private ClientIp() {
	}

	public static String of(HttpServletRequest request) {
		return normalize(request.getRemoteAddr());
	}

	static String normalize(String address) {
		if (address == null || address.indexOf(':') < 0) {
			return String.valueOf(address);
		}
		try {
			// 글자가 주소 모양이면 이름을 찾으러 나가지 않는다.
			InetAddress parsed = InetAddress.getByName(address);
			if (parsed instanceof Inet6Address) {
				return HexFormat.of().formatHex(parsed.getAddress(), 0, 8) + "/64";
			}
			return parsed.getHostAddress();
		}
		catch (UnknownHostException e) {
			return address;
		}
	}

}
