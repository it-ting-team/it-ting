package com.itting.user.service;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import com.itting.global.error.BusinessException;
import com.itting.global.response.ApiError;
import com.itting.user.domain.UserProjectLink;
import com.itting.user.dto.ProfileUpdateRequest;
import com.itting.user.dto.ProjectLinkResponse;
import com.itting.user.repository.UserProjectLinkRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** 땅굴에 올린 관통 프로젝트 링크를 읽고, 내 정보 저장 안에서 목록 전체를 저장한다(KAN-168). */
@Service
@Transactional(readOnly = true)
public class UserProjectLinkService {

	private final UserProjectLinkRepository projectLinkRepository;

	public UserProjectLinkService(UserProjectLinkRepository projectLinkRepository) {
		this.projectLinkRepository = projectLinkRepository;
	}

	/** 한 사람의 프로젝트 링크를 보이는 순서로 준다. 없으면 빈 목록이다. */
	public List<ProjectLinkResponse> getAll(Long userId) {
		return projectLinkRepository.findAllByUserIdOrderBySortOrderAsc(userId).stream()
				.map(ProjectLinkResponse::from)
				.toList();
	}

	/** 여러 사람의 프로젝트 링크를 한 번에 읽어 사람별로 묶는다. 올린 것이 없는 사람은 담지 않는다. */
	public Map<Long, List<ProjectLinkResponse>> getAllByUserIds(Collection<Long> userIds) {
		return projectLinkRepository.findAllByUserIdInOrderByUserIdAscSortOrderAsc(userIds).stream()
				.collect(Collectors.groupingBy(UserProjectLink::getUserId,
						Collectors.mapping(ProjectLinkResponse::from, Collectors.toList())));
	}

	/**
	 * 보낸 목록으로 바꾼다. {@code id}가 있으면 그 줄을 고치고, 없으면 새로 만들고, 목록에서 빠진 줄은 지운다. 보낸 순서가 보이는
	 * 순서다. 같은 사람의 저장이 겹치지 않게 프로필 행을 잠근 트랜잭션 안에서만 부른다.
	 *
	 * @throws BusinessException 내 것이 아니거나 없는 {@code id}, 두 번 보낸 {@code id}가 있으면 {@code INVALID_INPUT}과
	 *         {@code projects[n].id}. 아무것도 바꾸지 않는다
	 */
	@Transactional(propagation = Propagation.MANDATORY)
	public void replaceAll(Long userId, List<ProfileUpdateRequest.Project> projects) {
		Map<Long, UserProjectLink> current = new HashMap<>();
		projectLinkRepository.findAllByUserIdOrderBySortOrderAsc(userId)
				.forEach(link -> current.put(link.getId(), link));

		// 찾은 줄은 current에서 빼므로, 남의 것 · 없는 것 · 두 번째로 온 것은 모두 null이 된다.
		List<UserProjectLink> kept = new ArrayList<>(projects.size());
		List<ApiError.FieldError> fields = new ArrayList<>();
		for (int i = 0; i < projects.size(); i++) {
			Long id = projects.get(i).id();
			UserProjectLink link = id == null ? null : current.remove(id);
			if (id != null && link == null) {
				fields.add(new ApiError.FieldError("projects[" + i + "].id", "고칠 수 없는 프로젝트입니다."));
			}
			kept.add(link);
		}
		if (!fields.isEmpty()) {
			throw BusinessException.invalidInput(fields);
		}

		projectLinkRepository.deleteAll(current.values());
		for (int i = 0; i < projects.size(); i++) {
			ProfileUpdateRequest.Project project = projects.get(i);
			UserProjectLink link = kept.get(i);
			if (link == null) {
				projectLinkRepository.save(UserProjectLink.create(userId, project.title(), project.summary(),
						project.url(), i + 1));
			}
			else {
				link.change(project.title(), project.summary(), project.url(), i + 1);
			}
		}
	}

}
