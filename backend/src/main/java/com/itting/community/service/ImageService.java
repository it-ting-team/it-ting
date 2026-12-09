package com.itting.community.service;

import java.io.IOException;
import java.io.UncheckedIOException;

import com.itting.community.domain.ImageRules;
import com.itting.community.domain.UploadedImage;
import com.itting.community.dto.ImageUploadResponse;
import com.itting.community.repository.UploadedImageRepository;
import com.itting.community.service.image.ImageFormat;
import com.itting.community.service.image.ImageMetadataStripper;
import com.itting.community.service.image.ImageStorage;
import com.itting.global.error.BusinessException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

/**
 * 사진 올리기({@code POST /api/v1/images}). 검사하고, 메타데이터를 걷어내고, 저장소에 둔 뒤 {@code uploaded_image}에 한 줄을
 * 만든다. 올리기만 한 사진은 어디에도 붙지 않는다. 글이나 메시지가 {@code imageIds}로 붙인다.
 *
 * <p>파일을 쓰는 동안 DB 연결을 잡지 않도록 트랜잭션은 줄을 만들 때만 쓴다.
 */
@Service
public class ImageService {

	private static final Logger log = LoggerFactory.getLogger(ImageService.class);

	private final ImageStorage imageStorage;

	private final UploadedImageRepository uploadedImageRepository;

	private final ImageUsageService imageUsageService;

	public ImageService(ImageStorage imageStorage, UploadedImageRepository uploadedImageRepository,
			ImageUsageService imageUsageService) {
		this.imageStorage = imageStorage;
		this.uploadedImageRepository = uploadedImageRepository;
		this.imageUsageService = imageUsageService;
	}

	/**
	 * @throws BusinessException 파일이 없거나 비어 있음, JPEG · PNG · WebP가 아님(내용으로 본다), 5MB를 넘음이면
	 *         {@code INVALID_INPUT}과 {@code file}
	 */
	public ImageUploadResponse upload(Long userId, MultipartFile file) {
		if (file == null || file.isEmpty()) {
			throw BusinessException.invalidInput("file", ImageRules.MISSING_MESSAGE);
		}
		if (file.getSize() > ImageRules.MAX_BYTES) {
			throw BusinessException.invalidInput("file", ImageRules.SIZE_MESSAGE);
		}
		byte[] bytes = read(file);
		ImageFormat format = ImageFormat.detect(bytes)
				.orElseThrow(() -> BusinessException.invalidInput("file", ImageRules.FORMAT_MESSAGE));
		byte[] cleaned;
		try {
			cleaned = ImageMetadataStripper.strip(bytes, format);
		}
		catch (IllegalArgumentException e) {
			throw BusinessException.invalidInput("file", ImageRules.FORMAT_MESSAGE);
		}
		String url = imageStorage.store(cleaned, format);
		UploadedImage image = uploadedImageRepository.save(UploadedImage.create(userId, url));
		return new ImageUploadResponse(image.getId(), image.getImageUrl());
	}

	/**
	 * 어디에도 붙지 않게 된 사진을 바로 지운다(프로필 사진을 바꾸거나 없앨 때, 탈퇴할 때). 줄은 부른 쪽의 트랜잭션에서 지우고,
	 * 파일은 커밋한 뒤에 지운다. 못 지운 파일은 남기고 넘어간다(주소를 가리키는 줄이 없어 사용자에게는 보이지 않는다).
	 * 없는 사진이면 아무것도 하지 않는다.
	 *
	 * <p>부르기 전에 이 사진을 가리키는 줄(프로필의 {@code profile_image_id})을 먼저 비우고 DB에 써야 한다.
	 */
	@Transactional(propagation = Propagation.MANDATORY)
	public void discard(Long imageId) {
		uploadedImageRepository.findById(imageId).ifPresent(image -> {
			// 같은 사진을 글이나 채팅 메시지에도 동시에 붙인 요청이 통과했으면 줄을 지울 수 없다(외래 키). 줄과 파일을 남긴다.
			if (imageUsageService.attachedNow(imageId)) {
				log.info("다른 곳에도 붙은 사진이라 지우지 않습니다(사진 id {}).", imageId);
				return;
			}
			String imageUrl = image.getImageUrl();
			uploadedImageRepository.delete(image);
			uploadedImageRepository.flush();
			TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
				@Override
				public void afterCommit() {
					try {
						imageStorage.delete(imageUrl);
					}
					catch (RuntimeException e) {
						log.warn("사진 파일을 지우지 못했습니다(사진 id {}): {}", imageId, e.getMessage());
					}
				}
			});
		});
	}

	private static byte[] read(MultipartFile file) {
		try {
			return file.getBytes();
		}
		catch (IOException e) {
			throw new UncheckedIOException("올린 파일을 읽지 못했습니다.", e);
		}
	}

}
