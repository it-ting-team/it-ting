package com.itting.generation.domain;

import com.itting.global.entity.BaseCreatedTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * 한 기수의 Mattermost Incoming Webhook({@code mattermost_webhook}). SSAFY 인증 코드를 DM으로 보내는 데 쓴다.
 * 주소는 비밀값이라 응답과 로그에 그대로 내보내지 않는다. 한 번 쓰면 바꾸지 않고, 지우면 줄을 지운다.
 */
@Entity
@Table(name = "mattermost_webhook")
public class MattermostWebhook extends BaseCreatedTimeEntity {

	/** 응답에 보여 주는 주소 끝의 글자 수. */
	private static final int TAIL_LENGTH = 4;

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "generation_id", nullable = false)
	private Long generationId;

	@Column(nullable = false, length = 500)
	private String url;

	/** 누구 계정에서 만든 웹후크인지 알아보는 메모. */
	@Column(nullable = false, length = 20)
	private String memo;

	protected MattermostWebhook() {
	}

	public static MattermostWebhook create(Long generationId, String url, String memo) {
		MattermostWebhook webhook = new MattermostWebhook();
		webhook.generationId = generationId;
		webhook.url = url;
		webhook.memo = memo;
		return webhook;
	}

	/** 주소의 끝 4글자. 관리자가 어느 웹후크인지 알아보는 데 쓴다. */
	public String urlTail() {
		return url.substring(Math.max(0, url.length() - TAIL_LENGTH));
	}

	public Long getId() {
		return id;
	}

	public Long getGenerationId() {
		return generationId;
	}

	public String getUrl() {
		return url;
	}

	public String getMemo() {
		return memo;
	}

}
