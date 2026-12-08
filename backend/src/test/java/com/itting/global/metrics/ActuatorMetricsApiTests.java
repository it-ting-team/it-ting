package com.itting.global.metrics;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.itting.support.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/**
 * 지표 주소 {@code /actuator/prometheus}는 서버 안에서 부른 요청만 받는다. 헬스체크는 어디서나 받는다.
 * 테스트에서는 지표 내보내기가 기본으로 꺼지므로 켜고 돌린다.
 */
@SpringBootTest(properties = "management.prometheus.metrics.export.enabled=true")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class ActuatorMetricsApiTests {

	/** 프록시나 다른 컨테이너에서 온 요청은 컨테이너의 네트워크 주소로 들어온다. */
	private static final RequestPostProcessor FROM_NETWORK = request -> {
		request.setLocalAddr("172.18.0.5");
		request.setRemoteAddr("172.18.0.2");
		return request;
	};

	@Autowired
	MockMvc mockMvc;

	@Autowired
	ExternalSendMetrics sendMetrics;

	@Test
	void 서버_안에서_부르면_지표를_준다() throws Exception {
		mockMvc.perform(get("/api/v1/generations")).andExpect(status().isOk());
		sendMetrics.record(ExternalSendMetrics.MAIL, false, System.nanoTime());

		mockMvc.perform(get("/actuator/prometheus"))
				.andExpect(status().isOk())
				.andExpect(content().string(containsString("http_server_requests_seconds_bucket")))
				.andExpect(content().string(containsString("uri=\"/api/v1/generations\"")))
				.andExpect(content().string(containsString("hikaricp_connections_pending")))
				.andExpect(content().string(containsString("itting_external_send_seconds_count")))
				.andExpect(content().string(containsString("target=\"mail\"")));
	}

	@Test
	void 서버_밖에서_온_요청에는_지표_주소가_없는_것처럼_답한다() throws Exception {
		mockMvc.perform(get("/actuator/prometheus").with(FROM_NETWORK)).andExpect(status().isNotFound());
		mockMvc.perform(get("/actuator").with(FROM_NETWORK)).andExpect(status().isNotFound());
	}

	@Test
	void 보낸_쪽_주소를_헤더로_속여도_막는다() throws Exception {
		mockMvc.perform(get("/actuator/prometheus").with(FROM_NETWORK).header("X-Forwarded-For", "127.0.0.1"))
				.andExpect(status().isNotFound());
	}

	@Test
	void 헬스체크는_서버_밖에서도_받는다() throws Exception {
		mockMvc.perform(get("/actuator/health").with(FROM_NETWORK)).andExpect(status().isOk());
	}

}
