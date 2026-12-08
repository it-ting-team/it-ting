package com.itting.term.repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import com.itting.term.domain.Term;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TermRepository extends JpaRepository<Term, Long> {

	/** 이미 열린 학기를 최근에 열린 것부터. 연 시각이 같으면 id가 큰 것부터다. */
	List<Term> findAllByOpenedAtLessThanEqualOrderByOpenedAtDescIdDesc(Instant now);

	/** 이번 학기. 이미 열린 학기 가운데 가장 최근에 열린 것이다. 순서는 위 목록의 첫 번째와 같다. */
	Optional<Term> findFirstByOpenedAtLessThanEqualOrderByOpenedAtDescIdDesc(Instant now);

	/** 이번 학기를 잠그고 읽는다. 새 학기 열기가 겹치지 않게 한다. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select t from Term t where t.openedAt <= :now order by t.openedAt desc, t.id desc limit 1")
	Optional<Term> findCurrentForUpdate(@Param("now") Instant now);

	boolean existsByYearAndHalf(short year, byte half);

}
