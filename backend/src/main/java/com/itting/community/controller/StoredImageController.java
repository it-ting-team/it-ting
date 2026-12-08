package com.itting.community.controller;

import com.itting.community.service.image.GcsImageStorage;
import com.itting.community.service.image.GcsImageStorage.StoredImage;
import com.itting.global.config.ImageProperties;
import com.itting.global.error.BusinessException;
import com.itting.global.error.CommonErrorCode;
import io.swagger.v3.oas.annotations.Hidden;
import java.time.Duration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/**
 * 버킷에 둔 사진을 {@code GET /images/<연>/<월>/<파일>}로 준다. 디스크에 둘 때의 {@code ImageResourceConfig}와 같은 주소,
 * 같은 캐시 규칙이다. 로그인 없이 받을 수 있고, 파일 이름이 UUID라 주소를 모르면 찾을 수 없다(KAN-53 C).
 *
 * <p>API가 아니라 파일을 주는 주소라 응답 틀을 쓰지 않고 Swagger에도 넣지 않는다. 없는 파일은 다른 없는 주소처럼
 * {@code 404 NOT_FOUND}다.
 */
@Hidden
@RestController
@ConditionalOnExpression(ImageProperties.USES_GCS)
public class StoredImageController {

	private static final CacheControl CACHE = CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable();

	private final GcsImageStorage storage;

	public StoredImageController(GcsImageStorage storage) {
		this.storage = storage;
	}

	@GetMapping("/images/{year}/{month}/{file}")
	public ResponseEntity<byte[]> getImage(@PathVariable String year, @PathVariable String month,
			@PathVariable String file) {
		StoredImage image = storage.load(year + "/" + month + "/" + file)
			.orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
		return ResponseEntity.ok()
			.cacheControl(CACHE)
			// 버킷에 직접 올린 파일처럼 형식이 적혀 있지 않으면 브라우저가 내려받게 둔다.
			.contentType(image.contentType() == null ? MediaType.APPLICATION_OCTET_STREAM
					: MediaType.parseMediaType(image.contentType()))
			.body(image.content());
	}

}
