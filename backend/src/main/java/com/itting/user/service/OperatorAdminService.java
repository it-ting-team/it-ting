package com.itting.user.service;

import java.time.Clock;
import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

import com.itting.auth.service.SessionService;
import com.itting.global.error.BusinessException;
import com.itting.global.error.CommonErrorCode;
import com.itting.user.domain.AdminRoleAction;
import com.itting.user.domain.AdminRoleHistory;
import com.itting.user.domain.User;
import com.itting.user.domain.UserErrorCode;
import com.itting.user.dto.AdminUserResponse.AdminName;
import com.itting.user.dto.OperatorCandidateResponse;
import com.itting.user.dto.OperatorListResponse;
import com.itting.user.dto.OperatorResponse;
import com.itting.user.dto.UserDisplayResponse;
import com.itting.user.repository.AdminRoleHistoryRepository;
import com.itting.user.repository.UserRepository;
import com.itting.user.repository.UserSuspensionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * 관리자 화면의 운영자 관리({@code docs/spec/11-admin.md}의 운영자, {@code docs/api/11-admin.md}): 목록, 이메일로 계정 찾기,
 * 지정, 빼기. 운영자는 관리자 역할({@code user.role = ADMIN})이 있는 계정이다.
 *
 * <p>역할은 로그인할 때 세션에 담긴다. 지정은 그 사람이 다시 로그인해야 적용되고, 빼기는 그 사람의 세션을 지워 바로 적용한다.
 * 세션에 담긴 역할이 옛것일 수 있으므로, 바꾸는 일은 부른 사람이 지금도 관리자인지 DB에서 다시 본다.
 */
@Service
public class OperatorAdminService {

	private static final Logger log = LoggerFactory.getLogger(OperatorAdminService.class);

	private final UserRepository userRepository;

	private final UserSuspensionRepository userSuspensionRepository;

	private final AdminRoleHistoryRepository adminRoleHistoryRepository;

	private final UserDisplayService userDisplayService;

	private final SessionService sessionService;

	private final Clock clock;

	public OperatorAdminService(UserRepository userRepository, UserSuspensionRepository userSuspensionRepository,
			AdminRoleHistoryRepository adminRoleHistoryRepository, UserDisplayService userDisplayService,
			SessionService sessionService, Clock clock) {
		this.userRepository = userRepository;
		this.userSuspensionRepository = userSuspensionRepository;
		this.adminRoleHistoryRepository = adminRoleHistoryRepository;
		this.userDisplayService = userDisplayService;
		this.sessionService = sessionService;
		this.clock = clock;
	}

	@Transactional(readOnly = true)
	public OperatorListResponse list(Long adminId) {
		return new OperatorListResponse(describe(adminId, userRepository.findAdmins()));
	}

	/**
	 * 가입 이메일이나 Google 이메일이 정확히 같은(대소문자만 가리지 않는다) 활동 중인 계정 하나를 찾는다. 일부만 적어서는 찾지 못한다.
	 *
	 * @throws BusinessException 그런 계정이 없으면 {@code OPERATOR_CANDIDATE_NOT_FOUND}
	 */
	@Transactional(readOnly = true)
	public OperatorCandidateResponse findCandidate(String email) {
		User user = findByExactEmail(email)
				.orElseThrow(() -> new BusinessException(UserErrorCode.OPERATOR_CANDIDATE_NOT_FOUND));
		boolean canGrant = !user.isAdmin() && user.isOnboarded() && !isSuspended(user.getId());
		return new OperatorCandidateResponse(user.getId(), userDisplayService.get(user.getId()), emailOf(user),
				user.isAdmin(), canGrant);
	}

	/**
	 * 1. 부른 사람과 대상 계정 잠금 → 2. 부른 사람이 지금도 관리자인지 → 3. 지정할 수 있는 계정인지 → 4. 역할을 주고 기록.
	 * 그 사람의 세션은 건드리지 않는다. 다시 로그인하면 관리자다.
	 *
	 * @throws BusinessException 부른 사람이 더는 관리자가 아니면 {@code FORBIDDEN}, 없거나 탈퇴한 계정이면
	 *         {@code USER_NOT_FOUND}, 이미 운영자면 {@code OPERATOR_ALREADY}, 온보딩을 마치지 않았거나 정지 중이면
	 *         {@code OPERATOR_NOT_ALLOWED}
	 */
	@Transactional
	public OperatorResponse grant(Long adminId, Long userId) {
		Map<Long, User> locked = userRepository.findBothForUpdate(adminId, userId);
		requireAdmin(locked.get(adminId));
		User user = Optional.ofNullable(locked.get(userId))
				.filter(User::isActive)
				.orElseThrow(() -> new BusinessException(UserErrorCode.USER_NOT_FOUND));
		if (user.isAdmin()) {
			throw new BusinessException(UserErrorCode.OPERATOR_ALREADY);
		}
		if (!user.isOnboarded() || isSuspended(userId)) {
			throw new BusinessException(UserErrorCode.OPERATOR_NOT_ALLOWED);
		}
		user.grantAdmin();
		adminRoleHistoryRepository.saveAndFlush(AdminRoleHistory.of(userId, AdminRoleAction.GRANTED, adminId));
		log.info("운영자로 지정했습니다. adminId={}, userId={}", adminId, userId);
		return describe(adminId, List.of(user)).get(0);
	}

	/**
	 * 1. 활동 중인 관리자 계정을 모두 잠금 → 2. 부른 사람이 지금도 관리자인지 → 3. 자기 자신이 아닌지, 대상이 운영자인지 →
	 * 4. 역할을 빼고 기록 → 5. 그 사람의 세션을 모든 기기에서 지움(커밋한 뒤에 한 번 더).
	 *
	 * <p>자기 자신은 뺄 수 없고 관리자 줄을 모두 잠그므로, 빼기가 성공하면 부른 사람은 늘 운영자로 남는다. 두 운영자가 동시에 서로를
	 * 빼도 나중 것은 2에서 막혀 운영자가 0명이 되지 않는다.
	 *
	 * @throws BusinessException 부른 사람이 더는 관리자가 아니면 {@code FORBIDDEN}, 자기 자신이면
	 *         {@code OPERATOR_SELF_REMOVE}, 운영자가 아닌 계정이면 {@code OPERATOR_NOT_FOUND}
	 */
	@Transactional
	public void revoke(Long adminId, Long userId) {
		List<User> admins = userRepository.findAdminsForUpdate();
		if (admins.stream().noneMatch(admin -> admin.getId().equals(adminId))) {
			throw new BusinessException(CommonErrorCode.FORBIDDEN);
		}
		if (userId.equals(adminId)) {
			throw new BusinessException(UserErrorCode.OPERATOR_SELF_REMOVE);
		}
		User user = admins.stream()
				.filter(admin -> admin.getId().equals(userId))
				.findFirst()
				.orElseThrow(() -> new BusinessException(UserErrorCode.OPERATOR_NOT_FOUND));
		user.revokeAdmin();
		adminRoleHistoryRepository.saveAndFlush(AdminRoleHistory.of(userId, AdminRoleAction.REVOKED, adminId));
		// 세션에 관리자 역할이 담겨 있다. 지우지 않으면 세션이 끝날 때까지 관리자 API를 부를 수 있다.
		sessionService.endAll(userId);
		// 커밋 직전에 로그인해 옛 역할로 생긴 세션이 남지 않게 커밋한 뒤에 한 번 더 지운다.
		TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
			@Override
			public void afterCommit() {
				sessionService.endAll(userId);
			}
		});
		log.info("운영자에서 뺐습니다. adminId={}, userId={}", adminId, userId);
	}

	private static void requireAdmin(User actor) {
		if (actor == null || !actor.isActive() || !actor.isAdmin()) {
			throw new BusinessException(CommonErrorCode.FORBIDDEN);
		}
	}

	/** DB의 정렬 규칙은 악센트도 가리지 않으므로(é = e), 찾은 뒤 글자가 같은지(대소문자만 빼고) 한 번 더 본다. */
	private Optional<User> findByExactEmail(String email) {
		Optional<User> byEmail = userRepository.findByEmail(email)
				.filter(user -> email.equalsIgnoreCase(user.getEmail()));
		if (byEmail.isPresent()) {
			return byEmail.filter(User::isActive);
		}
		return userRepository.findByGoogleEmail(email).stream()
				.filter(user -> email.equalsIgnoreCase(user.getGoogleEmail()))
				.filter(User::isActive)
				.findFirst();
	}

	private boolean isSuspended(Long userId) {
		return !userSuspensionRepository.findActive(userId, Instant.now(clock)).isEmpty();
	}

	private List<OperatorResponse> describe(Long adminId, List<User> operators) {
		List<Long> ids = operators.stream().map(User::getId).toList();
		// 계정마다 가장 최근 기록이 "지정"일 때만 지정한 사람과 시각을 보여 준다(DB에서 직접 다시 켠 운영자는 비운다).
		Map<Long, AdminRoleHistory> latest = new HashMap<>();
		if (!ids.isEmpty()) {
			adminRoleHistoryRepository.findByUserIdsLatestFirst(ids)
					.forEach(history -> latest.putIfAbsent(history.getUserId(), history));
		}
		latest.values().removeIf(history -> history.getAction() != AdminRoleAction.GRANTED);
		Set<Long> displayIds = new HashSet<>(ids);
		latest.values().forEach(history -> displayIds.add(history.getActorId()));
		Map<Long, UserDisplayResponse> displays = userDisplayService.getAll(displayIds);
		return operators.stream().map(user -> {
			AdminRoleHistory granted = latest.get(user.getId());
			UserDisplayResponse display = Objects.requireNonNullElseGet(displays.get(user.getId()),
					() -> UserDisplayResponse.withdrawn(user.getId()));
			AdminName grantedBy = null;
			if (granted != null) {
				UserDisplayResponse actor = displays.get(granted.getActorId());
				grantedBy = new AdminName(granted.getActorId(), actor == null ? null : actor.nickname());
			}
			return new OperatorResponse(display, emailOf(user), user.getId().equals(adminId), grantedBy,
					granted == null ? null : granted.getCreatedAt());
		}).toList();
	}

	private static String emailOf(User user) {
		return user.getEmail() != null ? user.getEmail() : user.getGoogleEmail();
	}

}
