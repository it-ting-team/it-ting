/** 11 운영 · 관리자 — 목 서버. 기수 · 신고 처리 · 사용자 조치는 명세대로, 나머지는 옛 초안. data/reportTargets.ts · data/suspensions.ts · data/account.ts(탈퇴 사유) · data/serviceNotices.ts */
import { ApiError } from '../client'
import { conflict, invalidInput, items, mockRead, mockWrite, notFound, paginate } from '../mock/server'
import { userDisplay } from '../common/mockPeople'
import type { NoticeCategory, NoticeDetailDto } from '../settings/types'
import { suspensionStore, type MockSuspension } from '../../data/suspensions'
import { setMyPhoto } from '../../data/myBurrow'
import { ME_ID } from '../../data/mock'
import { toAppId, toDtoId } from '../common/ids'
import { rawPerson } from '../common/mockPeople'
import { reportTargetStore, type MockReportTarget } from '../../data/reportTargets'
import { CAMPUS_FLOORS, CURRENT_TERM, startNewTermDemo } from '../../data/field'
import { addOpenedTerm, shiftTerm } from '../../data/adminTerms'
import { termDto } from '../explore/mock'
import { generationStore, type MockGeneration, type MockWebhook } from '../../data/generations'
import { addServiceNotice, removeServiceNotice, serviceNoticeOf, updateServiceNotice, type ServiceNotice } from '../../data/serviceNotices'
import { toIso } from '../../lib/time'
import { adminCatalogStore } from '../../data/adminCatalog'
import { CATEGORIES } from '../../data/mock'
import { QUESTIONS } from '../../data/questions'
import { categoryCodeOfSeed, categorySeedId, interestSeedId } from '../mock/seedIds'
import { mockEmailOf, operatorStore, type MockOperator } from '../../data/operators'
import { USERS } from '../../data/mock'
import type { AdminApi } from './real'
import type {
  AdminGenerationDto, AdminReportTargetDetailDto, AdminReportTargetDto, AdminSuspensionDto, AdminUserDto, MattermostWebhookDto, ReportAdminDto, ReportHandling,
  IntroQuestionSaveRequest, NoticeSaveRequest, OperatorDto, SuspensionReason,
} from './types'
import type { ReportTargetType } from '../community/types'

const CAT_KO: Record<NoticeCategory, '공지' | '업데이트' | '이벤트'> = { NOTICE: '공지', UPDATE: '업데이트', EVENT: '이벤트' }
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
    // 신고당한 사람을 알 수 없으면(쓴 사람이나 땅굴 주인이 지운 방명록 글) 둘 다 null
    owner: t.ownerId === null ? null : userDisplay(t.ownerId),
    ownerHistory: t.ownerId === null ? null : {
      actionedCount: all.filter((x) => x.ownerId === t.ownerId && x.reports.some((r) => r.closing?.result === 'ACTIONED')).length,
      suspensionCount: suspensionStore.get().list.filter((x) => x.userId === t.ownerId).length,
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

/* ----- 사용자 조치 (data/suspensions.ts). 규칙은 명세 11 "사용자 조치" ----- */
const SUSPENSION_KO: Record<SuspensionReason, string> = {
  SPAM: '스팸·홍보', ABUSE: '욕설·비하·괴롭힘', OBSCENE: '음란물', SERVICE_ABUSE: '서비스 악용', PRIVACY_EXPOSURE: '개인정보 노출', ETC: '기타',
}
const SUSPENSION_DAYS = 7
const isActive = (x: MockSuspension, now = Date.now()) => !x.liftedAt && Date.parse(x.startsAt) <= now && now < Date.parse(x.endsAt)
const suspensionDto = (x: MockSuspension): AdminSuspensionDto => ({
  id: x.id, reason: x.reason, startsAt: x.startsAt, endsAt: x.endsAt, imposedBy: MOCK_ADMIN, isActive: isActive(x),
  liftedAt: x.liftedAt, liftedBy: x.liftedAt ? MOCK_ADMIN : null, liftReason: x.liftReason,
})
/** 목에는 탈퇴한 사람의 줄이 없어, 모르는 id 는 없는 사람으로 답한다 */
function adminUserDto(userId: number): AdminUserDto {
  const appId = toAppId(userId)
  if (!rawPerson(appId)) throw notFound('USER', '사용자를 찾을 수 없습니다.')
  const suspensions = suspensionStore.get().list.filter((x) => x.userId === appId).sort((a, b) => b.id - a.id).map(suspensionDto)
  // 목의 관리자는 처음에는 나뿐이고, 운영자 메뉴에서 지정하면 늘어난다
  const profileImageRemovals = photoRemovals.filter((x) => x.userId === appId).map((x) => ({ id: x.id, reason: x.reason, removedBy: MOCK_ADMIN, removedAt: x.removedAt })).reverse()
  return { user: userDisplay(appId), isAdmin: isOperator(appId), currentSuspension: suspensions.find((x) => x.isActive) ?? null, suspensions, profileImageRemovals }
}
/** 관리자가 프로필 사진을 지운 기록 (목, 새로 고치면 비워진다) */
const photoRemovals: { id: number; userId: string; reason: string; removedAt: string }[] = []

/* ----- 운영자 (data/operators.ts). 규칙은 명세 11 "운영자" ----- */
const operatorDto = (o: MockOperator): OperatorDto => ({
  user: userDisplay(o.userId), email: mockEmailOf(o.userId), isMe: o.userId === ME_ID,
  grantedBy: o.grantedBy ? { id: toDtoId(o.grantedBy), nickname: rawPerson(o.grantedBy)?.nickname ?? null } : null,
  grantedAt: o.grantedAt,
})
const isOperator = (appId: string) => operatorStore.get().list.some((o) => o.userId === appId)
const isSuspendedNow = (appId: string) => suspensionStore.get().list.some((x) => x.userId === appId && isActive(x))

/* ----- 공지 (data/serviceNotices.ts). 규칙은 명세 11 "공지" ----- */
function checkedNotice(req: NoticeSaveRequest) {
  const title = req.title.trim(), content = req.content.trim()
  if (!(req.category in CAT_KO)) throw invalidInput({ category: '필수 값입니다.' })
  if (!title || title.length > 100) throw invalidInput({ title: title ? '100자 이하로 써야 합니다.' : '필수 값입니다.' })
  if (!content || content.length > 5000) throw invalidInput({ content: content ? '5000자 이하로 써야 합니다.' : '필수 값입니다.' })
  return { cat: CAT_KO[req.category], title, body: content.split('\n') }
}
const noticeDto = (n: ServiceNotice, category: NoticeCategory): NoticeDetailDto =>
  ({ id: toDtoId(n.id), category, title: n.title, content: n.body.join('\n'), createdAt: toIso(Date.parse(n.date.replace(/\./g, '-'))) })

/* ----- 관심사 · 자기소개 질문 (data/adminCatalog.ts). 규칙은 명세 11 "관심사" · 기능 목록 2 ~ 4 ----- */
/** 지금 목록의 세부 관심사 (처음 값에 고친 이름 · 더한 것을 덧입힘) */
function mockInterests(): { id: number; categoryId: number; code: string; name: string }[] {
  const { names, added } = adminCatalogStore.get()
  return [
    ...CATEGORIES.flatMap((c) => c.tags.map((t) => ({ id: interestSeedId(t.id), categoryId: categorySeedId(c.id), code: t.id, name: names[t.id] ?? t.name }))),
    ...added.map((a) => ({ ...a, name: names[a.code] ?? a.name })),
  ]
}
function checkedInterestName(raw: string, exceptId?: number): string {
  const name = raw.trim()
  if (!name || name.length > 30) throw invalidInput({ name: name ? '30자 이하로 써야 합니다.' : '필수 값입니다.' })
  // 이름은 어느 관심사의 코드와도 같은 글자일 수 없다 (앱이 코드로도 이름으로도 찾는다)
  if (mockInterests().some((i) => (i.name === name && i.id !== exceptId) || i.code === name)) throw conflict('INTEREST_NAME_DUPLICATED', '이미 있는 관심사 이름입니다.')
  return name
}
const categoryExists = (id: number) => CATEGORIES.some((c) => categorySeedId(c.id) === id)
function checkedQuestion(req: IntroQuestionSaveRequest) {
  const content = req.content.trim()
  if (!content || content.length > 100) throw invalidInput({ content: content ? '100자 이하로 써야 합니다.' : '필수 값입니다.' })
  if (req.type === 'TMI') {
    if (req.interestCategoryId != null) throw invalidInput({ interestCategoryId: 'TMI 질문에는 대분류를 보낼 수 없습니다.' })
  } else {
    if (req.interestCategoryId == null) throw invalidInput({ interestCategoryId: '관심사 질문은 대분류가 필요합니다.' })
    if (!categoryExists(req.interestCategoryId)) throw notFound('INTEREST_CATEGORY', '없거나 지운 관심사 대분류입니다.')
  }
  const interestCategoryId = req.type === 'TMI' ? null : req.interestCategoryId
  return { type: req.type, interestCategoryId, category: interestCategoryId == null ? null : categoryCodeOfSeed(interestCategoryId), content }
}

const webhookRequired = () => conflict('GENERATION_WEBHOOK_REQUIRED', 'SSAFY 인증이 켜진 기수에는 웹후크가 하나 이상 있어야 합니다.')

export const mock: AdminApi = {
  /* ----- 새 학기 · 현황 (명세 11). 목 데이터의 학기는 data/adminTerms.ts 의 설명대로 이름만 민다 ----- */
  openTerm: (req) => mockWrite(() => {
    const fields: Record<string, string> = {}
    if (!Number.isInteger(req.year) || req.year < 2026 || req.year > 2100) fields.year = '2026 ~ 2100 사이여야 합니다.'
    if (req.half !== 1 && req.half !== 2) fields.half = '1 또는 2여야 합니다.'
    if (Object.keys(fields).length) throw invalidInput(fields)
    const now = termDto(CURRENT_TERM)
    const next = shiftTerm(now.year, now.half, 1)
    if (req.year !== next.year || req.half !== next.half) throw conflict('TERM_NOT_NEXT', '지금 학기의 다음 학기만 열 수 있습니다. 이미 열렸는지 확인해 주세요.')
    addOpenedTerm()
    // 내 땅굴은 지난 학기 들판에 남는다 → 새 학기 안내 (05)
    startNewTermDemo()
    return termDto(CURRENT_TERM)
  }),
  dashboard: (signal) => mockRead(() => {
    // 목 데이터에는 가입일 · 접속 기록이 없어 숫자는 견본이다. 신고 수와 기수 · 캠퍼스 목록만 목 데이터에서 읽는다
    const campuses = CAMPUS_FLOORS.map((c, i) => ({ campusId: i + 1, name: c.campus, userCount: [61, 24, 31, 25, 25][i] ?? 0 }))
    const generations = [...generationStore.get().list].sort((a, b) => b.generation - a.generation)
      .map((g, i) => ({ generation: g.generation, userCount: i === 0 ? 96 : i === 1 ? 70 : 0 }))
    return {
      totalUsers: campuses.reduce((a, c) => a + c.userCount, 0), newUsersToday: 3, visitorsToday: 41, visitorsThisWeek: 97,
      openReportTargets: reportTargetStore.get().list.filter((t) => openReports(t).length > 0).length, campuses, generations,
    }
  }, { signal }),

  weeklyMetrics: (weeks, signal) => mockRead(() => {
    // 목 데이터에는 접속 기록 · 행동 기록이 없어 숫자는 견본이다. 이번 주는 집계 중, 지난 주부터는 끝난 것으로 보인다
    const monday = new Date()
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
    const starts = Array.from({ length: weeks }, (_, i) => {
      const d = new Date(monday)
      d.setDate(d.getDate() - 7 * i)
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    })
    const sample: [string, string, number | null, number | null, number | null][] = [
      ['active_users', '', 97, null, null], ['dau_avg', '', 287, null, 41], ['mau', '', 132, null, null], ['signups', '', 18, null, null],
      ['onboarded_7d', '', 15, 18, null], ['usage_days_1', '', 30, null, null], ['usage_days_2_3', '', 41, null, null], ['usage_days_4plus', '', 26, null, null],
      ['active_new', '', 16, null, null], ['active_returning', '', 68, null, null], ['active_resurrected', '', 13, null, null], ['withdrawals', '', 1, null, null],
      ['revisit_d1', '', 7, 16, null], ['revisit_d2_3', '', 4, 16, null], ['revisit_d4_7', '', 2, 16, null], ['revisit_none', '', 3, 16, null],
      ['retention_w2', '', 12, 18, null], ['retention_w3', '', 10, 18, null], ['retention_w4', '', 9, 18, null],
      ['login_view', '', 120, null, null], ['login_attempt', '', 96, null, null], ['login_success', '', 88, null, null], ['signup_view', '', 34, null, null],
      ['email_code_sent', '', 27, null, null], ['email_code_verified', '', 24, null, null], ['ssafy_code_sent', '', 23, null, null], ['ssafy_code_verified', '', 19, null, null],
      ['signup_completed', '', 18, null, null], ['code_resent', '', 6, null, null], ['code_mismatch', '', 9, null, null], ['code_expired', '', 2, null, null],
      ['mail_sent', '', 39, null, null], ['mail_sent_day_max', '', 14, null, null],
      ['meetup_viewers', '', 52, null, null], ['meetup_doers', '', 21, null, null], ['community_viewers', '', 64, null, null], ['post_writers', '', 12, null, null],
      ['comment_writers', '', 25, null, null], ['chat_viewers', '', 70, null, null], ['chat_senders', '', 48, null, null], ['explore_viewers', '', 81, null, null],
      ['explore_doers', '', 55, null, null], ['burrow_visitors', '', 49, null, 163], ['guestbook_writers', '', 22, null, 37],
      ['first_chat_rate', '', 14, 19, null], ['chat_request_accept_rate', '', 19, 31, null], ['meetup_success_rate', '', 6, 8, null], ['meetup_decision_hours', '', 17, null, 3.5],
      ['meetup_cancel_after_confirm', '', 2, 14, null], ['post_reply_rate', '', 9, 13, null], ['post_likes', '', 58, null, null], ['comment_likes', '', 31, null, null],
      ['regular_adders', '', 11, null, 15], ['guestbook_return_rate', '', 8, 30, null], ['isolated_rate', '', 23, 118, null],
      ['button', 'landing.signup', 21, 140, 26], ['button', 'landing.look', 48, 140, 55], ['button', 'recommend.card', 33, 61, 72], ['button', 'meetup.apply', 17, 44, 19],
    ]
    return {
      weeks: starts,
      computedAt: new Date().toISOString(),
      items: starts.flatMap((weekStart, i) => sample.map(([metric, dimension, numerator, denominator, value]) => ({
        weekStart, metric, dimension, denominator, value,
        // 주마다 조금씩 다르게 보이도록 지난 주일수록 줄인다
        numerator: numerator == null ? null : Math.max(0, Math.round(numerator * (1 - i * 0.06))),
        complete: i > 0,
      }))),
    }
  }, { signal }),
  refreshWeeklyMetrics: () => mockWrite(() => undefined),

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
    const list = reportTargetStore.get().list.filter((t) => q.ownerId == null || (t.ownerId !== null && toDtoId(t.ownerId) === q.ownerId))
      .map(reportTargetDto).filter((t) => t.status === q.status)
    const at = (t: AdminReportTargetDto) => (q.status === 'OPEN' ? t.lastReportedAt : t.lastAction?.createdAt ?? '')
    return paginate(list.sort((a, b) => at(b).localeCompare(at(a))), q.page, q.size ?? 20)
  }, { signal }),
  reportTarget: (targetType, targetId, signal) => mockRead((): AdminReportTargetDetailDto => {
    const t = findReportTarget(targetType, targetId)
    return {
      target: reportTargetDto(t),
      versions: t.targetType === 'POST' || t.targetType === 'COMMENT' ? t.versions : [],
      // 신고한 사람은 사용자 표시로. 내가 신고당한 대상이거나 신고당한 사람을 알 수 없는 대상이면 주지 않는다 (서버의 ReportAdminService.getTarget 과 같다)
      reports: t.reports.map(({ reporterId, ...r }) => ({
        ...r, reporter: t.ownerId === null || t.ownerId === ME_ID ? null : userDisplay(reporterId), closing: r.closing && { ...r.closing, admin: MOCK_ADMIN },
      })),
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

  adminUser: (userId, signal) => mockRead(() => adminUserDto(userId), { signal }),
  removeProfileImage: (userId, reason) => mockWrite(() => {
    const why = reason.trim()
    if (!why || why.length > 200) throw invalidInput({ reason: '1자 이상 200자 이하여야 합니다.' })
    const before = adminUserDto(userId)
    if (!before.user.profileImageUrl) throw conflict('PROFILE_IMAGE_NOT_SET', '프로필 사진이 없는 사용자입니다.')
    // 목에서 사진이 있는 사람은 나뿐이다
    if (toAppId(userId) === ME_ID) setMyPhoto(null)
    photoRemovals.push({ id: photoRemovals.length + 1, userId: toAppId(userId), reason: why, removedAt: toIso(Date.now()) })
    return adminUserDto(userId)
  }),
  suspendUser: (userId, req) => mockWrite(() => {
    const note = req.note?.trim() || null
    if (!(req.reason in SUSPENSION_KO)) throw invalidInput({ reason: '필수 값입니다.' })
    if (note && note.length > 100) throw invalidInput({ note: '100자 이하로 써야 합니다.' })
    const before = adminUserDto(userId)
    if (before.isAdmin) throw conflict('SUSPENSION_NOT_ALLOWED', '정지할 수 없는 사용자입니다.')
    if (before.currentSuspension) throw conflict('USER_ALREADY_SUSPENDED', '이미 정지 중인 사용자입니다.')
    const id = suspensionStore.get().seq + 1
    const now = Date.now()
    suspensionStore.set((st) => ({
      seq: id,
      list: [...st.list, {
        id, userId: toAppId(userId), reason: note ? `${SUSPENSION_KO[req.reason]}: ${note}` : SUSPENSION_KO[req.reason],
        startsAt: toIso(now), endsAt: toIso(now + SUSPENSION_DAYS * 86_400_000), liftedAt: null, liftReason: null,
      }],
    }))
    return adminUserDto(userId)
  }),
  liftSuspension: (userId, suspensionId, reason) => mockWrite(() => {
    const why = reason.trim()
    if (!why || why.length > 200) throw invalidInput({ reason: '1자 이상 200자 이하여야 합니다.' })
    const found = suspensionStore.get().list.find((x) => x.id === suspensionId && x.userId === toAppId(userId))
    if (!found) throw notFound('SUSPENSION', '정지 기록을 찾을 수 없습니다.')
    if (!isActive(found)) throw conflict('SUSPENSION_NOT_ACTIVE', '이미 끝났거나 해제한 정지입니다.')
    suspensionStore.set((st) => ({ list: st.list.map((x) => (x.id === suspensionId ? { ...x, liftedAt: toIso(Date.now()), liftReason: why } : x)) }))
    return adminUserDto(userId)
  }),

  operators: (signal) => mockRead(() => ({ operators: operatorStore.get().list.map(operatorDto) }), { signal }),
  operatorCandidate: (raw) => mockWrite(() => {
    const email = raw.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw invalidInput({ email: '이메일 모양이 아닙니다.' })
    // 이메일 전체가 같은 계정만 찾는다 (일부만 적어서는 찾지 못한다)
    const appId = Object.keys(USERS).find((id) => mockEmailOf(id).toLowerCase() === email)
    if (!appId) throw notFound('OPERATOR_CANDIDATE', '그 이메일로 가입한 계정이 없습니다.')
    return { userId: toDtoId(appId), user: userDisplay(appId), email: mockEmailOf(appId), isOperator: isOperator(appId), canGrant: !isOperator(appId) && !isSuspendedNow(appId) }
  }),
  grantOperator: (userId) => mockWrite(() => {
    const appId = toAppId(userId)
    if (!rawPerson(appId)) throw notFound('USER', '사용자를 찾을 수 없습니다.')
    if (isOperator(appId)) throw conflict('OPERATOR_ALREADY', '이미 운영자입니다.')
    if (isSuspendedNow(appId)) throw conflict('OPERATOR_NOT_ALLOWED', '운영자로 지정할 수 없는 계정입니다.')
    const added: MockOperator = { userId: appId, grantedBy: ME_ID, grantedAt: toIso(Date.now()) }
    operatorStore.set((st) => ({ list: [...st.list, added] }))
    return operatorDto(added)
  }),
  revokeOperator: (userId) => mockWrite(() => {
    const appId = toAppId(userId)
    if (appId === ME_ID) throw conflict('OPERATOR_SELF_REMOVE', '자기 자신은 운영자에서 뺄 수 없습니다.')
    if (!isOperator(appId)) throw notFound('OPERATOR', '운영자를 찾을 수 없습니다.')
    operatorStore.set((st) => ({ list: st.list.filter((o) => o.userId !== appId) }))
    return null
  }),

  createNotice: (req) => mockWrite(() => noticeDto(addServiceNotice(checkedNotice(req)), req.category)),
  updateNotice: (noticeId, req) => mockWrite(() => {
    const next = checkedNotice(req)
    const id = toAppId(noticeId)
    if (!serviceNoticeOf(id)) throw notFound('NOTICE', '공지를 찾을 수 없습니다.')
    updateServiceNotice(id, next)
    return noticeDto(serviceNoticeOf(id)!, req.category)
  }),
  deleteNotice: (noticeId) => mockWrite(() => {
    const id = toAppId(noticeId)
    if (!serviceNoticeOf(id)) throw notFound('NOTICE', '공지를 찾을 수 없습니다.')
    removeServiceNotice(id)
    return null
  }),

  createInterest: (req) => mockWrite(() => {
    if (!/^[a-z0-9_]{1,40}$/.test(req.code)) throw invalidInput({ code: '영어 소문자, 숫자, 밑줄만 쓸 수 있습니다.' })
    if (!categoryExists(req.interestCategoryId)) throw notFound('INTEREST_CATEGORY', '없거나 지운 관심사 대분류입니다.')
    if (mockInterests().some((i) => i.code === req.code || i.name === req.code)) throw conflict('INTEREST_CODE_DUPLICATED', '이미 있는 관심사 코드입니다.')
    const name = checkedInterestName(req.name)
    const all = mockInterests()
    const id = Math.max(200, ...all.map((i) => i.id)) + 1
    adminCatalogStore.set((s) => ({ ...s, added: [...s.added, { id, categoryId: req.interestCategoryId, code: req.code, name }] }))
    return { id, interestCategoryId: req.interestCategoryId, code: req.code, name, displayOrder: all.filter((i) => i.categoryId === req.interestCategoryId).length + 1 }
  }),
  renameInterest: (interestId, raw) => mockWrite(() => {
    const all = mockInterests()
    const target = all.find((i) => i.id === interestId)
    if (!target) throw notFound('INTEREST', '없거나 지운 관심사입니다.')
    const name = checkedInterestName(raw, interestId)
    adminCatalogStore.set((s) => ({ ...s, names: { ...s.names, [target.code]: name } }))
    return { id: interestId, interestCategoryId: target.categoryId, code: target.code, name, displayOrder: all.filter((i) => i.categoryId === target.categoryId).indexOf(target) + 1 }
  }),
  createIntroQuestion: (req) => mockWrite(() => {
    const { category, ...next } = checkedQuestion(req)
    // id 는 다른 목 id 와 같은 곳(common/ids)에서 받는다. 처음 값 질문의 번호와 겹치지 않는다
    const appId = `admin-question-${adminCatalogStore.get().questions.length + 1}-${Date.now().toString(36)}`
    const id = toDtoId(appId)
    adminCatalogStore.set((s) => ({ ...s, questions: [...s.questions, { id, appId, category, ...next }] }))
    return { id, ...next }
  }),
  updateIntroQuestion: (introQuestionId, req) => mockWrite(() => {
    const appId = toAppId(introQuestionId)
    const known = QUESTIONS.some((q) => q.id === appId) || adminCatalogStore.get().questions.some((q) => q.id === introQuestionId)
    if (!known) throw notFound('INTRO_QUESTION', '없는 자기소개 질문입니다.')
    const { category, ...next } = checkedQuestion(req)
    adminCatalogStore.set((s) => ({ ...s, questions: [...s.questions.filter((q) => q.id !== introQuestionId), { id: introQuestionId, appId, category, ...next }] }))
    return { id: introQuestionId, ...next }
  }),
}
