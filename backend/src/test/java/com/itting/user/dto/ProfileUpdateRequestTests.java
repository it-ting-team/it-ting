package com.itting.user.dto;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;

import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;
import org.springframework.validation.BeanPropertyBindingResult;
import org.springframework.validation.Errors;
import org.springframework.validation.FieldError;
import org.springframework.validation.beanvalidation.SpringValidatorAdapter;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/** 내 정보 저장 본문의 {@code projects}를 읽고 검사하는 방식. 저장까지는 {@code MyProfileApiTests}가 본다. */
class ProfileUpdateRequestTests {

	private final JsonMapper mapper = JsonMapper.builder().build();

	@Test
	void projects는_키가_빠지면_null이고_빈_목록은_빈_목록이다() {
		assertThat(read("{}").projects()).isNull();
		assertThat(read("{ \"projects\": [] }").projects()).isEmpty();
	}

	@Test
	void projects가_null이면_그_경로와_함께_읽기에_실패한다() {
		assertThatThrownBy(() -> read("{ \"projects\": null }"))
				.isInstanceOfSatisfying(JacksonException.class, e -> assertThat(e.getPath())
						.extracting(JacksonException.Reference::getPropertyName).containsExactly("projects"));
	}

	@Test
	void 앞뒤_공백을_지우고_빈_소개는_null로_읽는다() {
		ProfileUpdateRequest.Project project = read("""
				{ "projects": [{ "title": " 제목 ", "summary": "  ", "url": " https://example.com " }] }
				""").projects().getFirst();

		assertThat(project).isEqualTo(new ProfileUpdateRequest.Project(null, "제목", null, "https://example.com"));
	}

	@Test
	void 어긋난_칸의_이름은_목록의_자리와_함께_온다() {
		assertThat(projectErrors("""
				[
				  { "title": "제목", "url": "https://example.com" },
				  { "title": "", "summary": "%s", "url": "ftp://example.com" },
				  {},
				  null
				]
				""".formatted("가".repeat(61))))
				.containsExactlyInAnyOrder("projects[1].title", "projects[1].summary", "projects[1].url",
						"projects[2].title", "projects[2].url", "projects[3]");
	}

	private List<String> projectErrors(String projects) {
		ProfileUpdateRequest request = read("{ \"projects\": " + projects + " }");
		Errors errors = new BeanPropertyBindingResult(request, "request");
		try (var factory = Validation.buildDefaultValidatorFactory()) {
			new SpringValidatorAdapter(factory.getValidator()).validate(request, errors);
		}
		return errors.getFieldErrors().stream().map(FieldError::getField).filter(field -> field.startsWith("projects"))
				.toList();
	}

	private ProfileUpdateRequest read(String json) {
		return mapper.readValue(json, ProfileUpdateRequest.class);
	}

}
