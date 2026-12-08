package com.itting.question.repository;

import java.util.List;
import java.util.Optional;

import com.itting.question.domain.IntroQuestion;
import com.itting.question.domain.IntroQuestionType;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface IntroQuestionRepository extends JpaRepository<IntroQuestion, Long> {

	/** 모든 질문을 id 순으로. 순서 칼럼이 없어 id 순이다. */
	List<IntroQuestion> findAllByOrderByIdAsc();

	/** 한 종류의 질문을 id 순으로. */
	List<IntroQuestion> findAllByTypeOrderByIdAsc(IntroQuestionType type);

	/** 질문 하나를 줄을 잠그고 읽는다. 고칠 때 쓴다. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("SELECT q FROM IntroQuestion q WHERE q.id = :id")
	Optional<IntroQuestion> findForUpdate(@Param("id") Long id);

}
