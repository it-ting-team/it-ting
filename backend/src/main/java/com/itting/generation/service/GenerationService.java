package com.itting.generation.service;

import java.util.List;

import com.itting.generation.domain.Generation;
import com.itting.generation.domain.MattermostWebhook;
import com.itting.generation.dto.GenerationListResponse;
import com.itting.generation.dto.GenerationListResponse.GenerationResponse;
import com.itting.generation.repository.GenerationRepository;
import com.itting.generation.repository.MattermostWebhookRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 기수 목록과 기수마다의 SSAFY 인증 설정을 읽는다. 바꾸는 일은 {@link GenerationAdminService}가 한다.
 * 관리자가 바꾼 값이 바로 쓰이도록 요청마다 DB에서 읽는다.
 */
@Service
@Transactional(readOnly = true)
public class GenerationService {

	private final GenerationRepository generationRepository;

	private final MattermostWebhookRepository webhookRepository;

	public GenerationService(GenerationRepository generationRepository,
			MattermostWebhookRepository webhookRepository) {
		this.generationRepository = generationRepository;
		this.webhookRepository = webhookRepository;
	}

	/** 등록된 기수를 큰 것부터 준다. SSAFY 인증이 꺼진 기수도 준다(추천 친구 설정이 쓴다). */
	public GenerationListResponse getGenerations() {
		List<GenerationResponse> items = generationRepository.findAllByOrderByNumberDesc().stream()
				.map(generation -> new GenerationResponse(generation.getNumber(), generation.isVerificationEnabled()))
				.toList();
		return new GenerationListResponse(items);
	}

	/** 등록된 기수인지. SSAFY 인증이 꺼져 있어도 그 기수로 가입한 사람은 있다. */
	public boolean exists(int generation) {
		return generationRepository.existsByNumber(generation);
	}

	/** 지금 이 기수로 SSAFY 인증(가입)을 할 수 있는지. */
	public boolean canVerify(int generation) {
		return generationRepository.findByNumber(generation).filter(Generation::isVerificationEnabled).isPresent();
	}

	/** 그 기수의 웹후크 주소를 등록한 순서대로. 없는 기수면 빈 목록이다. 주소는 비밀값이라 로그에 남기지 않는다. */
	public List<String> webhookUrlsOf(int generation) {
		return generationRepository.findByNumber(generation)
				.map(found -> webhookRepository.findAllByGenerationIdOrderByIdAsc(found.getId()).stream()
						.map(MattermostWebhook::getUrl)
						.toList())
				.orElse(List.of());
	}

}
