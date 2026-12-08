package com.itting.notice.service;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

import com.itting.global.error.BusinessException;
import com.itting.notice.domain.Notice;
import com.itting.notice.domain.NoticeErrorCode;
import com.itting.notice.dto.NoticeResponse;
import com.itting.notice.dto.NoticeSaveRequest;
import com.itting.notice.repository.NoticeRepository;
import com.itting.notification.domain.NotificationType;
import com.itting.notification.service.NotificationService;
import com.itting.user.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 관리자가 공지를 올리고 고치고 지운다({@code docs/spec/11-admin.md}의 공지, {@code docs/api/11-admin.md}).
 */
@Service
@Transactional
public class NoticeAdminService {

	private static final Logger log = LoggerFactory.getLogger(NoticeAdminService.class);

	private final NoticeRepository noticeRepository;

	private final UserRepository userRepository;

	private final NotificationService notificationService;

	private final Clock clock;

	public NoticeAdminService(NoticeRepository noticeRepository, UserRepository userRepository,
			NotificationService notificationService, Clock clock) {
		this.noticeRepository = noticeRepository;
		this.userRepository = userRepository;
		this.notificationService = notificationService;
		this.clock = clock;
	}

	/**
	 * 공지를 올리고 탈퇴하지 않은 모든 계정에 공지 알림을 만든다. 올린 관리자와 공지 알림을 끈 사람은 받지 않는다
	 * ({@link NotificationService}의 규칙). 공지와 알림은 한 트랜잭션이다.
	 */
	public NoticeResponse create(Long adminId, NoticeSaveRequest request) {
		Notice notice = noticeRepository
				.saveAndFlush(Notice.create(request.category(), request.title(), request.content()));
		notificationService.notifyAll(userRepository.findActiveIds(), NotificationType.NOTICE_PUBLISHED, adminId,
				notice.getId());
		log.info("공지를 올렸습니다. adminId={}, noticeId={}", adminId, notice.getId());
		return toResponse(notice);
	}

	/**
	 * 분류, 제목, 본문을 보낸 값으로 바꾼다. 올린 시각은 그대로이고 알림을 다시 보내지 않는다.
	 *
	 * @throws BusinessException 없거나 삭제한 공지면 {@code NOTICE_NOT_FOUND}
	 */
	public NoticeResponse update(Long adminId, Long noticeId, NoticeSaveRequest request) {
		Notice notice = find(noticeId);
		notice.update(request.category(), request.title(), request.content());
		log.info("공지를 고쳤습니다. adminId={}, noticeId={}", adminId, noticeId);
		return toResponse(notice);
	}

	/**
	 * 지운다. 줄은 남기고 {@code deleted_at}을 채운다. 이미 간 공지 알림은 그대로 둔다.
	 *
	 * @throws BusinessException 없거나 이미 삭제한 공지면 {@code NOTICE_NOT_FOUND}
	 */
	public void delete(Long adminId, Long noticeId) {
		find(noticeId).delete(Instant.now(clock).truncatedTo(ChronoUnit.MICROS));
		log.info("공지를 지웠습니다. adminId={}, noticeId={}", adminId, noticeId);
	}

	/** 줄을 잠그고 읽는다. 고치기와 지우기가 같은 공지에 동시에 오면 차례로 처리된다. */
	private Notice find(Long noticeId) {
		return noticeRepository.findForUpdate(noticeId)
				.orElseThrow(() -> new BusinessException(NoticeErrorCode.NOTICE_NOT_FOUND));
	}

	private static NoticeResponse toResponse(Notice notice) {
		return new NoticeResponse(notice.getId(), notice.getCategory(), notice.getTitle(), notice.getContent(),
				notice.getCreatedAt());
	}

}
