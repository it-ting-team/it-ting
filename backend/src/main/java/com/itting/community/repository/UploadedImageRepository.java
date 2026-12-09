package com.itting.community.repository;

import java.util.Collection;
import java.util.List;

import com.itting.community.domain.UploadedImage;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UploadedImageRepository extends JpaRepository<UploadedImage, Long> {

	/**
	 * 사진 줄을 쓰기 잠금으로 읽는다. 같은 사진을 붙이려는 다른 요청은 이 트랜잭션이 끝날 때까지 기다린다. id 순서로 잠가 서로
	 * 엇갈려 기다리지 않게 한다.
	 */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("SELECT i FROM UploadedImage i WHERE i.id IN :ids ORDER BY i.id")
	List<UploadedImage> findAllByIdForUpdate(@Param("ids") Collection<Long> ids);

}
