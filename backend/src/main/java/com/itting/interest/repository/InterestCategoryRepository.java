package com.itting.interest.repository;

import java.util.List;
import java.util.Optional;

import com.itting.interest.domain.InterestCategory;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface InterestCategoryRepository extends JpaRepository<InterestCategory, Long> {

	/** 지우지 않은 대분류를 id 순으로. 순서 칼럼이 없어 id 순이다. */
	List<InterestCategory> findAllByDeletedAtIsNullOrderByIdAsc();

	/** 지우지 않은 대분류 하나를 줄을 잠그고 읽는다. 새 관심사의 순서를 정하는 동안 같은 대분류에 동시에 더하지 못하게 한다. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("SELECT c FROM InterestCategory c WHERE c.id = :id AND c.deletedAt IS NULL")
	Optional<InterestCategory> findForUpdate(@Param("id") Long id);

	boolean existsByIdAndDeletedAtIsNull(Long id);

}
