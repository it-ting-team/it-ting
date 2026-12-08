/** 11 운영 · 관리자 (명세 보류) — 목 서버. data/admin.ts · data/account.ts(탈퇴 사유) · data/serviceNotices.ts */
import { ApiError } from '../client'
import { conflict, invalidInput, items, mockRead, mockWrite, notFound, paginate } from '../mock/server'
import { userDisplay } from '../common/mockPeople'
import { REPORT_REASON_CODE } from '../community/real'
import type { NoticeCategory } from '../settings/types'
import { liftSuspension, reportStore, resolveReport, sanctionStore, suspend } from '../../data/admin'
import { leaveLog } from '../../data/account'
import { generationStore, type MockGeneration, type MockWebhook } from '../../data/generations'
import { addServiceNotice } from '../../data/serviceNotices'
import { toIso, ymdMs } from '../../lib/time'
import type { AdminApi } from './real'
import type { AdminGenerationDto, AdminMemberDto, AdminReportDto, MattermostWebhookDto, MemberSummaryDto, ReportStatus } from './types'
import type { ReportTargetType } from '../community/types'

const TARGET: Record<string, ReportTargetType> = { 글: 'POST', 댓글: 'COMMENT', 사용자: 'MEMBER', '방명록 글': 'GUESTBOOK' }
const STATUS: Record<string, ReportStatus> = { 대기: 'RECEIVED', 가림: 'HIDDEN', 복구: 'DISMISSED', 삭제: 'SANCTIONED', '문제 없음': 'DISMISSED' }
const STATUS_KO: Record<ReportStatus, '대기' | '가림' | '복구' | '삭제' | '문제 없음'> = { RECEIVED: '대기', HIDDEN: '가림', DISMISSED: '문제 없음', SANCTIONED: '삭제' }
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
const webhookRequired = () => conflict('GENERATION_WEBHOOK_REQUIRED', 'SSAFY 인증이 켜진 기수에는 웹후크가 하나 이상 있어야 합니다.')

export const mock: AdminApi = {
  adminReports: (q, signal) => mockRead(() => {
    const list = reportStore.get().list.filter((r) => !q.status || STATUS[r.status] === q.status).map((r): AdminReportDto => ({
      id: r.id, targetType: TARGET[r.target], targetId: r.id, targetPreview: r.summary,
      reporter: { ...memberSummary(''), nickname: r.reporter, status: 'ACTIVE' }, reason: REPORT_REASON_CODE[r.reason] ?? 'ETC', detail: r.memo ?? null,
      status: STATUS[r.status], reportCount: 1, createdAt: dotIso(r.at),
    }))
    return paginate(list, q.page, q.size ?? 20)
  }, { signal }),
  resolveReport: (id, status, memo) => mockWrite(() => { if (!reportStore.get().list.some((r) => r.id === id)) throw notFound('REPORT', '신고를 찾을 수 없습니다.'); resolveReport(id, STATUS_KO[status], memo) }),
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
}
