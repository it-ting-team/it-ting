package com.itting.community.service.image;

import com.google.cloud.storage.Blob;
import com.google.cloud.storage.BlobId;
import com.google.cloud.storage.BlobInfo;
import com.google.cloud.storage.Storage;
import com.google.cloud.storage.StorageException;
import com.google.cloud.storage.StorageOptions;
import com.itting.global.config.ImageProperties;
import com.itting.global.config.ImageResourceConfig;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.Clock;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.stereotype.Component;

/**
 * 사진을 Cloud Storage 버킷({@code itting.images.gcs-bucket})에 둔다. 버킷 이름을 넣었을 때만 쓴다.
 *
 * <p>버킷은 공개하지 않는다. 사진 주소는 디스크에 둘 때와 같은 {@code <publicBaseUrl>/images/<연>/<월>/<UUID>.<확장자>}이고,
 * {@code StoredImageController}가 버킷에서 읽어 준다. 그래서 저장소를 바꿔도 DB의 주소와 프론트엔드는 그대로다.
 *
 * <p>인증은 서버에 붙은 서비스 계정을 쓴다(키 파일 없음). 그 계정에 이 버킷의 파일을 만들고 읽고 지울 권한이 있어야 한다
 * ({@code docs/infra/prod-server.md}).
 */
@Component
@ConditionalOnExpression(ImageProperties.USES_GCS)
public class GcsImageStorage implements ImageStorage {

	/** 이 저장소가 만드는 파일 이름. 이 모양이 아닌 주소는 읽지도 지우지도 않는다. */
	private static final Pattern KEY = Pattern
		.compile("\\d{4}/\\d{2}/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\\.(?:jpg|png|webp)");

	/** 한 번 올린 파일은 바뀌지 않는다. 버킷에 적어 두는 값이고, 응답의 캐시 헤더는 컨트롤러가 붙인다. */
	private static final String CACHE_CONTROL = "public, max-age=31536000, immutable";

	private final Storage storage;

	private final String bucket;

	private final String publicBaseUrl;

	private final Clock clock;

	@Autowired
	public GcsImageStorage(ImageProperties properties, Clock clock) {
		this(StorageOptions.getDefaultInstance().getService(), properties.gcsBucket(), properties.publicBaseUrl(),
				clock);
	}

	GcsImageStorage(Storage storage, String bucket, String publicBaseUrl, Clock clock) {
		this.storage = storage;
		this.bucket = bucket;
		this.publicBaseUrl = publicBaseUrl;
		this.clock = clock;
	}

	@Override
	public String store(byte[] content, ImageFormat format) {
		YearMonth month = YearMonth.now(clock.withZone(ZoneOffset.UTC));
		String key = "%04d/%02d/%s.%s".formatted(month.getYear(), month.getMonthValue(), UUID.randomUUID(),
				format.extension());
		BlobInfo blob = BlobInfo.newBuilder(BlobId.of(bucket, key))
			.setContentType(format.contentType())
			.setCacheControl(CACHE_CONTROL)
			.build();
		try {
			// 같은 이름의 파일이 있으면 덮어쓰지 않고 실패한다.
			storage.create(blob, content, Storage.BlobTargetOption.doesNotExist());
		}
		catch (StorageException e) {
			throw new UncheckedIOException("사진을 저장하지 못했습니다: " + key, new IOException(e));
		}
		return publicBaseUrl + ImageResourceConfig.URL_PATH + key;
	}

	@Override
	public boolean delete(String imageUrl) {
		String prefix = publicBaseUrl + ImageResourceConfig.URL_PATH;
		if (imageUrl == null || !imageUrl.startsWith(prefix)) {
			return false;
		}
		String key = imageUrl.substring(prefix.length());
		if (!KEY.matcher(key).matches()) {
			return false;
		}
		try {
			return storage.delete(BlobId.of(bucket, key));
		}
		catch (StorageException e) {
			throw new UncheckedIOException("사진을 지우지 못했습니다: " + imageUrl, new IOException(e));
		}
	}

	/**
	 * 사진 한 장을 읽는다.
	 *
	 * @param key {@code <연>/<월>/<UUID>.<확장자>}
	 * @return 이 저장소의 파일 이름이 아니거나 파일이 없으면 비어 있다
	 * @throws UncheckedIOException 버킷에서 읽지 못했을 때
	 */
	public Optional<StoredImage> load(String key) {
		if (key == null || !KEY.matcher(key).matches()) {
			return Optional.empty();
		}
		try {
			Blob blob = storage.get(BlobId.of(bucket, key));
			if (blob == null) {
				return Optional.empty();
			}
			return Optional.of(new StoredImage(blob.getContent(), blob.getContentType()));
		}
		catch (StorageException e) {
			throw new UncheckedIOException("사진을 읽지 못했습니다: " + key, new IOException(e));
		}
	}

	/** 버킷에서 읽은 사진. {@code contentType}은 저장할 때 적은 값이다. */
	public record StoredImage(byte[] content, String contentType) {
	}

}
