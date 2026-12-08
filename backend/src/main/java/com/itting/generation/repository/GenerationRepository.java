package com.itting.generation.repository;

import java.util.List;
import java.util.Optional;

import com.itting.generation.domain.Generation;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface GenerationRepository extends JpaRepository<Generation, Long> {

	/** 큰 기수부터. */
	List<Generation> findAllByOrderByNumberDesc();

	Optional<Generation> findByNumber(int number);

	boolean existsByNumber(int number);

	/**
	 * 기수 줄을 잠그고 읽는다. 켜기 · 끄기와 웹후크 등록 · 삭제가 같은 기수에서 겹칠 때, "켜진 기수에는 웹후크가 하나 이상"이
	 * 깨지지 않게 차례로 처리한다.
	 */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select g from Generation g where g.number = :number")
	Optional<Generation> findByNumberForUpdate(@Param("number") int number);

}
