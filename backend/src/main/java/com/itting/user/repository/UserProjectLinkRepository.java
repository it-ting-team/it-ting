package com.itting.user.repository;

import java.util.Collection;
import java.util.List;

import com.itting.user.domain.UserProjectLink;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserProjectLinkRepository extends JpaRepository<UserProjectLink, Long> {

	/** 한 사람의 프로젝트 링크를 보이는 순서로 읽는다. */
	List<UserProjectLink> findAllByUserIdOrderBySortOrderAsc(Long userId);

	/** 여러 사람의 프로젝트 링크를 한 번에 읽는다(들판 조회). 사람마다 보이는 순서다. */
	List<UserProjectLink> findAllByUserIdInOrderByUserIdAscSortOrderAsc(Collection<Long> userIds);

	/** 이 사람의 프로젝트 링크를 모두 지운다(회원 탈퇴). */
	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query("DELETE FROM UserProjectLink l WHERE l.userId = :userId")
	void deleteAllByUserIdNow(@Param("userId") Long userId);

}
