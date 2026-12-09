package com.itting.user.repository;

import java.util.Collection;
import java.util.List;

import com.itting.user.domain.AdminRoleHistory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AdminRoleHistoryRepository extends JpaRepository<AdminRoleHistory, Long> {

	/** 그 계정들의 기록을 최근 것부터. 계정마다 마지막 지정 기록을 찾는 데 쓴다. */
	@Query("SELECT h FROM AdminRoleHistory h WHERE h.userId IN :userIds ORDER BY h.id DESC")
	List<AdminRoleHistory> findByUserIdsLatestFirst(@Param("userIds") Collection<Long> userIds);

}
