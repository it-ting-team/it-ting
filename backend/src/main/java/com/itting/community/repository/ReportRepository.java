package com.itting.community.repository;

import java.util.Collection;
import java.util.List;

import com.itting.community.domain.Report;
import com.itting.community.domain.ReportStatus;
import com.itting.community.domain.ReportTargetType;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ReportRepository extends JpaRepository<Report, Long> {

	boolean existsByReporterIdAndTargetTypeAndTargetId(Long reporterId, ReportTargetType targetType, Long targetId);

	/**
	 * 대상의 마지막 복구 뒤에 접수되고 관리자가 아직 닫지 않은 신고의 수. 한 사람은 한 대상을 한 번만 신고하므로 서로 다른
	 * 신고자의 수와 같다. 복구한 적이 없으면 닫지 않은 신고를 모두 센다({@code docs/db/community.md}의 재가림 판단).
	 * 관리자가 문제없음으로 닫은 신고는 세지 않으므로, 닫은 뒤에는 0부터 다시 센다.
	 *
	 * @param targetType {@code POST}, {@code COMMENT}, {@code GUESTBOOK}
	 */
	@Query(value = """
			SELECT COUNT(*) FROM report r
			WHERE r.target_type = :targetType AND r.target_id = :targetId AND r.status = 'RECEIVED'
			  AND r.id > COALESCE((SELECT ra.restored_through_report_id FROM report_action ra
			                       WHERE ra.target_type = :targetType AND ra.target_id = :targetId
			                         AND ra.action_type = 'TARGET_RESTORED'
			                       ORDER BY ra.id DESC LIMIT 1), 0)
			""", nativeQuery = true)
	long countSinceLastRestore(@Param("targetType") String targetType, @Param("targetId") Long targetId);

	/**
	 * 대상의 아직 닫지 않은 신고를 트랜잭션이 끝날 때까지 잠그고 준다(id 순). 관리자가 처리할 때 쓴다.
	 */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("""
			SELECT r FROM Report r
			WHERE r.targetType = :targetType AND r.targetId = :targetId AND r.status = :status
			ORDER BY r.id
			""")
	List<Report> findAllForUpdate(@Param("targetType") ReportTargetType targetType, @Param("targetId") Long targetId,
			@Param("status") ReportStatus status);

	/**
	 * 여러 대상의 아직 닫지 않은 신고를 트랜잭션이 끝날 때까지 잠그고 준다(id 순). 글 · 댓글을 지울 때 함께 지워진 댓글 · 답글의
	 * 신고를 닫는 데 쓴다.
	 */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("""
			SELECT r FROM Report r
			WHERE r.targetType = :targetType AND r.targetId IN :targetIds AND r.status = :status
			ORDER BY r.id
			""")
	List<Report> findAllForUpdateIn(@Param("targetType") ReportTargetType targetType,
			@Param("targetIds") Collection<Long> targetIds, @Param("status") ReportStatus status);

	boolean existsByTargetTypeAndTargetId(ReportTargetType targetType, Long targetId);

}
