package com.itting.global.config;

import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * 올린 사진을 두는 곳과 사진 주소({@code docs/api/08-community.md}의 사진 올리기).
 *
 * @param storageDir {@code itting.images.storage-dir}. 사진 파일을 두는 서버의 폴더. 예: {@code ./.local-images}.
 *        버킷을 쓰지 않을 때 꼭 있어야 하고, 없으면 서버가 뜨지 않는다
 * @param publicBaseUrl {@code itting.images.public-base-url}. 사진 주소의 앞부분. 끝에 {@code /}를 붙이지 않는다.
 *        사진은 {@code <publicBaseUrl>/images/2026/11/<UUID>.webp}로 받는다. 예: {@code http://localhost:8080}.
 *        없으면 서버가 뜨지 않는다
 * @param gcsBucket {@code itting.images.gcs-bucket}. 사진을 둘 Cloud Storage 버킷 이름({@code gs://} 없이).
 *        있으면 버킷에, 비어 있으면 {@code storageDir}에 둔다
 */
@Validated
@ConfigurationProperties("itting.images")
public record ImageProperties(String storageDir, @NotBlank String publicBaseUrl, String gcsBucket) {

	/** 버킷 이름이 있을 때 참인 조건식. {@code @ConditionalOnExpression}에 쓴다. */
	public static final String USES_GCS = "!'${itting.images.gcs-bucket:}'.isBlank()";

	/** 버킷 이름이 없을 때 참인 조건식. */
	public static final String USES_LOCAL_DISK = "'${itting.images.gcs-bucket:}'.isBlank()";

	public boolean usesGcs() {
		return gcsBucket != null && !gcsBucket.isBlank();
	}

}
