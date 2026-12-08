/**
 * 11 운영 · 관리자 — 기수 · SSAFY 인증 웹후크(KAN-95)와 신고 처리(KAN-96)를 명세 11-admin.md 대로 만들었다 (ENDPOINTS).
 * 나머지(정지 · 공지 …)는 명세에서 보류라 옛 초안 그대로 두고, 관리자 화면은 그 부분에서 data/admin.ts 를 바로 쓴다.
 */
import { http, seg } from '../client'
import type { PageDto } from '../common/types'
import type { NoticeCategory } from '../settings/types'
import type { ItemsDto } from '../common/types'
import type { ReportTargetType } from '../community/types'
import type {
  AdminGenerationDto, AdminMemberDto, AdminReportTargetDetailDto, AdminReportTargetDto, LegacyId as Id, MattermostWebhookDto, ReportActionRequest,
  ReportTargetStatus, SuspendRequest, WebhookCreateRequest, WithdrawReasonStatDto,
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
]

export const real = {
  adminMembers: (q: { q?: string; page?: number; size?: number }, signal?: AbortSignal) => http.get<PageDto<AdminMemberDto>>('/admin/members', { ...q }, signal),
  suspend: (memberId: Id, req: SuspendRequest) => http.post<void>(`/admin/members/${memberId}/suspensions`, req),
  liftSuspension: (memberId: Id) => http.delete<void>(`/admin/members/${memberId}/suspensions/current`),
  withdrawStats: (signal?: AbortSignal) => http.get<WithdrawReasonStatDto[]>('/admin/withdraw-reasons', undefined, signal),
  createNotice: (n: { category: NoticeCategory; title: string; content: string }) => http.post<{ id: Id }>('/admin/notices', n),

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
  /** GET /admin/report-targets — 신고를 대상별로. OPEN 은 최근 신고순, CLOSED 는 최근 처리순 */
  reportTargets: (q: { status: ReportTargetStatus; page?: number; size?: number }, signal?: AbortSignal) =>
    http.get<PageDto<AdminReportTargetDto>>('/admin/report-targets', { ...q }, signal),
  /** GET /admin/report-targets/{targetType}/{targetId} — 고치기 전 버전, 신고 하나하나, 복구 기록. 404 REPORT_TARGET_NOT_FOUND */
  reportTarget: (targetType: ReportTargetType, targetId: number, signal?: AbortSignal) =>
    http.get<AdminReportTargetDetailDto>(`/admin/report-targets/${seg(targetType)}/${seg(targetId)}`, undefined, signal),
  /** POST …/actions — 복구 · 삭제 · 문제없음. 409 REPORT_ALREADY_HANDLED · REPORT_ACTION_NOT_ALLOWED */
  handleReportTarget: (targetType: ReportTargetType, targetId: number, req: ReportActionRequest) =>
    http.post<null>(`/admin/report-targets/${seg(targetType)}/${seg(targetId)}/actions`, req),
}
export type AdminApi = typeof real
