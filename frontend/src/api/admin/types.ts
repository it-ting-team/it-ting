/**
 * 11 운영 · 관리자 (명세 보류) DTO. 명세: docs/backend/team-spec/api/(없음 — 11 은 명세 보류)
 *
 * 아래는 옛 초안(docs/backend/api-draft.md, 2026-11-16)의 모양을 그대로 옮긴 것이다 (공통 계층 작업 때 동작을 바꾸지 않으려고).
 * (보류. 지금은 아무도 고치지 않음) 작업자가 명세 모양(숫자 id = Id, 시각 = UtcInstant, 사람 = UserDisplayDto …)으로 바꾼다. 공통 타입은 '../common'
 */
import type { Id, MoleDto, UserDisplayDto, UtcInstant } from '../common/types'
import type { ReportReason, ReportTargetType } from '../community/types'

/** 초안의 id (문자열). 명세는 숫자 Id (2026-11-22 공통의 옛 초안 타입 common/legacy.ts 를 지우며 관리자 영역으로 옮김) */
export type LegacyId = string
/** member.status (초안) */
export type MemberStatus = 'ACTIVE' | 'SUSPENDED' | 'WITHDRAWN'
/** 짧게 보여 주는 사람 (초안. 탈퇴하면 nickname null, status WITHDRAWN) */
export interface MemberSummaryDto {
  id: LegacyId
  nickname: string | null
  status: MemberStatus
  generation: number | null
  campus: string | null
  floor: number | null
  mole: MoleDto
}

/** 초안의 시각 (ISO 8601). 명세는 UtcInstant */
type IsoDateTime = string

/** member.role */
export type MemberRole = 'USER' | 'ADMIN'

export interface AdminMemberDto extends MemberSummaryDto {
  email: string | null
  role: MemberRole
  createdAt: IsoDateTime
  suspendedUntil: IsoDateTime | null
}
export interface SuspendRequest { reason: string; days: number }
export interface WithdrawReasonStatDto { reason: string; count: number }

/* ===== 기수 · SSAFY 인증 웹후크 (명세 11-admin.md, KAN-95). 위의 초안과 달리 명세 모양 그대로다 ===== */
/** 웹후크 하나. 주소 전체는 서버가 다시 주지 않는다 (끝 4글자만) */
export interface MattermostWebhookDto { id: number; memo: string; urlTail: string; createdAt: string }
/** GET /admin/generations 의 items[] · POST /admin/generations 의 data */
export interface AdminGenerationDto { generation: number; isVerificationEnabled: boolean; webhooks: MattermostWebhookDto[] }
/** POST /admin/generations/{generation}/webhooks 요청 */
export interface WebhookCreateRequest { url: string; memo: string }

/* ===== 신고 처리 (명세 11-admin.md, KAN-96). 명세 모양 그대로다 ===== */
/** 대상의 지금 상태. DELETED 는 지운 방명록 글처럼 줄이 없는 것도 */
export type ReportTargetState = 'PUBLIC' | 'HIDDEN' | 'DELETED'
/** OPEN: 닫지 않은 신고가 있음, CLOSED: 모두 닫음 */
export type ReportTargetStatus = 'OPEN' | 'CLOSED'
/** 복구 · 삭제 · 문제없음 */
export type ReportHandling = 'RESTORE' | 'DELETE' | 'DISMISS'
export interface ReportAdminDto { id: Id; nickname: string | null }
export interface ReportHandlingDto { action: ReportHandling; reason: string; admin: ReportAdminDto; createdAt: UtcInstant }
/** GET /admin/report-targets 의 items[] : 신고 대상 하나 */
export interface AdminReportTargetDto {
  targetType: ReportTargetType
  targetId: Id
  targetState: ReportTargetState
  /** 글이면 그 글, 댓글이면 달린 글 */
  postId: Id | null
  title: string | null
  content: string | null
  /** 대상을 쓴 사람(사용자 신고면 그 사용자). 알 수 없으면 null */
  owner: UserDisplayDto | null
  ownerHistory: { actionedCount: number; suspensionCount: number } | null
  reasons: ReportReason[]
  /** OPEN 이면 닫지 않은 신고 수, CLOSED 면 지금까지 받은 신고 수 */
  reportCount: number
  lastReportedAt: UtcInstant
  status: ReportTargetStatus
  /** 지금 할 수 있는 처리. CLOSED 면 비어 있다 */
  allowedActions: ReportHandling[]
  lastAction: ReportHandlingDto | null
}
/** GET /admin/report-targets/{targetType}/{targetId} */
export interface AdminReportTargetDetailDto {
  target: AdminReportTargetDto
  versions: { version: number; title: string | null; content: string; createdAt: UtcInstant }[]
  reports: {
    id: Id; reason: ReportReason; detail: string | null; targetVersion: number | null; createdAt: UtcInstant
    closing: { result: 'ACTIONED' | 'DISMISSED'; reason: string; admin: ReportAdminDto; createdAt: UtcInstant } | null
  }[]
  restores: { reason: string; admin: ReportAdminDto; createdAt: UtcInstant }[]
}
/** POST …/actions 요청 */
export interface ReportActionRequest { action: ReportHandling; reason: string }
