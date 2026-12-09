package com.itting.user.dto;

import java.util.Optional;

import tools.jackson.core.JsonParser;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.ValueDeserializer;

/**
 * "키를 보내지 않으면 그대로 두고, null을 보내면 비우는" 숫자를 읽는다. 키가 빠지면 null, 값이 null이면 빈 {@link Optional}이다.
 * 기본 {@code Optional} 읽기는 둘 다 빈 값으로 읽어 둘을 가를 수 없다. {@link KeyRequiredStringDeserializer}와 같은 방식이고,
 * 받는 쪽이 빠진 키를 막지 않는 것만 다르다.
 */
class KeyOptionalLongDeserializer extends ValueDeserializer<Optional<Long>> {

	@Override
	public Optional<Long> deserialize(JsonParser parser, DeserializationContext context) {
		return Optional.ofNullable(context.readValue(parser, Long.class));
	}

	@Override
	public Optional<Long> getNullValue(DeserializationContext context) {
		return Optional.empty();
	}

	@Override
	public Object getAbsentValue(DeserializationContext context) {
		return null;
	}

}
