package com.itting.global.validation;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

/** {@link HttpUrl}이 받는 주소와 막는 주소. */
class HttpUrlTests {

	private final HttpUrl.Validator validator = new HttpUrl.Validator();

	@ParameterizedTest
	@ValueSource(strings = { "http://example.com", "https://github.com/example/project", "HTTPS://Example.com",
			"https://example.com:8080/path?q=1#top", "https://example.com?q=a@b", "https://my_team.example.com/a|b",
			"https://한글.kr/경로", "https://user@example.com", "http://localhost:3000", "http://[::1]:3000/" })
	void http와_https_주소를_받는다(String url) {
		assertThat(validator.isValid(url, null)).isTrue();
	}

	@ParameterizedTest
	@ValueSource(strings = { "javascript:alert(1)", "ftp://example.com", "github.com/x", "//example.com", "https:",
			"https://", "https:///path", "https://?q=1", "https://:8080", "https://user@", "https://.",
			"https://example.com/a b", "https://exa mple.com", "https://example.com/\n", "https://example.com/\u0000",
			"https://example.com/\u00a0", "https://example.com/\u3000", " https://example.com", "https://a<b.com",
			"https://example.com:port", "https://example.com:99999", "data:text/html,https://example.com" })
	void 그_밖의_주소는_막는다(String url) {
		assertThat(validator.isValid(url, null)).isFalse();
	}

	@ParameterizedTest
	@NullAndEmptySource
	void 없는_값은_검사하지_않는다(String url) {
		assertThat(validator.isValid(url, null)).isTrue();
	}

}
