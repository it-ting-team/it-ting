package com.itting.user.domain;

import com.itting.global.entity.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * 사람이 땅굴에 올린 관통 프로젝트 링크 하나({@code user_project_link}). 보이는 순서는 {@code sort_order}(1부터)다.
 * 저장은 04 내 정보 수정이 목록 전체로 한다(KAN-168).
 */
@Entity
@Table(name = "user_project_link")
public class UserProjectLink extends BaseTimeEntity {

	/** 한 사람이 올릴 수 있는 링크 수. 화면에 보이는 제한이 아니라 서버의 안전 상한이다. */
	public static final int MAX_COUNT = 30;

	public static final int TITLE_MAX = 30;

	public static final int SUMMARY_MAX = 60;

	public static final int URL_MAX = 500;

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "user_id", nullable = false, updatable = false)
	private Long userId;

	@Column(nullable = false, length = TITLE_MAX)
	private String title;

	@Column(length = SUMMARY_MAX)
	private String summary;

	@Column(nullable = false, length = URL_MAX)
	private String url;

	@Column(name = "sort_order", nullable = false)
	private short sortOrder;

	protected UserProjectLink() {
	}

	/**
	 * @param summary 한 줄 소개. 쓰지 않았으면 null
	 * @param sortOrder 보이는 순서. 1부터
	 */
	public static UserProjectLink create(Long userId, String title, String summary, String url, int sortOrder) {
		UserProjectLink link = new UserProjectLink();
		link.userId = userId;
		link.change(title, summary, url, sortOrder);
		return link;
	}

	/** 내용과 순서를 보낸 값으로 바꾼다. 모두 그대로면 {@code updated_at}도 그대로다. */
	public void change(String title, String summary, String url, int sortOrder) {
		this.title = title;
		this.summary = summary;
		this.url = url;
		this.sortOrder = (short) sortOrder;
	}

	public Long getId() {
		return id;
	}

	public Long getUserId() {
		return userId;
	}

	public String getTitle() {
		return title;
	}

	public String getSummary() {
		return summary;
	}

	public String getUrl() {
		return url;
	}

	public int getSortOrder() {
		return sortOrder;
	}

}
