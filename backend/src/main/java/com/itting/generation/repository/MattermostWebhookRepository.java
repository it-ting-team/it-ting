package com.itting.generation.repository;

import java.util.List;
import java.util.Optional;

import com.itting.generation.domain.MattermostWebhook;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MattermostWebhookRepository extends JpaRepository<MattermostWebhook, Long> {

	/** 등록한 순서대로. */
	List<MattermostWebhook> findAllByOrderByIdAsc();

	List<MattermostWebhook> findAllByGenerationIdOrderByIdAsc(Long generationId);

	Optional<MattermostWebhook> findByIdAndGenerationId(Long id, Long generationId);

	boolean existsByGenerationIdAndUrl(Long generationId, String url);

	long countByGenerationId(Long generationId);

}
