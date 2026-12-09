package com.itting.user.domain;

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
 * 관리자 역할을 주고 뺀 기록({@code admin_role_history}). 누가 누구를 언제 운영자로 지정했거나 뺐는지 남기고 지우지 않는다.
 * 관리자 화면에서 한 것만 남는다. DB에서 {@code user.role}을 직접 바꾼 것은 남지 않는다.
 */
@Entity
@Table(name = "admin_role_history")
public class AdminRoleHistory extends BaseCreatedTimeEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	/** 역할이 바뀐 계정. */
	@Column(name = "user_id", nullable = false)
	private Long userId;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false)
	private AdminRoleAction action;

	/** 바꾼 운영자. */
	@Column(name = "actor_id", nullable = false)
	private Long actorId;

	protected AdminRoleHistory() {
	}

	public static AdminRoleHistory of(Long userId, AdminRoleAction action, Long actorId) {
		AdminRoleHistory history = new AdminRoleHistory();
		history.userId = userId;
		history.action = action;
		history.actorId = actorId;
		return history;
	}

	public Long getId() {
		return id;
	}

	public Long getUserId() {
		return userId;
	}

	public AdminRoleAction getAction() {
		return action;
	}

	public Long getActorId() {
		return actorId;
	}

}
