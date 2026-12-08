package com.itting.community.service.image;

/**
 * 사진 파일을 두는 저장소. 서버 디스크({@link LocalDiskImageStorage})와 Cloud Storage 버킷({@link GcsImageStorage})이 있고,
 * 버킷 이름({@code itting.images.gcs-bucket})이 있으면 버킷을 쓴다. 어느 쪽이든 사진 주소, API, DB({@code uploaded_image.image_url})는
 * 같다(KAN-53 B, KAN-101).
 */
public interface ImageStorage {

	/**
	 * 사진을 새 이름으로 저장한다. 같은 이름의 파일을 덮어쓰지 않는다.
	 *
	 * @return 프론트엔드가 그대로 쓰는 사진의 주소
	 */
	String store(byte[] content, ImageFormat format);

	/**
	 * {@link #store}가 준 주소의 파일을 지운다. 이 저장소의 주소가 아니거나 파일이 이미 없으면 아무것도 하지 않는다
	 * (KAN-66).
	 *
	 * @return 파일을 지웠으면 true
	 * @throws java.io.UncheckedIOException 파일이 있는데 지우지 못했을 때
	 */
	boolean delete(String imageUrl);

}
