package com.itting.community.service;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

import com.itting.community.domain.Comment;
import com.itting.community.domain.CommunityErrorCode;
import com.itting.community.domain.Post;
import com.itting.community.domain.PostStatus;
import com.itting.community.domain.Report;
import com.itting.community.domain.ReportAction;
import com.itting.community.domain.ReportActionType;
import com.itting.community.domain.ReportHandling;
import com.itting.community.domain.ReportReason;
import com.itting.community.domain.ReportStatus;
import com.itting.community.domain.ReportTargetState;
import com.itting.community.domain.ReportTargetStatus;
import com.itting.community.domain.ReportTargetType;
import com.itting.community.dto.AdminReportTargetDetailResponse;
import com.itting.community.dto.AdminReportTargetDetailResponse.Closing;
import com.itting.community.dto.AdminReportTargetDetailResponse.ReportItem;
import com.itting.community.dto.AdminReportTargetDetailResponse.Restore;
import com.itting.community.dto.AdminReportTargetDetailResponse.Version;
import com.itting.community.dto.AdminReportTargetListResponse;
import com.itting.community.dto.AdminReportTargetResponse;
import com.itting.community.dto.AdminReportTargetResponse.Admin;
import com.itting.community.dto.AdminReportTargetResponse.Handling;
import com.itting.community.dto.AdminReportTargetResponse.OwnerHistory;
import com.itting.community.repository.CommentRepository;
import com.itting.community.repository.PostRepository;
import com.itting.community.repository.ReportActionRepository;
import com.itting.community.repository.ReportAdminQueryRepository;
import com.itting.community.repository.ReportAdminQueryRepository.ReportRow;
import com.itting.community.repository.ReportAdminQueryRepository.RestoreRow;
import com.itting.community.repository.ReportAdminQueryRepository.TargetKey;
import com.itting.community.repository.ReportAdminQueryRepository.TargetSnapshot;
import com.itting.community.repository.ReportRepository;
import com.itting.global.error.BusinessException;
import com.itting.guestbook.service.GuestbookReportService;
import com.itting.guestbook.service.GuestbookReportService.HandleableEntry;
import com.itting.user.dto.UserDisplayResponse;
import com.itting.user.service.UserDisplayService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 관리자의 신고 처리({@code docs/spec/11-admin.md}의 신고 처리, {@code docs/api/11-admin.md}).
 *
 * <p>처리는 신고 한 건이 아니라 대상에 한 번 하고, 그 대상의 닫지 않은 신고를 모두 닫는다. 대상을 잠근 뒤 신고를 잠그므로
 * (신고를 받는 {@link ReportService}와 같은 순서) 처리하는 동안 들어온 신고는 처리 뒤에 새로 세어진다.
 */
@Service
public class ReportAdminService {

	private final ReportRepository reportRepository;

	private final ReportActionRepository reportActionRepository;

	private final ReportAdminQueryRepository queryRepository;

	private final PostRepository postRepository;

	private final CommentRepository commentRepository;

	private final GuestbookReportService guestbookReportService;

	private final UserDisplayService userDisplayService;

	private final Clock clock;

	public ReportAdminService(ReportRepository reportRepository, ReportActionRepository reportActionRepository,
			ReportAdminQueryRepository queryRepository, PostRepository postRepository,
			CommentRepository commentRepository, GuestbookReportService guestbookReportService,
			UserDisplayService userDisplayService, Clock clock) {
		this.reportRepository = reportRepository;
		this.reportActionRepository = reportActionRepository;
		this.queryRepository = queryRepository;
		this.postRepository = postRepository;
		this.commentRepository = commentRepository;
		this.guestbookReportService = guestbookReportService;
		this.userDisplayService = userDisplayService;
		this.clock = clock;
	}

	/**
	 * @param ownerId null이 아니면 그 사람이 쓴 대상과 그 사람을 신고한 것만 준다(사용자 조치 화면)
	 */
	@Transactional(readOnly = true)
	public AdminReportTargetListResponse getTargets(ReportTargetStatus status, Long ownerId, int page, int size) {
		long totalItems = queryRepository.countTargets(status, ownerId);
		List<AdminReportTargetResponse> items = queryRepository
				.findTargets(status, ownerId, size, (long) (page - 1) * size)
				.stream()
				.map(key -> describe(key, queryRepository.findReports(key), queryRepository.findRestores(key)))
				.toList();
		return new AdminReportTargetListResponse(items, page, size, totalItems,
				(int) ((totalItems + size - 1) / size));
	}

	/**
	 * 신고마다 신고한 사람을 함께 준다({@code docs/spec/11-admin.md}의 신고 처리 6). 신고당한 사람에게는 누가 신고했는지
	 * 알리지 않으므로, 부른 관리자가 그 대상의 신고당한 사람이면 신고한 사람을 모두 비운다. 신고당한 사람을 알 수 없는 대상
	 * (쓴 사람이나 땅굴 주인이 지워 줄이 없는 방명록 글)은 부른 관리자가 그 글을 쓴 사람일 수 있으므로 누구에게나 비운다.
	 *
	 * @param adminId 부른 관리자
	 * @throws BusinessException 신고받은 적이 없는 대상이면 {@code REPORT_TARGET_NOT_FOUND}
	 */
	@Transactional(readOnly = true)
	public AdminReportTargetDetailResponse getTarget(Long adminId, ReportTargetType targetType, Long targetId) {
		TargetKey key = new TargetKey(targetType, targetId);
		List<ReportRow> reports = queryRepository.findReports(key);
		if (reports.isEmpty()) {
			throw new BusinessException(CommunityErrorCode.REPORT_TARGET_NOT_FOUND);
		}
		List<RestoreRow> restores = queryRepository.findRestores(key);
		List<Version> versions = queryRepository.findVersions(key).stream()
				.map(row -> new Version(row.version(), row.title(), row.content(), row.createdAt()))
				.toList();
		AdminReportTargetResponse target = describe(key, reports, restores);
		boolean hideReporters = target.owner() == null || target.owner().id().equals(adminId);
		Map<Long, UserDisplayResponse> reporters = hideReporters ? Map.of()
				: userDisplayService.getAll(reports.stream().map(ReportRow::reporterId).toList());
		List<ReportItem> items = reports.stream()
				.map(row -> new ReportItem(row.id(), reporters.get(row.reporterId()), row.reason(), row.detail(),
						row.targetVersion(), row.createdAt(), closing(row)))
				.toList();
		List<Restore> restored = restores.stream()
				.map(row -> new Restore(row.reason(), admin(row.adminId()), row.createdAt()))
				.toList();
		return new AdminReportTargetDetailResponse(target, versions, items, restored);
	}

	/**
	 * 1. 대상 잠금 → 2. 닫지 않은 신고 잠금 → 3. 지금 상태에서 할 수 있는 처리인지 → 4. 대상을 복구하거나 지움 → 5. 신고를
	 * 닫고 기록. 4와 5는 한 트랜잭션이다. 글 · 댓글을 지우면 함께 지워진 댓글 · 답글의 신고도 4에서 닫는다
	 * ({@link #closeReportsOfDeletedComments}).
	 *
	 * @throws BusinessException 신고받은 적이 없는 대상이면 {@code REPORT_TARGET_NOT_FOUND}, 닫을 신고가 없으면
	 *         {@code REPORT_ALREADY_HANDLED}, 지금 상태에서 할 수 없는 처리면 {@code REPORT_ACTION_NOT_ALLOWED}
	 */
	@Transactional
	public void handle(Long adminId, ReportTargetType targetType, Long targetId, ReportHandling handling,
			String reason) {
		if (!reportRepository.existsByTargetTypeAndTargetId(targetType, targetId)) {
			throw new BusinessException(CommunityErrorCode.REPORT_TARGET_NOT_FOUND);
		}
		Post post = targetType == ReportTargetType.POST
				? postRepository.findByIdForUpdate(targetId).orElse(null) : null;
		Comment comment = targetType == ReportTargetType.COMMENT
				? commentRepository.findByIdForUpdate(targetId).orElse(null) : null;
		HandleableEntry entry = targetType == ReportTargetType.GUESTBOOK
				? guestbookReportService.lockHandleable(targetId).orElse(null) : null;
		ReportTargetState state = switch (targetType) {
			case POST -> post == null ? ReportTargetState.DELETED : stateOf(post.getStatus());
			case COMMENT -> comment == null ? ReportTargetState.DELETED : stateOf(comment.getStatus());
			case GUESTBOOK -> entry == null ? ReportTargetState.DELETED
					: entry.hidden() ? ReportTargetState.HIDDEN : ReportTargetState.PUBLIC;
			case MEMBER -> ReportTargetState.PUBLIC;
		};
		Long ownerId = switch (targetType) {
			case POST -> post == null ? null : post.getAuthorId();
			case COMMENT -> comment == null ? null : comment.getAuthorId();
			case GUESTBOOK -> entry == null ? null : entry.authorId();
			case MEMBER -> targetId;
		};

		List<Report> open = reportRepository.findAllForUpdate(targetType, targetId, ReportStatus.RECEIVED);
		if (open.isEmpty()) {
			throw new BusinessException(CommunityErrorCode.REPORT_ALREADY_HANDLED);
		}
		if (!allowedActions(targetType, state).contains(handling)) {
			throw new BusinessException(CommunityErrorCode.REPORT_ACTION_NOT_ALLOWED);
		}

		if (handling == ReportHandling.RESTORE) {
			switch (targetType) {
				case POST -> post.restore();
				case COMMENT -> comment.restore();
				case GUESTBOOK -> guestbookReportService.restoreByAdmin(targetId);
				case MEMBER -> throw new IllegalStateException();
			}
			reportActionRepository.save(ReportAction.restore(adminId, reason, targetType, targetId,
					open.getLast().getId(), ownerId));
		}
		else if (handling == ReportHandling.DELETE) {
			Instant now = Instant.now(clock).truncatedTo(ChronoUnit.MICROS);
			switch (targetType) {
				case POST -> {
					List<Long> commentIds = commentRepository.findLiveIdsOfPost(targetId);
					post.delete(now);
					postRepository.deleteCommentsOf(targetId, now);
					closeReportsOfDeletedComments(adminId, reason, commentIds);
				}
				case COMMENT -> {
					comment.delete(now);
					if (!comment.isReply()) {
						List<Long> replyIds = commentRepository.findLiveIdsOfParent(targetId);
						commentRepository.deleteRepliesOf(targetId, now);
						closeReportsOfDeletedComments(adminId, reason, replyIds);
					}
				}
				case GUESTBOOK -> guestbookReportService.deleteByAdmin(targetId);
				case MEMBER -> throw new IllegalStateException();
			}
		}
		ReportActionType actionType = handling == ReportHandling.DELETE ? ReportActionType.REPORT_ACTIONED
				: ReportActionType.REPORT_DISMISSED;
		for (Report report : open) {
			report.resolve();
			reportActionRepository.save(ReportAction.close(actionType, adminId, reason, report.getId(), ownerId));
		}
	}

	/**
	 * 글 · 댓글과 함께 지워진 댓글 · 답글에 열려 있는 신고를 닫는다. 관리자가 그 댓글을 판단해 지운 것이 아니므로 문제없음
	 * ({@code REPORT_DISMISSED})으로 남기고, 사유는 글 · 댓글을 지운 사유를 그대로 적는다. 댓글을 쓴 사람의 "신고로 삭제된
	 * 횟수"는 늘지 않는다. 이렇게 닫지 않으면 지워진 대상의 신고가 목록에 남아 관리자가 하나씩 닫아야 한다.
	 *
	 * @param commentIds 이번에 함께 지워진 댓글 · 답글. 그 전에 이미 지워져 있던 것은 들어 있지 않다
	 */
	private void closeReportsOfDeletedComments(Long adminId, String reason, List<Long> commentIds) {
		if (commentIds.isEmpty()) {
			return;
		}
		List<Report> open = reportRepository.findAllForUpdateIn(ReportTargetType.COMMENT, commentIds,
				ReportStatus.RECEIVED);
		if (open.isEmpty()) {
			return;
		}
		Map<Long, Long> authorIds = new HashMap<>();
		commentRepository.findAllById(open.stream().map(Report::getTargetId).distinct().toList())
				.forEach(deleted -> authorIds.put(deleted.getId(), deleted.getAuthorId()));
		for (Report report : open) {
			report.resolve();
			reportActionRepository.save(ReportAction.close(ReportActionType.REPORT_DISMISSED, adminId, reason,
					report.getId(), authorIds.get(report.getTargetId())));
		}
	}

	/** 대상의 종류와 상태에서 할 수 있는 처리({@code docs/spec/11-admin.md}의 신고 처리 4). 지워진 대상은 닫기만 한다. */
	static List<ReportHandling> allowedActions(ReportTargetType targetType, ReportTargetState state) {
		if (targetType == ReportTargetType.MEMBER || state == ReportTargetState.DELETED) {
			return List.of(ReportHandling.DISMISS);
		}
		return state == ReportTargetState.HIDDEN ? List.of(ReportHandling.RESTORE, ReportHandling.DELETE)
				: List.of(ReportHandling.DISMISS, ReportHandling.DELETE);
	}

	private static ReportTargetState stateOf(PostStatus status) {
		return ReportTargetState.valueOf(status.name());
	}

	private AdminReportTargetResponse describe(TargetKey key, List<ReportRow> reports, List<RestoreRow> restores) {
		TargetSnapshot snapshot = queryRepository.findSnapshot(key);
		List<ReportRow> open = reports.stream().filter(row -> row.status() == ReportStatus.RECEIVED).toList();
		ReportTargetStatus status = open.isEmpty() ? ReportTargetStatus.CLOSED : ReportTargetStatus.OPEN;
		List<ReportRow> counted = open.isEmpty() ? reports : open;
		List<ReportReason> reasons = counted.stream().map(ReportRow::reason).distinct().toList();

		// 지운 방명록 글은 행이 없다. 처리할 때 적어 둔 작성자를 쓴다.
		Long ownerId = snapshot.ownerId() != null ? snapshot.ownerId() : recordedOwner(reports, restores);
		return new AdminReportTargetResponse(key.targetType(), key.targetId(), snapshot.state(), snapshot.postId(),
				snapshot.title(), snapshot.content(), ownerId == null ? null : userDisplayService.get(ownerId),
				ownerId == null ? null : new OwnerHistory(queryRepository.countActionedTargets(ownerId),
						queryRepository.countSuspensions(ownerId)),
				reasons, counted.size(), counted.getLast().createdAt(), status,
				open.isEmpty() ? List.of() : allowedActions(key.targetType(), snapshot.state()),
				lastHandling(reports, restores));
	}

	private static Long recordedOwner(List<ReportRow> reports, List<RestoreRow> restores) {
		List<Long> owners = new ArrayList<>();
		reports.forEach(row -> owners.add(row.actionOwnerId()));
		restores.forEach(row -> owners.add(row.ownerId()));
		return owners.stream().filter(Objects::nonNull).findFirst().orElse(null);
	}

	/**
	 * 가장 최근에 닫은 기록으로 마지막 처리를 만든다. 복구는 닫지 않은 신고를 모두 닫으므로, 그 신고까지 덮는 복구 기록이 있으면
	 * 복구로 닫은 것이다.
	 */
	private Handling lastHandling(List<ReportRow> reports, List<RestoreRow> restores) {
		Optional<ReportRow> last = reports.stream()
				.filter(row -> row.actionId() != null)
				.max(Comparator.comparing(ReportRow::actionId));
		if (last.isEmpty()) {
			return null;
		}
		ReportRow row = last.get();
		boolean restored = restores.stream().anyMatch(restore -> restore.restoredThroughReportId() != null
				&& restore.restoredThroughReportId() >= row.id());
		ReportHandling action = row.actionType() == ReportActionType.REPORT_ACTIONED ? ReportHandling.DELETE
				: restored ? ReportHandling.RESTORE : ReportHandling.DISMISS;
		return new Handling(action, row.actionReason(), admin(row.actionAdminId()), row.actionAt());
	}

	private static String resultOf(ReportActionType actionType) {
		return actionType == ReportActionType.REPORT_ACTIONED ? "ACTIONED" : "DISMISSED";
	}

	private Closing closing(ReportRow row) {
		return row.actionId() == null ? null
				: new Closing(resultOf(row.actionType()), row.actionReason(), admin(row.actionAdminId()),
						row.actionAt());
	}

	private Admin admin(Long adminId) {
		return new Admin(adminId, queryRepository.findNickname(adminId).orElse(null));
	}

}
