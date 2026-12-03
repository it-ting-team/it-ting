package com.itting.interest.repository;

import java.util.List;

import com.itting.interest.domain.Interest;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InterestRepository extends JpaRepository<Interest, Long> {

	/**
	 * 지우지 않은 세부 관심사를 보여 주는 순서({@code display_order})로. 순서가 같으면 id가 작은 것부터다.
	 * 순서는 대분류 안에서 매긴 값이라, 대분류별로 묶어서 써야 한다.
	 */
	List<Interest> findAllByDeletedAtIsNullOrderByDisplayOrderAscIdAsc();

}
