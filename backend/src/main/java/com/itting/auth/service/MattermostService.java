package com.itting.auth.service;

import java.net.URI;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

import com.itting.auth.domain.AuthErrorCode;
import com.itting.generation.service.GenerationService;
import com.itting.global.error.BusinessException;
import com.itting.global.metrics.ExternalSendMetrics;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

/**
 * 고른 기수의 Mattermost 서버로 DM을 보낸다. 팀원 계정에서 만든 Incoming Webhook에
 * {@code channel: "@<Mattermost ID>"}를 보내면 그 사람에게 DM으로 간다.
 *
 * <ul>
 * <li>웹후크는 관리자가 화면에서 등록하고 DB에 둔다({@code mattermost_webhook}). 보낼 때마다 읽으므로 바꾸면 바로 쓰인다.</li>
 * <li>기수마다 웹후크를 여러 개 두고 돌아가며 쓴다. 한 계정에 메시지가 몰리지 않게 한다.</li>
 * <li>한 웹후크가 실패하면 같은 기수의 다음 웹후크로 다시 보낸다.</li>
 * <li>없는 아이디와 지워진 웹후크는 같은 {@code 400}으로 답한다. 모든 웹후크가 {@code 400}이면 웹후크가 살아 있는지
 * 확인한다({@link #probe}). 하나라도 살아 있으면 아이디가 틀린 것으로 보고 보낸 것처럼 끝낸다(명세: 아이디가 틀려도
 * 같은 응답). 모두 지워졌으면 {@code VERIFICATION_UNAVAILABLE}이다.</li>
 * <li>연결 오류나 {@code 5xx}가 섞여 모두 실패하면 {@code VERIFICATION_SEND_FAILED}다.</li>
 * <li>웹후크 URL과 오류 응답 본문에는 웹후크 키가 들어 있으므로 로그에 남기지 않는다. 기수와 몇 번째 웹후크인지만 남긴다.</li>
 * </ul>
 */
@Service
public class MattermostService {

	private static final Logger log = LoggerFactory.getLogger(MattermostService.class);

	/** 웹후크가 살아 있는지 볼 때 쓰는 채널 이름. Mattermost에 없는 이름이어야 메시지가 올라가지 않는다. */
	static final String MISSING_CHANNEL = "diguldigul-webhook-check-no-such-channel";

	private final GenerationService generationService;

	private final RestClient restClient;

	private final ExternalSendMetrics sendMetrics;

	/** 기수별로 다음에 쓸 웹후크의 순번. 서버를 다시 띄우면 처음부터다. */
	private final Map<Integer, AtomicInteger> turns = new ConcurrentHashMap<>();

	public MattermostService(GenerationService generationService, ExternalSendMetrics sendMetrics) {
		this.generationService = generationService;
		this.sendMetrics = sendMetrics;
		HttpClient httpClient = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
		JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
		requestFactory.setReadTimeout(Duration.ofSeconds(5));
		this.restClient = RestClient.builder().requestFactory(requestFactory).build();
	}

	/**
	 * @throws BusinessException 웹후크가 없거나 모두 지워졌으면 {@code VERIFICATION_UNAVAILABLE}, 모두 실패했는데 연결
	 *         오류 · {@code 5xx}가 섞였으면 {@code VERIFICATION_SEND_FAILED}
	 */
	public void sendDirectMessage(int generation, String mattermostId, String text) {
		List<String> webhooks = generationService.webhookUrlsOf(generation);
		if (webhooks.isEmpty()) {
			log.warn("기수 {}에 Mattermost 웹후크가 없습니다.", generation);
			throw new BusinessException(AuthErrorCode.VERIFICATION_UNAVAILABLE);
		}

		int start = Math.floorMod(turns.computeIfAbsent(generation, key -> new AtomicInteger()).getAndIncrement(),
				webhooks.size());
		boolean allBadRequest = true;
		for (int i = 0; i < webhooks.size(); i++) {
			int index = (start + i) % webhooks.size();
			try {
				post(webhooks.get(index), mattermostId, text);
				return;
			}
			catch (RestClientResponseException e) {
				log.warn("Mattermost 웹후크 실패: 기수 {}, {}번째, 상태 {}", generation, index + 1, e.getStatusCode().value());
				if (e.getStatusCode().value() != HttpStatus.BAD_REQUEST.value()) {
					allBadRequest = false;
				}
			}
			catch (RestClientException | IllegalArgumentException e) {
				// 예외 메시지에 웹후크 URL이 들어 있으므로 종류만 남긴다. 주소 모양이 틀린 것도 여기로 온다.
				log.warn("Mattermost 웹후크 연결 실패: 기수 {}, {}번째, {}", generation, index + 1,
						e.getClass().getSimpleName());
				allBadRequest = false;
			}
		}
		if (allBadRequest) {
			List<WebhookState> states = webhooks.stream().map(this::probe).toList();
			if (states.contains(WebhookState.ALIVE)) {
				log.info("기수 {}의 Mattermost 웹후크가 모두 400으로 답했습니다. 아이디가 틀렸을 수 있습니다.", generation);
				return;
			}
			if (!states.contains(WebhookState.UNKNOWN)) {
				log.warn("기수 {}의 Mattermost 웹후크가 모두 지워졌습니다.", generation);
				throw new BusinessException(AuthErrorCode.VERIFICATION_UNAVAILABLE);
			}
		}
		throw new BusinessException(AuthErrorCode.VERIFICATION_SEND_FAILED);
	}

	/**
	 * 웹후크가 지워지지 않았는지 본다. 없는 채널로 보내면 Mattermost는 웹후크를 먼저 찾으므로, 지워진 웹후크는 {@code 400},
	 * 살아 있는 웹후크는 {@code 404}(채널 없음)로 답한다. 어느 쪽이든 메시지는 올라가지 않는다.
	 */
	private WebhookState probe(String webhookUrl) {
		try {
			postToChannel(webhookUrl, MISSING_CHANNEL, "웹후크 확인");
			return WebhookState.ALIVE;
		}
		catch (RestClientResponseException e) {
			return switch (e.getStatusCode().value()) {
				case 404 -> WebhookState.ALIVE;
				case 400 -> WebhookState.REMOVED;
				default -> WebhookState.UNKNOWN;
			};
		}
		catch (RestClientException | IllegalArgumentException e) {
			return WebhookState.UNKNOWN;
		}
	}

	/** {@code UNKNOWN}은 연결 오류 · {@code 5xx}라 지워졌는지 알 수 없는 것. */
	private enum WebhookState {

		ALIVE, REMOVED, UNKNOWN

	}

	/** 알림 글의 맨 밑에 붙이는 끄는 방법. 끌 수 없는 SSAFY 인증 코드에는 붙이지 않는다. */
	public static String settingsGuide(String frontendUrl) {
		return "\n\nMattermost 알림은 [디굴디굴 설정](%s/settings/notifications)에서 끌 수 있어요.".formatted(frontendUrl);
	}

	/** 사용자가 적은 글이 Mattermost에서 링크 · 멘션 · 서식으로 바뀌지 않게 한다. DM에 닉네임 · 모임 이름을 넣을 때 쓴다. */
	public static String plain(String value) {
		return value.replaceAll("\\R", " ").replaceAll("([\\\\`*_~\\[\\]()<>#|!@])", "\\\\$1");
	}

	/**
	 * 웹후크 하나로 시험 메시지를 보낸다(관리자의 "시험 보내기"). 받는 아이디가 맞는 것을 아는 경우에만 쓴다.
	 * 가입자에게 보낼 때와 달리 {@code 400}도 실패로 본다. 다른 웹후크로 넘기지 않는다.
	 *
	 * @throws BusinessException 보내지 못하면 {@code VERIFICATION_SEND_FAILED}
	 */
	public void sendTestMessage(String webhookUrl, String mattermostId, String text) {
		try {
			post(webhookUrl, mattermostId, text);
		}
		catch (RestClientResponseException e) {
			log.warn("Mattermost 웹후크 시험 발송 실패: 상태 {}", e.getStatusCode().value());
			throw new BusinessException(AuthErrorCode.VERIFICATION_SEND_FAILED);
		}
		catch (RestClientException | IllegalArgumentException e) {
			// 예외 메시지에 웹후크 URL이 들어 있으므로 종류만 남긴다.
			log.warn("Mattermost 웹후크 시험 발송 연결 실패: {}", e.getClass().getSimpleName());
			throw new BusinessException(AuthErrorCode.VERIFICATION_SEND_FAILED);
		}
	}

	/** 웹후크 하나로 보낸다. 걸린 시간과 결과를 지표로 남긴다(실패는 예외가 난 경우). */
	private void post(String webhookUrl, String mattermostId, String text) {
		long start = System.nanoTime();
		boolean success = false;
		try {
			postToChannel(webhookUrl, "@" + mattermostId, text);
			success = true;
		}
		finally {
			sendMetrics.record(ExternalSendMetrics.MATTERMOST, success, start);
		}
	}

	private void postToChannel(String webhookUrl, String channel, String text) {
		restClient.post()
				.uri(URI.create(webhookUrl))
				.contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("channel", channel, "text", text))
				.retrieve()
				.toBodilessEntity();
	}

}
