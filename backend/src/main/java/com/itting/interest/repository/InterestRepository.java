package com.itting.interest.repository;

import java.util.List;
import java.util.Optional;

import com.itting.interest.domain.Interest;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface InterestRepository extends JpaRepository<Interest, Long> {

	/**
	 * 지우지 않은 세부 관심사를 보여 주는 순서({@code display_order})로. 순서가 같으면 id가 작은 것부터다.
	 * 순서는 대분류 안에서 매긴 값이라, 대분류별로 묶어서 써야 한다.
	 */
	List<Interest> findAllByDeletedAtIsNullOrderByDisplayOrderAscIdAsc();

	/** 지우지 않은 관심사 하나를 줄을 잠그고 읽는다. 이름을 고칠 때 쓴다. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("SELECT i FROM Interest i WHERE i.id = :id AND i.deletedAt IS NULL")
	Optional<Interest> findForUpdate(@Param("id") Long id);

	/** 이 이름을 다른 관심사가 쓰는지. 숨긴 관심사의 이름도 겹칠 수 없다(DB의 UNIQUE). */
	boolean existsByNameAndIdNot(String name, Long id);

	boolean existsByName(String name);

	boolean existsByCode(String code);

	/** 그 대분류에서 가장 큰 순서 값. 숨긴 관심사({@code 999})는 뺀다. 관심사가 없으면 0. */
	@Query("""
			SELECT COALESCE(MAX(i.displayOrder), 0) FROM Interest i
			WHERE i.interestCategoryId = :categoryId AND i.displayOrder < :hidden
			""")
	int findMaxDisplayOrder(@Param("categoryId") Long categoryId, @Param("hidden") short hidden);

}
