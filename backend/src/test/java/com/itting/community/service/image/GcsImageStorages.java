package com.itting.community.service.image;

import com.google.cloud.storage.Storage;
import java.time.Clock;

/**
 * 테스트에서 {@link GcsImageStorage}를 가짜 GCS 서버에 붙여 만든다(그 생성자는 패키지 안에서만 보인다).
 */
public final class GcsImageStorages {

	private GcsImageStorages() {
	}

	public static GcsImageStorage create(Storage storage, String bucket, String publicBaseUrl, Clock clock) {
		return new GcsImageStorage(storage, bucket, publicBaseUrl, clock);
	}

}
