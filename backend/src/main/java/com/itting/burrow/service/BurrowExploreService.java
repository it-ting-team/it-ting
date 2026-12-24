package com.itting.burrow.service;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import com.itting.burrow.domain.Burrow;
import com.itting.burrow.domain.BurrowEntrance;
import com.itting.burrow.domain.BurrowErrorCode;
import com.itting.burrow.dto.BurrowVisitResponse;
import com.itting.burrow.dto.BurrowVisitResponse.ChatResponse;
import com.itting.burrow.dto.BurrowVisitResponse.ChatStatus;
import com.itting.burrow.dto.FieldDetailResponse;
import com.itting.burrow.dto.FieldDetailResponse.FieldEntranceResponse;
import com.itting.burrow.dto.FieldListResponse;
import com.itting.burrow.dto.FieldListResponse.FieldResponse;
import com.itting.burrow.dto.MyBurrowResponse.AnswerResponse;
import com.itting.burrow.dto.MyBurrowResponse.EntranceResponse;
import com.itting.burrow.repository.BurrowEntranceRepository;
import com.itting.burrow.repository.BurrowRepository;
import com.itting.burrow.repository.FieldEntranceRow;
import com.itting.burrow.repository.FloorBurrowCountRow;
import com.itting.burrow.repository.RegularBurrowRepository;
import com.itting.campus.repository.CampusFloorLocation;
import com.itting.campus.service.CampusService;
import com.itting.global.error.BusinessException;
import com.itting.guestbook.domain.GuestbookEntryStatus;
import com.itting.guestbook.repository.GuestbookEntryRepository;
import com.itting.interest.dto.InterestTagResponse;
import com.itting.interest.service.InterestTagService;
import com.itting.question.repository.UserAnswerRepository;
import com.itting.question.repository.UserAnswerRow;
import com.itting.term.dto.TermListResponse.TermResponse;
import com.itting.term.service.TermService;
import com.itting.user.domain.UserProfile;
import com.itting.user.dto.ProjectLinkResponse;
import com.itting.user.dto.UserDisplayResponse;
import com.itting.user.repository.UserProfileRepository;
import com.itting.user.repository.UserRepository;
import com.itting.user.service.UserDisplayService;
import com.itting.user.service.UserProjectLinkService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class BurrowExploreService {

	private final TermService termService;
	private final CampusService campusService;
	private final BurrowEntranceRepository entranceRepository;
	private final BurrowRepository burrowRepository;
	private final UserRepository userRepository;
	private final UserProfileRepository profileRepository;
	private final UserDisplayService userDisplayService;
	private final InterestTagService interestTagService;
	private final UserAnswerRepository answerRepository;
	private final GuestbookEntryRepository guestbookRepository;
	private final RegularBurrowRepository regularBurrowRepository;
	private final ChatRelationReader chatRelationReader;
	private final UserProjectLinkService projectLinkService;

	public BurrowExploreService(TermService termService, CampusService campusService,
			BurrowEntranceRepository entranceRepository, BurrowRepository burrowRepository, UserRepository userRepository,
			UserProfileRepository profileRepository, UserDisplayService userDisplayService,
			InterestTagService interestTagService, UserAnswerRepository answerRepository,
			GuestbookEntryRepository guestbookRepository, RegularBurrowRepository regularBurrowRepository,
			ChatRelationReader chatRelationReader, UserProjectLinkService projectLinkService) {
		this.termService = termService;
		this.campusService = campusService;
		this.entranceRepository = entranceRepository;
		this.burrowRepository = burrowRepository;
		this.userRepository = userRepository;
		this.profileRepository = profileRepository;
		this.userDisplayService = userDisplayService;
		this.interestTagService = interestTagService;
		this.answerRepository = answerRepository;
		this.guestbookRepository = guestbookRepository;
		this.regularBurrowRepository = regularBurrowRepository;
		this.chatRelationReader = chatRelationReader;
		this.projectLinkService = projectLinkService;
	}

	public FieldListResponse getFields(Long termId) {
		termService.getOpenedTerm(termId);
		Map<Long, Long> counts = entranceRepository.countBurrowsByFloor(termId).stream()
				.collect(Collectors.toMap(FloorBurrowCountRow::campusFloorId, FloorBurrowCountRow::burrowCount));
		// 땅굴이 하나도 없는 층은 목록에서 뺀다(캠퍼스-층 고르기에서 빈 층을 보이지 않음). 순서는 캠퍼스 목록 순서 그대로
		List<FieldResponse> fields = campusService.getCampuses().items().stream()
				.flatMap(campus -> campus.floors().stream())
				.filter(floor -> counts.getOrDefault(floor.id(), 0L) > 0)
				.map(floor -> new FieldResponse(floor.id(), false, counts.get(floor.id()).intValue()))
				.toList();
		return new FieldListResponse(fields);
	}

	public FieldDetailResponse getField(Long viewerId, Long termId, Long campusFloorId) {
		TermResponse term = termService.getOpenedTerm(termId);
		CampusFloorLocation location = campusService.getAvailableFloor(campusFloorId);
		List<FieldEntranceRow> entrances = entranceRepository.findFieldEntrances(termId, campusFloorId);
		if (entrances.isEmpty()) {
			return new FieldDetailResponse(term, campusFloorId, location.campusName(), location.floor(), List.of());
		}
		List<Long> ownerIds = entrances.stream().map(FieldEntranceRow::ownerId).toList();
		Map<Long, UserDisplayResponse> owners = userDisplayService.getAll(ownerIds);
		Map<Long, List<InterestTagResponse>> interests = interestTagService.getTagsForOwners(ownerIds, viewerId);
		Map<Long, List<AnswerResponse>> answers = answerRepository.findRowsByUserIds(ownerIds).stream()
				.collect(Collectors.groupingBy(UserAnswerRow::userId,
						Collectors.mapping(BurrowExploreService::toAnswerResponse, Collectors.toList())));
		Map<Long, List<ProjectLinkResponse>> projects = projectLinkService.getAllByUserIds(ownerIds);
		List<FieldEntranceResponse> items = entrances.stream()
				.map(entrance -> new FieldEntranceResponse(entrance.slot(), entrance.burrowId(),
						viewerId.equals(entrance.ownerId()), owners.get(entrance.ownerId()), entrance.intro(),
						interests.getOrDefault(entrance.ownerId(), List.of()),
						answers.getOrDefault(entrance.ownerId(), List.of()),
						projects.getOrDefault(entrance.ownerId(), List.of())))
				.toList();
		return new FieldDetailResponse(term, campusFloorId, location.campusName(), location.floor(), items);
	}

	public BurrowVisitResponse visit(Long viewerId, Long ownerId) {
		userRepository.findById(ownerId).filter(user -> user.isActive() && user.isOnboarded())
				.orElseThrow(() -> new BusinessException(BurrowErrorCode.BURROW_NOT_FOUND));
		Burrow burrow = burrowRepository.findByUserId(ownerId)
				.orElseThrow(() -> new BusinessException(BurrowErrorCode.BURROW_NOT_FOUND));
		BurrowEntrance entrance = entranceRepository.findByBurrowId(burrow.getId())
				.orElseThrow(() -> new IllegalStateException("입구가 없는 땅굴: " + burrow.getId()));
		UserProfile profile = profileRepository.findById(ownerId)
				.orElseThrow(() -> new IllegalStateException("프로필이 없는 계정: " + ownerId));
		List<AnswerResponse> answers = answerRepository.findRowsByUserIds(List.of(ownerId)).stream()
				.map(BurrowExploreService::toAnswerResponse)
				.toList();
		long guestbookCount = guestbookRepository.countByBurrowIdAndStatus(burrow.getId(), GuestbookEntryStatus.PUBLIC);

		boolean isMine = viewerId.equals(ownerId);
		boolean isRegular = !isMine && regularBurrowRepository.existsByUserIdAndBurrowId(viewerId, burrow.getId());
		ChatResponse chat = isMine ? new ChatResponse(ChatStatus.NONE, null) : chatRelationReader.read(viewerId, ownerId);
		return new BurrowVisitResponse(burrow.getId(), isMine, userDisplayService.get(ownerId),
				profile.getIntro(), burrow.getWallpaper(), interestTagService.getTags(ownerId, viewerId), answers,
				projectLinkService.getAll(ownerId), guestbookCount, isRegular, chat,
				new EntranceResponse(entrance.getTermId(), entrance.getCampusFloorId(), entrance.getSlot()));
	}

	private static AnswerResponse toAnswerResponse(UserAnswerRow row) {
		return new AnswerResponse(row.slot(), row.introQuestionId(), row.question(), row.answer());
	}

}
