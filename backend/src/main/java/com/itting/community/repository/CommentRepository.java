package com.itting.community.repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import com.itting.community.domain.Comment;
import com.itting.community.domain.PostStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CommentRepository extends JpaRepository<Comment, Long> {

	/** 댓글을 트랜잭션이 끝날 때까지 잠근다. 같은 댓글을 동시에 고칠 때 버전 번호가 겹치지 않게 한다. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("SELECT c FROM Comment c WHERE c.id = :id")
	Optional<Comment> findByIdForUpdate(@Param("id") Long id);

	/**
	 * 댓글 줄을 잠그고 지금 상태를 읽는다. 답글을 쓸 때 맨 위 댓글을 잠가, 그 댓글을 지우는 트랜잭션과 순서가 정해지게 한다
	 * (지워지는 댓글에 답글이 새로 달리지 않는다). 엔티티를 읽지 않으므로 앞서 읽은 값이 남아 있지 않다.
	 *
	 * @return {@code PUBLIC}, {@code HIDDEN}, {@code DELETED}. 없는 댓글이면 비어 있다
	 */
	@Query(value = "SELECT status FROM comment WHERE id = :id FOR UPDATE", nativeQuery = true)
	Optional<String> lockStatus(@Param("id") Long id);

	/**
	 * 글의 댓글과 답글 가운데 삭제되지 않은 것의 id. 글을 지우기 전에 불러, 함께 지워지는 댓글을 안다.
	 *
	 * <p>줄을 잠그고 지금 값을 읽는다({@code FOR UPDATE}). 잠그지 않고 읽으면 트랜잭션이 시작할 때의 모습을 보므로, 그 뒤에
	 * 작성자가 스스로 지운 댓글까지 "함께 지워지는 댓글"로 잡힌다.
	 */
	@Query(value = "SELECT id FROM comment WHERE post_id = :postId AND status <> 'DELETED' FOR UPDATE",
			nativeQuery = true)
	List<Long> findLiveIdsOfPost(@Param("postId") Long postId);

	/**
	 * 맨 위 댓글에 달린 답글 가운데 삭제되지 않은 것의 id. 댓글을 지우기 전에 불러, 함께 지워지는 답글을 안다.
	 * {@link #findLiveIdsOfPost}처럼 줄을 잠그고 지금 값을 읽는다.
	 */
	@Query(value = "SELECT id FROM comment WHERE parent_id = :parentId AND status <> 'DELETED' FOR UPDATE",
			nativeQuery = true)
	List<Long> findLiveIdsOfParent(@Param("parentId") Long parentId);

	/** 맨 위 댓글에 달린 답글 가운데 삭제되지 않은 것을 모두 삭제한다. 댓글을 지울 때 함께 부른다. */
	@Modifying(flushAutomatically = true)
	@Query(value = """
			UPDATE comment SET status = 'DELETED', deleted_at = :now, updated_at = :now
			WHERE parent_id = :parentId AND status <> 'DELETED'
			""", nativeQuery = true)
	int deleteRepliesOf(@Param("parentId") Long parentId, @Param("now") Instant now);

	/** 글의 댓글과 답글 가운데 상태가 {@code status}가 아닌 것의 수. 삭제되지 않은 것을 셀 때 {@code DELETED}를 넘긴다. */
	long countByPostIdAndStatusNot(Long postId, PostStatus status);

}
