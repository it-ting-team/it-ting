package com.itting.notice.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import com.itting.notice.domain.Notice;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface NoticeRepository extends JpaRepository<Notice, Long> {

	/** 삭제하지 않은 공지를 한 페이지. 순서는 {@code pageable}의 정렬을 따른다. */
	Page<Notice> findByDeletedAtIsNull(Pageable pageable);

	/** 삭제하지 않은 공지 하나. */
	Optional<Notice> findByIdAndDeletedAtIsNull(Long id);

	/**
	 * 삭제하지 않은 공지 하나를 줄을 잠그고 읽는다. 고치기와 지우기가 쓴다. 잠그지 않으면 동시에 온 고치기가
	 * 처음 읽은 {@code deleted_at = null}을 다시 써서 지운 공지를 되살린다.
	 */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("SELECT n FROM Notice n WHERE n.id = :id AND n.deletedAt IS NULL")
	Optional<Notice> findForUpdate(@Param("id") Long id);

	/** id 가운데 삭제하지 않은 공지. 공지 알림의 제목을 읽을 때 쓴다. */
	List<Notice> findByIdInAndDeletedAtIsNull(Collection<Long> ids);

}
