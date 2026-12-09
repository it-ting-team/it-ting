package com.itting.user.service;

import java.util.Collection;
import java.util.Set;

import com.itting.community.service.AttachedImageReader;
import com.itting.user.repository.UserProfileRepository;
import org.springframework.stereotype.Component;

/**
 * 프로필 사진으로 쓰는 사진을 알려 준다({@code user_profile.profile_image_id}). 프로필 사진으로 쓰는 사진은 글이나 채팅 메시지에
 * 붙일 수 없고, 다른 사진을 프로필 사진으로 고를 때도 이미 쓰는 사진은 고를 수 없다.
 */
@Component
class ProfileAttachedImageReader implements AttachedImageReader {

	private final UserProfileRepository userProfileRepository;

	ProfileAttachedImageReader(UserProfileRepository userProfileRepository) {
		this.userProfileRepository = userProfileRepository;
	}

	@Override
	public Set<Long> findAttached(Collection<Long> imageIds) {
		if (imageIds.isEmpty()) {
			return Set.of();
		}
		return userProfileRepository.findProfileImageIdsIn(imageIds);
	}

	@Override
	public Set<Long> findAttachedForShare(Collection<Long> imageIds) {
		if (imageIds.isEmpty()) {
			return Set.of();
		}
		return userProfileRepository.findProfileImageIdsInForShare(imageIds);
	}

}
