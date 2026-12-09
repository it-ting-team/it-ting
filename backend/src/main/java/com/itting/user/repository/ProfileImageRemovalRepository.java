package com.itting.user.repository;

import java.util.List;

import com.itting.user.domain.ProfileImageRemoval;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProfileImageRemovalRepository extends JpaRepository<ProfileImageRemoval, Long> {

	/** 그 사람의 프로필 사진을 지운 기록을 최근 것부터. */
	List<ProfileImageRemoval> findByUserIdOrderByIdDesc(Long userId);

}
