package com.itting.community;

import static org.assertj.core.api.Assertions.assertThat;

import com.itting.community.controller.StoredImageController;
import com.itting.community.service.image.GcsImageStorage;
import com.itting.community.service.image.ImageStorage;
import com.itting.community.service.image.LocalDiskImageStorage;
import com.itting.global.config.ImageProperties;
import java.nio.file.Path;
import java.time.Clock;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

/**
 * 설정에 따라 사진 저장소가 하나만 켜지는지 본다. 버킷 이름({@code itting.images.gcs-bucket})이 있으면 버킷, 없으면 디스크다.
 * 버킷에 요청을 보내지는 않는다(그것은 {@link GcsImageStorageTests}가 본다).
 */
class ImageStorageSelectionTests {

	@TempDir
	Path dir;

	final ApplicationContextRunner runner = new ApplicationContextRunner().withUserConfiguration(Config.class)
		.withBean(Clock.class, Clock::systemUTC)
		.withPropertyValues("itting.images.public-base-url=https://itting.example");

	@Test
	void 버킷_이름이_없으면_디스크에_둔다() {
		runner.withPropertyValues("itting.images.storage-dir=" + dir, "itting.images.gcs-bucket=").run(context -> {
			assertThat(context).hasNotFailed();
			assertThat(context.getBean(ImageStorage.class)).isInstanceOf(LocalDiskImageStorage.class);
			assertThat(context).doesNotHaveBean(StoredImageController.class);
		});
	}

	@Test
	void 버킷_이름이_있으면_버킷에_두고_사진_주소를_컨트롤러가_준다() {
		runner.withPropertyValues("itting.images.gcs-bucket=itting-test-images").run(context -> {
			assertThat(context).hasNotFailed();
			assertThat(context.getBean(ImageStorage.class)).isInstanceOf(GcsImageStorage.class);
			assertThat(context).hasSingleBean(StoredImageController.class);
			assertThat(context.getBean(ImageProperties.class).usesGcs()).isTrue();
		});
	}

	@Test
	void 버킷도_폴더도_없으면_서버가_뜨지_않는다() {
		runner.run(context -> assertThat(context).hasFailed());
	}

	@Configuration
	@EnableConfigurationProperties(ImageProperties.class)
	@Import({ LocalDiskImageStorage.class, GcsImageStorage.class, StoredImageController.class })
	static class Config {
	}

}
