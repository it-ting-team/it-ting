package com.itting.chat.repository;

import java.util.Collection;
import java.util.List;

import com.itting.chat.domain.ChatMessageImage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Query;

public interface ChatMessageImageRepository extends JpaRepository<ChatMessageImage, ChatMessageImage.Key> {

	/** 이 메시지들에 붙은 사진. 순서는 정해 주지 않는다. */
	List<ChatMessageImage> findAllByChatMessageIdIn(Collection<Long> chatMessageIds);

	/** 이 사진들 가운데 메시지에 붙은 것. */
	List<ChatMessageImage> findAllByImageIdIn(Collection<Long> imageIds);

	/** 이 사진들 가운데 메시지에 붙은 것의 사진 id. 잠금 읽기라 방금 커밋된 것도 보인다. */
	@Query(value = "SELECT image_id FROM chat_message_image WHERE image_id IN (:imageIds) FOR SHARE", nativeQuery = true)
	List<Long> findImageIdsInForShare(@Param("imageIds") Collection<Long> imageIds);

}
