/** 11 운영 · 관리자 — 에러 code → 화면 문구 (기수 · SSAFY 인증 웹후크) */
import type { ErrorTable } from '../common/errors'

export const ADMIN_ERRORS: ErrorTable = {
  FORBIDDEN: '관리자만 할 수 있어요. 관리자 역할을 방금 받았다면 다시 로그인해 주세요.',
  GENERATION_NOT_FOUND: '없는 기수예요. 화면을 새로 고쳐 주세요.',
  GENERATION_DUPLICATED: '이미 있는 기수예요.',
  GENERATION_WEBHOOK_REQUIRED: '켜진 기수에는 웹후크가 하나 이상 있어야 해요.',
  MATTERMOST_WEBHOOK_NOT_FOUND: '없는 웹후크예요. 화면을 새로 고쳐 주세요.',
  MATTERMOST_WEBHOOK_DUPLICATED: '이 기수에 이미 등록한 웹후크예요.',
  VERIFICATION_SEND_FAILED: '보내지 못했어요. 웹후크가 지워졌거나, 내가 가입한 기수의 웹후크가 아닐 수 있어요.',
}
