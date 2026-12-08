/**
 * 11 운영 · 관리자 — 기수 · SSAFY 인증 웹후크(KAN-95), 신고 처리(KAN-96), 사용자 조치(KAN-97), 공지(KAN-98)를 명세 11-admin.md 대로 만들었다 (ENDPOINTS).
 * 나머지(자기소개 질문 …)는 아직 서버 API 가 없어 옛 초안 그대로 두고, 관리자 화면은 그 부분에서 data/admin.ts 를 바로 쓴다.
 */
import { http, seg } from '../client'
import type { PageDto } from '../common/types'
import type { NoticeDetailDto } from '../settings/types'
import type { ItemsDto } from '../common/types'
import type { ReportTargetType } from '../community/types'
import type {
  AdminGenerationDto, AdminReportTargetDetailDto, AdminReportTargetDto, AdminUserDto, MattermostWebhookDto, NoticeSaveRequest, ReportActionRequest,
  ReportTargetStatus, SuspensionCreateRequest, WebhookCreateRequest, WithdrawReasonStatDto,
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
  'POST /api/v1/admin/notices',
  'PUT /api/v1/admin/notices/{noticeId}',
  'DELETE /api/v1/admin/notices/{noticeId}',
]

export const real = {
  withdrawStats: (signal?: AbortSignal) => http.get<WithdrawReasonStatDto[]>('/admin/withdraw-reasons', undefined, signal),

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
  /** GET /admin/report-targets/{targetType}/{targetId} — 고치기 전 버전, 신고 하나하나, 복구 기록. 404 REPORT_TARGET_NOT_FOUND */
  reportTarget: (targetType: ReportTargetType, targetId: number, signal?: AbortSignal) =>
    http.get<AdminReportTargetDetailDto>(`/admin/report-targets/${seg(targetType)}/${seg(targetId)}`, undefined, signal),
  /** POST …/actions — 복구 · 삭제 · 문제없음. 409 REPORT_ALREADY_HANDLED · REPORT_ACTION_NOT_ALLOWED */
  handleReportTarget: (targetType: ReportTargetType, targetId: number, req: ReportActionRequest) =>
    http.post<null>(`/admin/report-targets/${seg(targetType)}/${seg(targetId)}/actions`, req),

  /* ----- 사용자 조치 (명세 11) ----- */
  /** GET /admin/users/{userId} — 사용자 표시, 지금 정지, 정지 이력. 404 USER_NOT_FOUND */
  adminUser: (userId: number, signal?: AbortSignal) => http.get<AdminUserDto>(`/admin/users/${seg(userId)}`, undefined, signal),
  /** POST …/suspensions — 지금부터 7일 정지. 409 USER_ALREADY_SUSPENDED · SUSPENSION_NOT_ALLOWED */
  suspendUser: (userId: number, req: SuspensionCreateRequest) => http.post<AdminUserDto>(`/admin/users/${seg(userId)}/suspensions`, req),
  /** PUT …/suspensions/{suspensionId}/lift — 끝나기 전에 해제. 409 SUSPENSION_NOT_ACTIVE */
  liftSuspension: (userId: number, suspensionId: number, reason: string) =>
    http.put<AdminUserDto>(`/admin/users/${seg(userId)}/suspensions/${seg(suspensionId)}/lift`, { reason }),

  /* ----- 공지 (명세 11) ----- */
  /** POST /admin/notices — 올리고 모든 사용자에게 공지 알림 */
  createNotice: (req: NoticeSaveRequest) => http.post<NoticeDetailDto>('/admin/notices', req),
  /** PUT /admin/notices/{noticeId} — 고치기. 알림은 다시 가지 않는다. 404 NOTICE_NOT_FOUND */
  updateNotice: (noticeId: number, req: NoticeSaveRequest) => http.put<NoticeDetailDto>(`/admin/notices/${seg(noticeId)}`, req),
  /** DELETE /admin/notices/{noticeId} — 지우기. 404 NOTICE_NOT_FOUND */
  deleteNotice: (noticeId: number) => http.delete(`/admin/notices/${seg(noticeId)}`),
}
export type AdminApi = typeof real
