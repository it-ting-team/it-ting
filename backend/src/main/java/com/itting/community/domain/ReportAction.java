package com.itting.community.domain;

import com.itting.global.entity.BaseCreatedTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * 관리자가 신고를 닫거나 가려진 대상을 복구한 기록({@code docs/db/community.md}의 report_action). 한 번 쓰면 바꾸지 않는다.
 *
 * <p>신고를 닫은 기록은 신고마다 한 줄이고 대상은 그 신고에서 읽는다. 복구 기록은 대상에 한 줄이고, 복구 직전까지 접수된 가장 큰
 * 신고 id를 적어 그 뒤의 신고만 다시 세게 한다.
 */
@Entity
@Table(name = "report_action")
public class ReportAction extends BaseCreatedTimeEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Enumerated(EnumType.STRING)
	@Column(name = "action_type", nullable = false, updatable = false)
	private ReportActionType actionType;

	@Column(name = "admin_id", nullable = false, updatable = false)
	private Long adminId;

	@Column(nullable = false, updatable = false, columnDefinition = "TEXT")
	private String reason;

	/** 닫은 신고. 복구 기록에서는 비운다. */
	@Column(name = "report_id", updatable = false)
	private Long reportId;

	/** 복구한 대상의 종류. 복구 기록에만 있다. */
	@Enumerated(EnumType.STRING)
	@Column(name = "target_type", updatable = false)
	private ReportTargetType targetType;

	@Column(name = "target_id", updatable = false)
	private Long targetId;

	@Column(name = "restored_through_report_id", updatable = false)
	private Long restoredThroughReportId;

	/** 처리할 때 대상을 쓴 사람(사용자 신고면 그 사용자). 대상이 이미 없어 알 수 없으면 null. */
	@Column(name = "target_owner_id", updatable = false)
	private Long targetOwnerId;

	protected ReportAction() {
	}

	/**
	 * 신고 한 건을 닫은 기록.
	 *
	 * @param actionType {@link ReportActionType#REPORT_ACTIONED} 또는 {@link ReportActionType#REPORT_DISMISSED}
	 */
	public static ReportAction close(ReportActionType actionType, Long adminId, String reason, Long reportId,
			Long targetOwnerId) {
		ReportAction action = new ReportAction();
		action.actionType = actionType;
		action.adminId = adminId;
		action.reason = reason;
		action.reportId = reportId;
		action.targetOwnerId = targetOwnerId;
		return action;
	}

	/**
	 * 가려진 대상을 복구한 기록.
	 *
	 * @param restoredThroughReportId 복구 직전까지 그 대상에 접수된 가장 큰 신고 id
	 */
	public static ReportAction restore(Long adminId, String reason, ReportTargetType targetType, Long targetId,
			Long restoredThroughReportId, Long targetOwnerId) {
		ReportAction action = new ReportAction();
		action.actionType = ReportActionType.TARGET_RESTORED;
		action.adminId = adminId;
		action.reason = reason;
		action.targetType = targetType;
		action.targetId = targetId;
		action.restoredThroughReportId = restoredThroughReportId;
		action.targetOwnerId = targetOwnerId;
		return action;
	}

	public Long getId() {
		return id;
	}

	public ReportActionType getActionType() {
		return actionType;
	}

}
