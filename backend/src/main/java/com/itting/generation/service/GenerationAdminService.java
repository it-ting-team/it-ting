package com.itting.generation.service;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import com.itting.auth.service.MattermostService;
import com.itting.generation.domain.Generation;
import com.itting.generation.domain.GenerationErrorCode;
import com.itting.generation.domain.MattermostWebhook;
import com.itting.generation.dto.AdminGenerationListResponse;
import com.itting.generation.dto.AdminGenerationResponse;
import com.itting.generation.dto.MattermostWebhookResponse;
import com.itting.generation.repository.GenerationRepository;
import com.itting.generation.repository.MattermostWebhookRepository;
import com.itting.global.error.BusinessException;
import com.itting.global.error.CommonErrorCode;
import com.itting.user.domain.User;
import com.itting.user.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 관리자의 기수 · 웹후크 관리({@code docs/api/11-admin.md}).
 *
 * <p>SSAFY 인증이 켜진 기수에는 웹후크가 하나 이상 있어야 한다. 웹후크가 없으면 켤 수 없고, 켜진 기수의 마지막 웹후크는
 * 지울 수 없다. 같은 기수를 바꾸는 요청이 겹쳐도 이 규칙이 지켜지도록 기수 줄을 잠그고 처리한다.
 * 웹후크 주소는 비밀값이라 로그에 남기지 않는다.
 */
@Service
public class GenerationAdminService {

	private static final Logger log = LoggerFactory.getLogger(GenerationAdminService.class);

	private final GenerationRepository generationRepository;

	private final MattermostWebhookRepository webhookRepository;

	private final UserRepository userRepository;

	private final MattermostService mattermostService;

	private final Clock clock;

	public GenerationAdminService(GenerationRepository generationRepository,
			MattermostWebhookRepository webhookRepository, UserRepository userRepository,
			MattermostService mattermostService, Clock clock) {
		this.generationRepository = generationRepository;
		this.webhookRepository = webhookRepository;
		this.userRepository = userRepository;
		this.mattermostService = mattermostService;
		this.clock = clock;
	}

	/** 기수를 큰 것부터, 웹후크는 등록한 순서대로 준다. 기수와 웹후크가 몇 개뿐이라 두 번의 조회로 모두 읽는다. */
	@Transactional(readOnly = true)
	public AdminGenerationListResponse getGenerations() {
		Map<Long, List<MattermostWebhookResponse>> webhooksByGenerationId = webhookRepository.findAllByOrderByIdAsc()
				.stream()
				.collect(Collectors.groupingBy(MattermostWebhook::getGenerationId,
						Collectors.mapping(MattermostWebhookResponse::from, Collectors.toList())));
		List<AdminGenerationResponse> items = generationRepository.findAllByOrderByNumberDesc().stream()
				.map(generation -> new AdminGenerationResponse(generation.getNumber(),
						generation.isVerificationEnabled(),
						webhooksByGenerationId.getOrDefault(generation.getId(), List.of())))
				.toList();
		return new AdminGenerationListResponse(items);
	}

	/** 새 기수를 SSAFY 인증이 꺼진 상태로 더한다. */
	@Transactional
	public AdminGenerationResponse createGeneration(Long adminId, int number) {
		if (generationRepository.existsByNumber(number)) {
			throw new BusinessException(GenerationErrorCode.GENERATION_DUPLICATED);
		}
		try {
			generationRepository.saveAndFlush(Generation.create(number));
		}
		catch (DataIntegrityViolationException e) {
			// 같은 기수를 더하는 요청이 겹쳤다.
			throw new BusinessException(GenerationErrorCode.GENERATION_DUPLICATED);
		}
		log.info("관리자 {}가 기수 {}를 더했습니다.", adminId, number);
		return new AdminGenerationResponse(number, false, List.of());
	}

	/** 이미 켜져 있어도 성공이다. */
	@Transactional
	public void enableVerification(Long adminId, int number) {
		Generation generation = lock(number);
		if (webhookRepository.countByGenerationId(generation.getId()) == 0) {
			throw new BusinessException(GenerationErrorCode.GENERATION_WEBHOOK_REQUIRED);
		}
		generation.enableVerification(Instant.now(clock));
		log.info("관리자 {}가 기수 {}의 SSAFY 인증을 켰습니다.", adminId, number);
	}

	/** 이미 꺼져 있어도 성공이다. */
	@Transactional
	public void disableVerification(Long adminId, int number) {
		lock(number).disableVerification();
		log.info("관리자 {}가 기수 {}의 SSAFY 인증을 껐습니다.", adminId, number);
	}

	@Transactional
	public MattermostWebhookResponse addWebhook(Long adminId, int number, String url, String memo) {
		Generation generation = lock(number);
		if (webhookRepository.existsByGenerationIdAndUrl(generation.getId(), url)) {
			throw new BusinessException(GenerationErrorCode.MATTERMOST_WEBHOOK_DUPLICATED);
		}
		MattermostWebhook webhook = webhookRepository.saveAndFlush(
				MattermostWebhook.create(generation.getId(), url, memo));
		log.info("관리자 {}가 기수 {}에 웹후크 {}를 등록했습니다.", adminId, number, webhook.getId());
		return MattermostWebhookResponse.from(webhook);
	}

	@Transactional
	public void deleteWebhook(Long adminId, int number, Long webhookId) {
		Generation generation = lock(number);
		MattermostWebhook webhook = findWebhook(generation, webhookId);
		if (generation.isVerificationEnabled() && webhookRepository.countByGenerationId(generation.getId()) == 1) {
			throw new BusinessException(GenerationErrorCode.GENERATION_WEBHOOK_REQUIRED);
		}
		webhookRepository.delete(webhook);
		log.info("관리자 {}가 기수 {}의 웹후크 {}를 지웠습니다.", adminId, number, webhookId);
	}

	/**
	 * 그 웹후크로 관리자 자신에게 시험 메시지를 보낸다. 관리자의 Mattermost ID는 가입할 때 인증한 값이라, 보내지 못하면
	 * 웹후크가 문제다. 관리자가 가입한 기수의 웹후크만 이렇게 확인할 수 있다(다른 기수의 Mattermost에는 그 ID가 없다).
	 * 바깥 서버를 기다리는 동안 DB 연결을 잡지 않도록 트랜잭션 없이 보낸다.
	 */
	public void sendTestMessage(Long adminId, int number, Long webhookId) {
		Generation generation = generationRepository.findByNumber(number)
				.orElseThrow(() -> new BusinessException(GenerationErrorCode.GENERATION_NOT_FOUND));
		MattermostWebhook webhook = findWebhook(generation, webhookId);
		String mattermostId = userRepository.findById(adminId)
				.map(User::getMattermostId)
				// 세션만 남은 계정(탈퇴)이다.
				.orElseThrow(() -> new BusinessException(CommonErrorCode.UNAUTHENTICATED));
		mattermostService.sendTestMessage(webhook.getUrl(), mattermostId,
				"[디굴디굴] %d기 웹후크(%s) 시험 메시지입니다.".formatted(number, webhook.getMemo()));
	}

	private Generation lock(int number) {
		return generationRepository.findByNumberForUpdate(number)
				.orElseThrow(() -> new BusinessException(GenerationErrorCode.GENERATION_NOT_FOUND));
	}

	private MattermostWebhook findWebhook(Generation generation, Long webhookId) {
		return webhookRepository.findByIdAndGenerationId(webhookId, generation.getId())
				.orElseThrow(() -> new BusinessException(GenerationErrorCode.MATTERMOST_WEBHOOK_NOT_FOUND));
	}

}
