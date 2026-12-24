package com.itting.user.dto;

import java.util.List;

import tools.jackson.core.JsonParser;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.ValueDeserializer;

/**
 * "키를 보내지 않으면 그대로 두는" 프로젝트 링크 목록을 읽는다. 키가 빠지면 null이다. 모두 지우는 것은 빈 목록이므로
 * {@code "projects": null}은 받지 않는다({@code 400 INVALID_INPUT}). 기본 읽기는 둘 다 null로 읽어 둘을 가를 수 없다.
 */
class KeyOptionalProjectsDeserializer extends ValueDeserializer<List<ProfileUpdateRequest.Project>> {

	@Override
	public List<ProfileUpdateRequest.Project> deserialize(JsonParser parser, DeserializationContext context) {
		return context.readValue(parser, context.getTypeFactory()
				.constructCollectionType(List.class, ProfileUpdateRequest.Project.class));
	}

	@Override
	public Object getNullValue(DeserializationContext context) {
		return context.reportInputMismatch(this, "projects는 null일 수 없습니다.");
	}

	@Override
	public Object getAbsentValue(DeserializationContext context) {
		return null;
	}

}
