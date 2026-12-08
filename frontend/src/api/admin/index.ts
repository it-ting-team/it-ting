/**
 * 11 운영 · 관리자 영역 입구. 기수 · SSAFY 인증 웹후크와 신고 처리를 명세대로 만들었다 (queries · errors).
 * 나머지는 명세 보류 → 옛 초안 그대로 (지금은 아무도 고치지 않음)
 */
export * from './types'
export { ENDPOINTS, type AdminApi } from './real'
export { adminApi } from './api'
export * from './errors'
export * from './queries'
