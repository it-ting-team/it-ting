/** 11 운영 · 관리자 — 에러 code → 화면 문구 (기수 · SSAFY 인증 웹후크, 신고 처리, 사용자 조치) */
import type { ErrorTable } from '../common/errors'

export const ADMIN_ERRORS: ErrorTable = {
  FORBIDDEN: '관리자만 할 수 있어요. 관리자 역할을 방금 받았다면 다시 로그인해 주세요.',
  GENERATION_NOT_FOUND: '없는 기수예요. 화면을 새로 고쳐 주세요.',
  GENERATION_DUPLICATED: '이미 있는 기수예요.',
  GENERATION_WEBHOOK_REQUIRED: '켜진 기수에는 웹후크가 하나 이상 있어야 해요.',
  MATTERMOST_WEBHOOK_NOT_FOUND: '없는 웹후크예요. 화면을 새로 고쳐 주세요.',
  MATTERMOST_WEBHOOK_DUPLICATED: '이 기수에 이미 등록한 웹후크예요.',
  REPORT_TARGET_NOT_FOUND: '신고받은 적이 없는 대상이에요. 화면을 새로 고쳐 주세요.',
  REPORT_ALREADY_HANDLED: '다른 관리자가 이미 처리했어요.',
  REPORT_ACTION_NOT_ALLOWED: '대상의 상태가 바뀌어 이 처리를 할 수 없어요. 화면을 새로 고쳐 주세요.',
  USER_NOT_FOUND: '없거나 탈퇴한 사용자예요.',
  USER_ALREADY_SUSPENDED: '이미 정지 중인 사용자예요. 화면을 새로 고쳐 주세요.',
  SUSPENSION_NOT_ALLOWED: '나와 다른 관리자는 정지할 수 없어요.',
  SUSPENSION_NOT_FOUND: '없는 정지 기록이에요. 화면을 새로 고쳐 주세요.',
  SUSPENSION_NOT_ACTIVE: '이미 끝났거나 해제한 정지예요.',
  INTEREST_NOT_FOUND: '없거나 지운 관심사예요. 화면을 새로 고쳐 주세요.',
  INTEREST_CATEGORY_NOT_FOUND: '없는 대분류예요. 화면을 새로 고쳐 주세요.',
  INTEREST_NAME_DUPLICATED: '이미 있는 관심사 이름이에요.',
  INTEREST_CODE_DUPLICATED: '이미 관심사에 붙은 가구예요. 화면을 새로 고쳐 주세요.',
  INTRO_QUESTION_NOT_FOUND: '없는 질문이에요. 화면을 새로 고쳐 주세요.',
  TERM_NOT_NEXT: '이미 열린 학기예요. 다른 관리자가 먼저 열었을 수 있어요. 화면을 새로 고쳐 주세요.',
  NOTICE_NOT_FOUND: '없거나 이미 지운 공지예요. 화면을 새로 고쳐 주세요.',
  VERIFICATION_SEND_FAILED: '보내지 못했어요. 웹후크가 지워졌거나, 내가 가입한 기수의 웹후크가 아닐 수 있어요.',
}
