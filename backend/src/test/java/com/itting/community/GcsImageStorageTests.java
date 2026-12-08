package com.itting.community;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.google.cloud.NoCredentials;
import com.google.cloud.storage.BlobId;
import com.google.cloud.storage.BucketInfo;
import com.google.cloud.storage.Storage;
import com.google.cloud.storage.StorageOptions;
import com.itting.community.controller.StoredImageController;
import com.itting.community.service.image.GcsImageStorage;
import com.itting.community.service.image.GcsImageStorages;
import com.itting.community.service.image.ImageFormat;
import com.itting.global.error.GlobalExceptionHandler;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

/**
 * 버킷에 사진을 두는 저장소({@link GcsImageStorage})와 그 사진을 주는 주소({@link StoredImageController}).
 * 실제 버킷 대신 가짜 GCS 서버를 띄워, Cloud Storage 클라이언트가 보내는 요청을 그대로 받게 한다.
 * DB와 세션을 쓰지 않아 Spring을 띄우지 않는다.
 */
@Testcontainers
class GcsImageStorageTests {

	static final String BUCKET = "itting-test-images";

	static final String BASE_URL = "https://itting.example";

	static final byte[] WEBP = { 'R', 'I', 'F', 'F', 0, 0, 0, 0, 'W', 'E', 'B', 'P', 1, 2, 3 };

	@Container
	static final GenericContainer<?> GCS = new GenericContainer<>(DockerImageName.parse("fsouza/fake-gcs-server:1.56.1"))
		.withExposedPorts(4443)
		.withCommand("-scheme", "http", "-backend", "memory");

	static Storage client;

	static GcsImageStorage storage;

	static MockMvc mockMvc;

	@BeforeAll
	static void setUp() {
		client = StorageOptions.newBuilder()
			.setHost("http://" + GCS.getHost() + ":" + GCS.getMappedPort(4443))
			.setProjectId("itting-test")
			.setCredentials(NoCredentials.getInstance())
			.build()
			.getService();
		client.create(BucketInfo.of(BUCKET));
		Clock clock = Clock.fixed(Instant.parse("2026-12-08T10:00:00Z"), ZoneOffset.UTC);
		storage = GcsImageStorages.create(client, BUCKET, BASE_URL, clock);
		mockMvc = MockMvcBuilders.standaloneSetup(new StoredImageController(storage))
			.setControllerAdvice(new GlobalExceptionHandler())
			.build();
	}

	@Test
	void 저장하면_디스크와_같은_모양의_주소를_주고_버킷에_파일이_생긴다() {
		String url = storage.store(WEBP, ImageFormat.WEBP);

		assertThat(url).matches("https://itting[.]example/images/2026/12/[0-9a-f-]{36}[.]webp");
		var blob = client.get(BlobId.of(BUCKET, keyOf(url)));
		assertThat(blob).isNotNull();
		assertThat(blob.getContent()).isEqualTo(WEBP);
		assertThat(blob.getContentType()).isEqualTo("image/webp");
		// 저장할 때마다 이름이 다르다
		assertThat(storage.store(WEBP, ImageFormat.WEBP)).isNotEqualTo(url);
	}

	@Test
	void 지우면_버킷에서_사라지고_이미_없으면_false다() {
		String url = storage.store(WEBP, ImageFormat.PNG);

		assertThat(storage.delete(url)).isTrue();
		assertThat(client.get(BlobId.of(BUCKET, keyOf(url)))).isNull();
		assertThat(storage.delete(url)).isFalse();
	}

	@Test
	void 이_저장소의_주소가_아니면_지우지_않는다() {
		String url = storage.store(WEBP, ImageFormat.JPEG);
		String key = keyOf(url);

		assertThat(storage.delete(null)).isFalse();
		assertThat(storage.delete("https://other.example/images/" + key)).isFalse();
		assertThat(storage.delete(BASE_URL + "/images/../" + key)).isFalse();
		assertThat(storage.delete(BASE_URL + "/images/2026/12/")).isFalse();
		assertThat(storage.delete(BASE_URL + "/images/2026/12/not-a-uuid.jpg")).isFalse();
		assertThat(client.get(BlobId.of(BUCKET, key))).isNotNull();
	}

	@Test
	void 사진_주소로_받으면_사진과_형식과_오래_캐시하라는_헤더가_온다() throws Exception {
		String url = storage.store(WEBP, ImageFormat.WEBP);

		mockMvc.perform(get(url.substring(BASE_URL.length())))
			.andExpect(status().isOk())
			.andExpect(content().contentType("image/webp"))
			.andExpect(content().bytes(WEBP))
			.andExpect(header().string("Cache-Control", "max-age=31536000, public, immutable"));
	}

	@Test
	void 없는_사진과_모양이_틀린_주소는_404_NOT_FOUND다() throws Exception {
		mockMvc.perform(get("/images/2026/12/00000000-0000-0000-0000-000000000000.webp"))
			.andExpect(status().isNotFound())
			.andExpect(jsonPath("$.error.code").value("NOT_FOUND"));
		mockMvc.perform(get("/images/2026/12/passwd.txt"))
			.andExpect(status().isNotFound())
			.andExpect(jsonPath("$.error.code").value("NOT_FOUND"));
	}

	private static String keyOf(String url) {
		return url.substring((BASE_URL + "/images/").length());
	}

}
