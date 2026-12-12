/**
 * 11 운영 · 관리자 — 실제 서버 호출. 명세 11-admin.md 의 API 전부다 (ENDPOINTS): 기수 · SSAFY 인증 웹후크(KAN-95), 신고 처리(KAN-96), 사용자 조치(KAN-97), 운영자(KAN-112), 공지(KAN-98), 관심사 · 자기소개 질문(KAN-99), 새 학기 · 현황(KAN-100).
 */
import { http, seg } from '../client'
import type { PageDto } from '../common/types'
import type { NoticeDetailDto } from '../settings/types'
import type { IntroQuestionDto } from '../onboarding/types'
import type { ItemsDto } from '../common/types'
import type { ReportTargetType } from '../community/types'
import type { TermDto } from '../explore/types'
import type {
  AdminGenerationDto, AdminInterestDto, AdminReportTargetDetailDto, AdminReportTargetDto, AdminUserDto, InterestCreateRequest, IntroQuestionSaveRequest, MattermostWebhookDto, NoticeSaveRequest, ReportActionRequest,
  OperatorCandidateDto, OperatorDto, OperatorListDto, ReportTargetStatus, SuspensionCreateRequest, WebhookCreateRequest, AdminDashboardDto, TermOpenRequest, WeeklyMetricsDto,
} from './types'

export const ENDPOINTS: readonly string[] = [
  'GET /api/v1/admin/generations',
  'POST /api/v1/admin/generations',
  'PUT /api/v1/admin/generations/{generation}/verification',
  'DELETE /api/v1/admin/generations/{generation}/verification',
  'POST /api/v1/admin/generations/{generation}/webhooks',
  'DELETE /api/v1/admin/generations/{generation}/webhooks/{webhookId}',
  'POST /api/v1/admin/generations/{generation}/webhooks/{webhookId}/test-messages',
  'GET /api/v1/admin/report-targets',
  'GET /api/v1/admin/report-targets/{targetType}/{targetId}',
  'POST /api/v1/admin/report-targets/{targetType}/{targetId}/actions',
  'GET /api/v1/admin/users/{userId}',
  'POST /api/v1/admin/users/{userId}/suspensions',
  'PUT /api/v1/admin/users/{userId}/suspensions/{suspensionId}/lift',
  'POST /api/v1/admin/users/{userId}/profile-image-removals',
  'GET /api/v1/admin/operators',
  'POST /api/v1/admin/operators',
  'POST /api/v1/admin/operators/candidate',
  'DELETE /api/v1/admin/operators/{userId}',
  'POST /api/v1/admin/notices',
  'PUT /api/v1/admin/notices/{noticeId}',
  'DELETE /api/v1/admin/notices/{noticeId}',
  'POST /api/v1/admin/interests',
  'PUT /api/v1/admin/interests/{interestId}',
  'POST /api/v1/admin/intro-questions',
  'PUT /api/v1/admin/intro-questions/{introQuestionId}',
  'POST /api/v1/admin/terms',
  'GET /api/v1/admin/dashboard',
  'GET /api/v1/admin/weekly-metrics',
  'POST /api/v1/admin/weekly-metrics/refresh',
]

export const real = {
  /* ----- 새 학기 · 현황 (명세 11) ----- */
  /** POST /admin/terms — 지금 학기의 다음 학기를 연다. 다음 학기가 아니거나 이미 열렸으면 409 TERM_NOT_NEXT */
  openTerm: (req: TermOpenRequest) => http.post<TermDto>('/admin/terms', req),
  /** GET /admin/dashboard — 가입자 · 방문자 · 처리 안 된 신고 대상 수 · 캠퍼스 · 기수별 가입자 */
  dashboard: (signal?: AbortSignal) => http.get<AdminDashboardDto>('/admin/dashboard', undefined, signal),
  /** GET /admin/weekly-metrics — 집계해 둔 주간 지표. 이번 주부터 weeks 주 */
  weeklyMetrics: (weeks: number, signal?: AbortSignal) => http.get<WeeklyMetricsDto>('/admin/weekly-metrics', { weeks }, signal),
  /** POST /admin/weekly-metrics/refresh — 최근 6주를 지금 다시 센다 */
  refreshWeeklyMetrics: () => http.post<void>('/admin/weekly-metrics/refresh'),

  /* ----- 기수 · SSAFY 인증 웹후크 (명세 11) ----- */
  /** GET /admin/generations — 기수(큰 것부터)와 기수마다의 웹후크(등록한 순서) */
  generations: (signal?: AbortSignal) => http.get<ItemsDto<AdminGenerationDto>>('/admin/generations', undefined, signal),
  /** POST /admin/generations — 새 기수 (꺼진 상태). 409 GENERATION_DUPLICATED */
  createGeneration: (generation: number) => http.post<AdminGenerationDto>('/admin/generations', { generation }),
  /** PUT …/verification — 켜기. 웹후크가 없으면 409 GENERATION_WEBHOOK_REQUIRED */
  enableVerification: (generation: number) => http.put<null>(`/admin/generations/${seg(generation)}/verification`),
  /** DELETE …/verification — 끄기 */
  disableVerification: (generation: number) => http.delete(`/admin/generations/${seg(generation)}/verification`),
  /** POST …/webhooks — 등록. 409 MATTERMOST_WEBHOOK_DUPLICATED */
  addWebhook: (generation: number, req: WebhookCreateRequest) => http.post<MattermostWebhookDto>(`/admin/generations/${seg(generation)}/webhooks`, req),
  /** DELETE …/webhooks/{webhookId} — 켜진 기수의 마지막 웹후크면 409 GENERATION_WEBHOOK_REQUIRED */
  deleteWebhook: (generation: number, webhookId: number) => http.delete(`/admin/generations/${seg(generation)}/webhooks/${seg(webhookId)}`),
  /** POST …/test-messages — 내 Mattermost 로 시험 메시지. 못 보내면 503 VERIFICATION_SEND_FAILED */
  sendTestMessage: (generation: number, webhookId: number) => http.post<null>(`/admin/generations/${seg(generation)}/webhooks/${seg(webhookId)}/test-messages`),

  /* ----- 신고 처리 (명세 11) ----- */
  /** GET /admin/report-targets — 신고를 대상별로. OPEN 은 최근 신고순, CLOSED 는 최근 처리순. ownerId 를 주면 그 사람이 쓴 대상과 그 사람을 신고한 것만 */
  reportTargets: (q: { status: ReportTargetStatus; ownerId?: number; page?: number; size?: number }, signal?: AbortSignal) =>
    http.get<PageDto<AdminReportTargetDto>>('/admin/report-targets', { ...q }, signal),
  /** GET /admin/report-targets/{targetType}/{targetId} — 고치기 전 버전, 신고 하나하나와 신고한 사람, 복구 기록. 404 REPORT_TARGET_NOT_FOUND */
  reportTarget: (targetType: ReportTargetType, targetId: number, signal?: AbortSignal) =>
    http.get<AdminReportTargetDetailDto>(`/admin/report-targets/${seg(targetType)}/${seg(targetId)}`, undefined, signal),
  /** POST …/actions — 복구 · 삭제 · 문제없음. 409 REPORT_ALREADY_HANDLED · REPORT_ACTION_NOT_ALLOWED */
  handleReportTarget: (targetType: ReportTargetType, targetId: number, req: ReportActionRequest) =>
    http.post<null>(`/admin/report-targets/${seg(targetType)}/${seg(targetId)}/actions`, req),

  /* ----- 사용자 조치 (명세 11) ----- */
  /** POST …/profile-image-removals — 프로필 사진을 없애고 사유를 남긴다. 409 PROFILE_IMAGE_NOT_SET */
  removeProfileImage: (userId: number, reason: string) => http.post<AdminUserDto>(`/admin/users/${seg(userId)}/profile-image-removals`, { reason }),
  /** GET /admin/users/{userId} — 사용자 표시, 지금 정지, 정지 이력. 404 USER_NOT_FOUND */
  adminUser: (userId: number, signal?: AbortSignal) => http.get<AdminUserDto>(`/admin/users/${seg(userId)}`, undefined, signal),
  /** POST …/suspensions — 지금부터 7일 정지. 409 USER_ALREADY_SUSPENDED · SUSPENSION_NOT_ALLOWED */
  suspendUser: (userId: number, req: SuspensionCreateRequest) => http.post<AdminUserDto>(`/admin/users/${seg(userId)}/suspensions`, req),
  /** PUT …/suspensions/{suspensionId}/lift — 끝나기 전에 해제. 409 SUSPENSION_NOT_ACTIVE */
  liftSuspension: (userId: number, suspensionId: number, reason: string) =>
    http.put<AdminUserDto>(`/admin/users/${seg(userId)}/suspensions/${seg(suspensionId)}/lift`, { reason }),

  /* ----- 운영자 (명세 11, KAN-112) ----- */
  /** GET /admin/operators — 관리자 역할이 있는 계정 */
  operators: (signal?: AbortSignal) => http.get<OperatorListDto>('/admin/operators', undefined, signal),
  /** POST /admin/operators/candidate — 이메일이 정확히 같은 계정 하나. 이메일이 주소에 남지 않게 본문으로 보낸다. 404 OPERATOR_CANDIDATE_NOT_FOUND */
  operatorCandidate: (email: string) => http.post<OperatorCandidateDto>('/admin/operators/candidate', { email }),
  /** POST /admin/operators — 운영자로 지정. 그 사람이 다시 로그인하면 적용된다. 409 OPERATOR_ALREADY · OPERATOR_NOT_ALLOWED */
  grantOperator: (userId: number) => http.post<OperatorDto>('/admin/operators', { userId }),
  /** DELETE /admin/operators/{userId} — 운영자에서 빼고 그 사람을 로그아웃시킨다. 409 OPERATOR_SELF_REMOVE, 404 OPERATOR_NOT_FOUND */
  revokeOperator: (userId: number) => http.delete(`/admin/operators/${seg(userId)}`),

  /* ----- 공지 (명세 11) ----- */
  /** POST /admin/notices — 올리고 모든 사용자에게 공지 알림 */
  createNotice: (req: NoticeSaveRequest) => http.post<NoticeDetailDto>('/admin/notices', req),
  /** PUT /admin/notices/{noticeId} — 고치기. 알림은 다시 가지 않는다. 404 NOTICE_NOT_FOUND */
  updateNotice: (noticeId: number, req: NoticeSaveRequest) => http.put<NoticeDetailDto>(`/admin/notices/${seg(noticeId)}`, req),
  /** DELETE /admin/notices/{noticeId} — 지우기. 404 NOTICE_NOT_FOUND */
  deleteNotice: (noticeId: number) => http.delete(`/admin/notices/${seg(noticeId)}`),

  /* ----- 관심사 · 자기소개 질문 (명세 11) ----- */
  /** POST /admin/interests — 새 관심사. 그 대분류의 맨 뒤에 붙는다. 409 INTEREST_CODE_DUPLICATED · INTEREST_NAME_DUPLICATED, 404 INTEREST_CATEGORY_NOT_FOUND */
  createInterest: (req: InterestCreateRequest) => http.post<AdminInterestDto>('/admin/interests', req),
  /** PUT /admin/interests/{interestId} — 이름 고치기. 코드는 그대로. 409 INTEREST_NAME_DUPLICATED, 404 INTEREST_NOT_FOUND */
  renameInterest: (interestId: number, name: string) => http.put<AdminInterestDto>(`/admin/interests/${seg(interestId)}`, { name }),
  /** POST /admin/intro-questions — 질문 더하기. 404 INTEREST_CATEGORY_NOT_FOUND */
  createIntroQuestion: (req: IntroQuestionSaveRequest) => http.post<IntroQuestionDto>('/admin/intro-questions', req),
  /** PUT /admin/intro-questions/{introQuestionId} — 질문 고치기. 404 INTRO_QUESTION_NOT_FOUND */
  updateIntroQuestion: (introQuestionId: number, req: IntroQuestionSaveRequest) => http.put<IntroQuestionDto>(`/admin/intro-questions/${seg(introQuestionId)}`, req),
}
export type AdminApi = typeof real
