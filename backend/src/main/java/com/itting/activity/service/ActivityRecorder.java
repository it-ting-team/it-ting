package com.itting.activity.service;

import org.springframework.transaction.support.TransactionSynchronizationManager;
import java.time.Clock;

import com.itting.activity.domain.ActivityEventName;
import com.itting.activity.repository.ActivityEventRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * 서버가 결과를 아는 일을 행동 기록으로 남긴다(로그인, 가입 인증 단계, 메일 발송).
 *
 * <ul>
 * <li>기록에 실패해도 원래 요청은 그대로 처리한다. 예외를 삼키고 로그만 남긴다.</li>
 * <li>트랜잭션 밖에서 부르면(로그인, 가입 인증) 바로 저장한다. 부른 쪽이 그 뒤에 예외를 던져도(예: 로그인 실패) 기록은 남는다.
 * 저장에 실패하면 예외를 삼키고 로그만 남긴다.</li>
 * <li>트랜잭션 안에서 부르면(방명록, 좋아요, 단골) 그 트랜잭션과 함께 저장되고 함께 되돌려진다. 이때는 저장에 실패하면 예외를
 * 그대로 던진다. DB가 교착으로 트랜잭션을 통째로 되돌린 것을 삼키면, 그 뒤의 쓰기만 따로 저장돼 데이터가 어긋난다.</li>
 * <li>이메일, Mattermost 아이디 같은 값은 받지 않는다. target에는 정해진 낱말(방법, 종류, 기수)만 넣는다.</li>
 * </ul>
 */
@Component
public class ActivityRecorder {

	private static final Logger log = LoggerFactory.getLogger(ActivityRecorder.class);

	private final ActivityEventRepository repository;

	private final Clock clock;

	public ActivityRecorder(ActivityEventRepository repository, Clock clock) {
		this.repository = repository;
		this.clock = clock;
	}

	public void record(ActivityEventName name) {
		record(name, null, null);
	}

	public void record(ActivityEventName name, String target) {
		record(name, null, target);
	}

	/**
	 * @param userId 계정을 아는 일이면 그 계정. 로그인 전의 일이면 null
	 * @param target 정해진 낱말. 없으면 null
	 */
	public void record(ActivityEventName name, Long userId, String target) {
		record(name, userId, target, null);
	}

	/**
	 * @param subjectId 무엇에 대한 일인지(글 id, 받은 사람의 계정 id). 종류마다 뜻이 다르다. 없으면 null
	 */
	public void record(ActivityEventName name, Long userId, String target, Long subjectId) {
		save(name, userId, target, subjectId, VisitId.current());
	}

	/**
	 * 방문 식별자를 직접 준다. 요청에 헤더가 없는 곳(Google에서 돌아오는 콜백)에서 쓴다.
	 *
	 * @param visitId 방문 식별자. 없으면 null
	 */
	public void recordForVisit(ActivityEventName name, Long userId, String target, String visitId) {
		save(name, userId, target, null, visitId);
	}

	private void save(ActivityEventName name, Long userId, String target, Long subjectId, String visitId) {
		try {
			repository.save(name, ActivityEventRepository.SERVER, userId, visitId, target, subjectId, clock.instant());
		}
		catch (RuntimeException e) {
			if (TransactionSynchronizationManager.isActualTransactionActive()) {
				throw e;
			}
			log.warn("행동 기록을 남기지 못했습니다. name={}, 원인={}", name, e.getClass().getSimpleName());
		}
	}

}
