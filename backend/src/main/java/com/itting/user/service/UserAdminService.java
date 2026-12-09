package com.itting.user.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import com.itting.auth.service.SessionService;
import com.itting.community.service.ImageService;
import com.itting.global.error.BusinessException;
import com.itting.user.domain.ProfileImageRemoval;
import com.itting.user.domain.SuspensionReason;
import com.itting.user.domain.User;
import com.itting.user.domain.UserErrorCode;
import com.itting.user.domain.UserProfile;
import com.itting.user.domain.UserRole;
import com.itting.user.domain.UserSuspension;
import com.itting.user.dto.AdminUserResponse;
import com.itting.user.dto.AdminUserResponse.AdminName;
import com.itting.user.dto.AdminUserResponse.Suspension;
import com.itting.user.dto.UserDisplayResponse;
import com.itting.user.repository.ProfileImageRemovalRepository;
import com.itting.user.repository.UserProfileRepository;
import com.itting.user.repository.UserRepository;
import com.itting.user.repository.UserSuspensionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * 관리자의 사용자 조치({@code docs/spec/11-admin.md}의 사용자 조치, {@code docs/api/11-admin.md}): 정지 이력 보기, 7일 정지, 해제.
 */
@Service
public class UserAdminService {

	private static final Logger log = LoggerFactory.getLogger(UserAdminService.class);

	private final UserRepository userRepository;

	private final UserSuspensionRepository userSuspensionRepository;

	private final UserDisplayService userDisplayService;

	private final SessionService sessionService;

	private final Clock clock;

	private final UserProfileRepository userProfileRepository;

	private final ProfileImageRemovalRepository profileImageRemovalRepository;

	private final ImageService imageService;

	public UserAdminService(UserRepository userRepository, UserSuspensionRepository userSuspensionRepository,
			UserDisplayService userDisplayService, SessionService sessionService, Clock clock,
			UserProfileRepository userProfileRepository, ProfileImageRemovalRepository profileImageRemovalRepository,
			ImageService imageService) {
		this.userProfileRepository = userProfileRepository;
		this.profileImageRemovalRepository = profileImageRemovalRepository;
		this.imageService = imageService;
		this.userRepository = userRepository;
		this.userSuspensionRepository = userSuspensionRepository;
		this.userDisplayService = userDisplayService;
		this.sessionService = sessionService;
		this.clock = clock;
	}

	/**
	 * 탈퇴한 사람도 준다(받은 신고의 처리 기록이 남아 있다).
	 *
	 * @throws BusinessException 없는 계정이면 {@code USER_NOT_FOUND}
	 */
	@Transactional(readOnly = true)
	public AdminUserResponse getUser(Long userId) {
		User user = userRepository.findById(userId)
				.orElseThrow(() -> new BusinessException(UserErrorCode.USER_NOT_FOUND));
		return describe(user);
	}

	/**
	 * 1. 계정 잠금 → 2. 정지할 수 있는 사람인지 → 3. 지금부터 7일의 정지 기록 → 4. 그 사람의 세션을 모든 기기에서 지움(커밋한 뒤에 한 번 더).
	 * 계정을 잠그므로 같은 사람을 동시에 정지해도 기록이 하나만 생긴다.
	 *
	 * @throws BusinessException 없거나 탈퇴한 계정이면 {@code USER_NOT_FOUND}, 자기 자신이나 관리자면
	 *         {@code SUSPENSION_NOT_ALLOWED}, 이미 정지 중이면 {@code USER_ALREADY_SUSPENDED}
	 */
	@Transactional
	public AdminUserResponse suspend(Long adminId, Long userId, SuspensionReason reason, String note) {
		User user = userRepository.findByIdForUpdate(userId)
				.filter(User::isActive)
				.orElseThrow(() -> new BusinessException(UserErrorCode.USER_NOT_FOUND));
		if (userId.equals(adminId) || user.getRole() == UserRole.ADMIN) {
			throw new BusinessException(UserErrorCode.SUSPENSION_NOT_ALLOWED);
		}
		Instant now = now();
		if (!userSuspensionRepository.findActive(userId, now).isEmpty()) {
			throw new BusinessException(UserErrorCode.USER_ALREADY_SUSPENDED);
		}
		UserSuspension suspension = userSuspensionRepository.saveAndFlush(UserSuspension.impose(userId,
				reason.describe(note), now, now.plus(Duration.ofDays(SuspensionReason.DAYS)), adminId));
		// 정지된 사람은 로그인할 수 없다. 이미 로그인한 기기에서도 바로 나가게 한다.
		sessionService.endAll(userId);
		// 로그인은 커밋된 정지만 본다. 커밋 직전에 로그인해 생긴 세션이 남지 않게 커밋한 뒤에 한 번 더 지운다.
		// 그래도 남은 세션은 다음 요청에서 SuspensionInterceptor가 지운다.
		TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
			@Override
			public void afterCommit() {
				sessionService.endAll(userId);
			}
		});
		log.info("계정을 정지했습니다. adminId={}, userId={}, suspensionId={}", adminId, userId, suspension.getId());
		return describe(user);
	}

	/**
	 * 끝나기 전의 정지를 해제한다. 해제한 뒤에는 바로 로그인할 수 있다.
	 *
	 * @throws BusinessException 그 사람에게 없는 기록이면 {@code SUSPENSION_NOT_FOUND}, 이미 끝났거나 해제했으면
	 *         {@code SUSPENSION_NOT_ACTIVE}
	 */
	@Transactional
	public AdminUserResponse lift(Long adminId, Long userId, Long suspensionId, String reason) {
		User user = userRepository.findByIdForUpdate(userId)
				.orElseThrow(() -> new BusinessException(UserErrorCode.USER_NOT_FOUND));
		UserSuspension suspension = userSuspensionRepository.findById(suspensionId)
				.filter(found -> found.getUserId().equals(userId))
				.orElseThrow(() -> new BusinessException(UserErrorCode.SUSPENSION_NOT_FOUND));
		Instant now = now();
		if (!suspension.isActiveAt(now)) {
			throw new BusinessException(UserErrorCode.SUSPENSION_NOT_ACTIVE);
		}
		suspension.lift(now, adminId, reason);
		userSuspensionRepository.flush();
		log.info("정지를 해제했습니다. adminId={}, userId={}, suspensionId={}", adminId, userId, suspensionId);
		return describe(user);
	}

	/**
	 * 그 사람의 프로필 사진을 없애고 사유를 남긴다. 그 사람은 두더지로만 보인다. 사진의 줄은 바로 지우고 파일은 커밋한 뒤에 지운다.
	 * 계정 줄(공유), 프로필 줄 순서로 잠가 그 사람의 내 정보 저장과 차례로 처리한다.
	 *
	 * @throws BusinessException 없거나 탈퇴한 계정이면 {@code USER_NOT_FOUND}, 프로필 사진이 없으면
	 *         {@code PROFILE_IMAGE_NOT_SET}
	 */
	@Transactional
	public AdminUserResponse removeProfileImage(Long adminId, Long userId, String reason) {
		User user = userRepository.findByIdForShare(userId)
				.filter(User::isActive)
				.orElseThrow(() -> new BusinessException(UserErrorCode.USER_NOT_FOUND));
		UserProfile profile = userProfileRepository.findByIdForUpdate(userId)
				.orElseThrow(() -> new BusinessException(UserErrorCode.USER_NOT_FOUND));
		Long imageId = profile.getProfileImageId();
		if (imageId == null) {
			throw new BusinessException(UserErrorCode.PROFILE_IMAGE_NOT_SET);
		}
		profile.changeProfileImage(null, null);
		userProfileRepository.flush();
		imageService.discard(imageId);
		ProfileImageRemoval removal = profileImageRemovalRepository
				.saveAndFlush(ProfileImageRemoval.of(userId, reason, adminId));
		log.info("프로필 사진을 지웠습니다. adminId={}, userId={}, removalId={}", adminId, userId, removal.getId());
		return describe(user);
	}

	private AdminUserResponse describe(User user) {
		Instant now = now();
		List<UserSuspension> suspensions = userSuspensionRepository.findByUserIdOrderByIdDesc(user.getId());
		Set<Long> adminIds = new HashSet<>();
		suspensions.forEach(suspension -> {
			adminIds.add(suspension.getImposedBy());
			adminIds.add(suspension.getLiftedBy());
		});
		List<ProfileImageRemoval> removals = profileImageRemovalRepository.findByUserIdOrderByIdDesc(user.getId());
		removals.forEach(removal -> adminIds.add(removal.getRemovedBy()));
		adminIds.remove(null);
		Map<Long, UserDisplayResponse> admins = userDisplayService.getAll(adminIds);
		List<Suspension> items = suspensions.stream()
				.map(suspension -> new Suspension(suspension.getId(), suspension.getReason(),
						suspension.getStartsAt(), suspension.getEndsAt(), admin(admins, suspension.getImposedBy()),
						suspension.isActiveAt(now), suspension.getLiftedAt(),
						admin(admins, suspension.getLiftedBy()), suspension.getLiftReason()))
				.toList();
		// 정지가 겹치면(옛 기록) 로그인이 알리는 것과 같게 가장 늦게 끝나는 것을 준다.
		Suspension current = items.stream()
				.filter(Suspension::isActive)
				.max((a, b) -> a.endsAt().compareTo(b.endsAt()))
				.orElse(null);
		UserDisplayResponse display = Objects.requireNonNullElseGet(userDisplayService.get(user.getId()),
				() -> UserDisplayResponse.withdrawn(user.getId()));
		List<AdminUserResponse.ProfileImageRemoval> removed = removals.stream()
				.map(removal -> new AdminUserResponse.ProfileImageRemoval(removal.getId(), removal.getReason(),
						admin(admins, removal.getRemovedBy()), removal.getCreatedAt()))
				.toList();
		return new AdminUserResponse(display, user.getRole() == UserRole.ADMIN, current, items, removed);
	}

	private static AdminName admin(Map<Long, UserDisplayResponse> admins, Long adminId) {
		if (adminId == null) {
			return null;
		}
		UserDisplayResponse display = admins.get(adminId);
		return new AdminName(adminId, display == null ? null : display.nickname());
	}

	private Instant now() {
		return Instant.now(clock).truncatedTo(ChronoUnit.MICROS);
	}

}
