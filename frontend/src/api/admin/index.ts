/**
 * 11 운영 · 관리자 영역 입구. 기수 · SSAFY 인증 웹후크, 신고 처리, 사용자 조치를 명세대로 만들었다 (queries · errors).
 * 나머지는 아직 서버 API 가 없어 옛 초안 그대로다
 */
export * from './types'
export { ENDPOINTS, type AdminApi } from './real'
export { adminApi } from './api'
export * from './errors'
export * from './queries'
