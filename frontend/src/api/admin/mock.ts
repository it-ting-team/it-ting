/** 11 운영 · 관리자 — 목 서버. 기수 · 신고 처리는 명세대로, 나머지는 옛 초안. data/admin.ts · data/reportTargets.ts · data/account.ts(탈퇴 사유) · data/serviceNotices.ts */
import { ApiError } from '../client'
import { conflict, invalidInput, items, mockRead, mockWrite, notFound, paginate } from '../mock/server'
import { userDisplay } from '../common/mockPeople'
import type { NoticeCategory } from '../settings/types'
import { liftSuspension, sanctionStore, suspend } from '../../data/admin'
import { reportTargetStore, type MockReportTarget } from '../../data/reportTargets'
import { leaveLog } from '../../data/account'
import { generationStore, type MockGeneration, type MockWebhook } from '../../data/generations'
import { addServiceNotice } from '../../data/serviceNotices'
import { toIso, ymdMs } from '../../lib/time'
import type { AdminApi } from './real'
import type {
  AdminGenerationDto, AdminMemberDto, AdminReportTargetDetailDto, AdminReportTargetDto, MattermostWebhookDto, MemberSummaryDto, ReportAdminDto, ReportHandling,
} from './types'
import type { ReportTargetType } from '../community/types'

const CAT_KO: Record<NoticeCategory, '공지' | '업데이트' | '이벤트'> = { NOTICE: '공지', UPDATE: '업데이트', EVENT: '이벤트' }
/** 초안 모양의 사람 (관리자 영역 전용. 명세 모양 userDisplay 에서 만듦) */
function memberSummary(id: string): MemberSummaryDto {
  const d = userDisplay(id)
  return { id: id || 'gone', nickname: d.nickname, status: d.isWithdrawn ? 'WITHDRAWN' : 'ACTIVE', generation: d.generation, campus: d.campusName, floor: d.floor, mole: d.mole }
}
/** 목 데이터의 "2026.11.14" → ISO */
const dotIso = (d: string) => toIso(ymdMs(d.replace(/\./g, '-')))

/* ----- 기수 · SSAFY 인증 웹후크 (data/generations.ts). 규칙은 명세 11 "기수와 SSAFY 인증" ----- */
const webhookDto = (w: MockWebhook): MattermostWebhookDto => ({ id: w.id, memo: w.memo, urlTail: w.url.slice(-4), createdAt: w.createdAt })
const generationDto = (g: MockGeneration): AdminGenerationDto => ({ generation: g.generation, isVerificationEnabled: g.enabled, webhooks: g.webhooks.map(webhookDto) })
function findGeneration(generation: number): MockGeneration {
  const g = generationStore.get().list.find((x) => x.generation === generation)
  if (!g) throw notFound('GENERATION', '없는 기수입니다.')
  return g
}
function patchGeneration(generation: number, patch: (g: MockGeneration) => MockGeneration) {
  generationStore.set((st) => ({ list: st.list.map((g) => (g.generation === generation ? patch(g) : g)) }))
}
/* ----- 신고 처리 (data/reportTargets.ts). 규칙은 명세 11 "신고 처리" ----- */
/** 목의 관리자는 한 명 */
const MOCK_ADMIN: ReportAdminDto = { id: 1, nickname: '운영두더지' }
const openReports = (t: MockReportTarget) => t.reports.filter((r) => !r.closing)
/** 대상의 종류와 상태에서 할 수 있는 처리 (서버의 ReportAdminService.allowedActions 와 같다) */
function allowedActions(t: MockReportTarget): ReportHandling[] {
  if (t.targetType === 'MEMBER' || t.state === 'DELETED') return ['DISMISS']
  return t.state === 'HIDDEN' ? ['RESTORE', 'DELETE'] : ['DISMISS', 'DELETE']
}
function reportTargetDto(t: MockReportTarget): AdminReportTargetDto {
  const open = openReports(t)
  const counted = open.length ? open : t.reports
  const now = t.versions.at(-1)
  const closed = t.reports.filter((r) => r.closing).at(-1)
  const all = reportTargetStore.get().list
  return {
    targetType: t.targetType, targetId: t.targetId, targetState: t.state, postId: t.postId,
    title: now?.title ?? null,
    // 지운 방명록 글은 서버에 줄이 없어 본문을 주지 않는다
    content: t.targetType === 'GUESTBOOK' && t.state === 'DELETED' ? null : now?.content ?? null,
    owner: userDisplay(t.ownerId),
    ownerHistory: {
      actionedCount: all.filter((x) => x.ownerId === t.ownerId && x.reports.some((r) => r.closing?.result === 'ACTIONED')).length,
      suspensionCount: sanctionStore.get().list.some((u) => u.userId === t.ownerId && u.until) ? 1 : 0,
    },
    reasons: [...new Set(counted.map((r) => r.reason))],
    reportCount: counted.length,
    lastReportedAt: counted.at(-1)!.createdAt,
    status: open.length ? 'OPEN' : 'CLOSED',
    allowedActions: open.length ? allowedActions(t) : [],
    lastAction: closed?.closing ? {
      action: closed.closing.result === 'ACTIONED' ? 'DELETE' : t.restores.some((x) => x.through >= closed.id) ? 'RESTORE' : 'DISMISS',
      reason: closed.closing.reason, admin: MOCK_ADMIN, createdAt: closed.closing.createdAt,
    } : null,
  }
}
function findReportTarget(targetType: ReportTargetType, targetId: number): MockReportTarget {
  const t = reportTargetStore.get().list.find((x) => x.targetType === targetType && x.targetId === targetId)
  if (!t) throw notFound('REPORT_TARGET', '신고할 대상을 찾을 수 없습니다.')
  return t
}

const webhookRequired = () => conflict('GENERATION_WEBHOOK_REQUIRED', 'SSAFY 인증이 켜진 기수에는 웹후크가 하나 이상 있어야 합니다.')

export const mock: AdminApi = {
  adminMembers: (q, signal) => mockRead(() => paginate(sanctionStore.get().list.filter((u) => !q.q || u.nickname.includes(q.q)).map((u): AdminMemberDto => ({
    ...memberSummary(u.userId), id: u.userId, nickname: u.nickname, status: u.until ? 'SUSPENDED' : 'ACTIVE', email: null, role: 'USER',
    createdAt: toIso(Date.UTC(2026, 8, 1)), suspendedUntil: u.until ? dotIso(u.until) : null,
  })), q.page, q.size ?? 20), { signal }),
  suspend: (memberId, req) => mockWrite(() => suspend(memberId, req.days, req.reason)),
  liftSuspension: (memberId) => mockWrite(() => liftSuspension(memberId)),
  withdrawStats: (signal) => mockRead(() => {
    const cnt = new Map<string, number>()
    for (const r of leaveLog.get().reasons) cnt.set(r.reason, (cnt.get(r.reason) ?? 0) + 1)
    return [...cnt.entries()].map(([reason, count]) => ({ reason, count }))
  }, { signal }),
  createNotice: (n) => mockWrite(() => ({ id: addServiceNotice({ cat: CAT_KO[n.category], title: n.title, body: n.content.split('\n') }).id })),

  generations: (signal) => mockRead(() => items([...generationStore.get().list].sort((a, b) => b.generation - a.generation).map(generationDto)), { signal }),
  createGeneration: (generation) => mockWrite(() => {
    if (!Number.isInteger(generation) || generation < 1 || generation > 99) throw invalidInput({ generation: '1 이상 99 이하여야 합니다.' })
    if (generationStore.get().list.some((g) => g.generation === generation)) throw conflict('GENERATION_DUPLICATED', '이미 있는 기수입니다.')
    const created: MockGeneration = { generation, enabled: false, webhooks: [] }
    generationStore.set((st) => ({ list: [...st.list, created] }))
    return generationDto(created)
  }),
  enableVerification: (generation) => mockWrite(() => {
    if (!findGeneration(generation).webhooks.length) throw webhookRequired()
    patchGeneration(generation, (g) => ({ ...g, enabled: true }))
    return null
  }),
  disableVerification: (generation) => mockWrite(() => { findGeneration(generation); patchGeneration(generation, (g) => ({ ...g, enabled: false })); return null }),
  addWebhook: (generation, req) => mockWrite(() => {
    const url = req.url.trim(), memo = req.memo.trim()
    if (!/^https:\/\/\S+$/.test(url) || url.length > 500) throw invalidInput({ url: 'https://로 시작하는 주소여야 합니다.' })
    if (!memo || memo.length > 20) throw invalidInput({ memo: '1자 이상 20자 이하여야 합니다.' })
    if (findGeneration(generation).webhooks.some((w) => w.url === url)) throw conflict('MATTERMOST_WEBHOOK_DUPLICATED', '이 기수에 이미 등록한 웹후크입니다.')
    const id = generationStore.get().seq + 1
    const created: MockWebhook = { id, memo, url, createdAt: toIso(Date.now()) }
    generationStore.set({ seq: id })
    patchGeneration(generation, (g) => ({ ...g, webhooks: [...g.webhooks, created] }))
    return webhookDto(created)
  }),
  deleteWebhook: (generation, webhookId) => mockWrite(() => {
    const g = findGeneration(generation)
    if (!g.webhooks.some((w) => w.id === webhookId)) throw notFound('MATTERMOST_WEBHOOK', '없는 웹후크입니다.')
    if (g.enabled && g.webhooks.length === 1) throw webhookRequired()
    patchGeneration(generation, (x) => ({ ...x, webhooks: x.webhooks.filter((w) => w.id !== webhookId) }))
    return null
  }),
  /** 목: 메모에 "실패"가 들어 있는 웹후크는 보내지 못함 (지워진 웹후크 흉내) */
  sendTestMessage: (generation, webhookId) => mockWrite(() => {
    const w = findGeneration(generation).webhooks.find((x) => x.id === webhookId)
    if (!w) throw notFound('MATTERMOST_WEBHOOK', '없는 웹후크입니다.')
    if (w.memo.includes('실패')) throw new ApiError(503, 'VERIFICATION_SEND_FAILED', '인증 코드를 보내지 못했습니다.')
    return null
  }),

  reportTargets: (q, signal) => mockRead(() => {
    const list = reportTargetStore.get().list.map(reportTargetDto).filter((t) => t.status === q.status)
    const at = (t: AdminReportTargetDto) => (q.status === 'OPEN' ? t.lastReportedAt : t.lastAction?.createdAt ?? '')
    return paginate(list.sort((a, b) => at(b).localeCompare(at(a))), q.page, q.size ?? 20)
  }, { signal }),
  reportTarget: (targetType, targetId, signal) => mockRead((): AdminReportTargetDetailDto => {
    const t = findReportTarget(targetType, targetId)
    return {
      target: reportTargetDto(t),
      versions: t.targetType === 'POST' || t.targetType === 'COMMENT' ? t.versions : [],
      reports: t.reports.map((r) => ({ ...r, closing: r.closing && { ...r.closing, admin: MOCK_ADMIN } })),
      restores: t.restores.map((x) => ({ reason: x.reason, admin: MOCK_ADMIN, createdAt: x.createdAt })),
    }
  }, { signal }),
  handleReportTarget: (targetType, targetId, req) => mockWrite(() => {
    const reason = req.reason.trim()
    if (!reason || reason.length > 200) throw invalidInput({ reason: '1자 이상 200자 이하여야 합니다.' })
    const t = findReportTarget(targetType, targetId)
    const open = openReports(t)
    if (!open.length) throw conflict('REPORT_ALREADY_HANDLED', '이미 처리한 신고입니다.')
    if (!allowedActions(t).includes(req.action)) throw conflict('REPORT_ACTION_NOT_ALLOWED', '지금 상태에서는 할 수 없는 처리입니다.')
    const createdAt = toIso(Date.now())
    const closing = { result: req.action === 'DELETE' ? 'ACTIONED' as const : 'DISMISSED' as const, reason, createdAt }
    reportTargetStore.set((st) => ({
      list: st.list.map((x) => (x !== t ? x : {
        ...x,
        state: req.action === 'RESTORE' ? 'PUBLIC' : req.action === 'DELETE' ? 'DELETED' : x.state,
        reports: x.reports.map((r) => (r.closing ? r : { ...r, closing })),
        restores: req.action === 'RESTORE' ? [...x.restores, { reason, createdAt, through: open.at(-1)!.id }] : x.restores,
      })),
    }))
    return null
  }),
}
