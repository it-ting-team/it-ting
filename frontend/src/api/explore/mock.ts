/**
 * 05 탐색 · 방문 (+ 00 학기) — 목 서버. 명세 모양 그대로 흉내 낸다.
 * "DB" = data/field.ts(학기 · 들판 · 입구 · 단골 · 추천) · data/guestbookStore.ts(방명록, 04 내 땅굴 목과 같은 저장소) · data/chat.ts(대화 관계, 읽기 + 요청 만들기) · data/mock.ts(사람)
 *
 * 목 id (common/ids.ts 의 되돌릴 수 있는 표):
 * - 학기: 학기 이름 '2026 하반기' → 숫자. 캠퍼스-층: '서울|2' (00 공통 목 서버와 같은 글자) → 숫자
 * - 땅굴: 'b-<주인 id>' → 숫자. 사람: 사람 id → 숫자 (common/mockPeople userDisplay)
 * 그래서 앱 쪽 들판 주소 ?floor=<학기 id>|<캠퍼스-층 id> 가 목 모드에서는 예전 들판 id('2026 하반기|서울|2')와 같다
 *
 * 새 학기를 고르지 않은 계정(data/field isNewTermPending, 시연 ?newterm=demo): 학기 목록 · 이사 말고는 403 NEW_TERM_INCOMPLETE
 */
import { openedTermCount, shiftTerm } from '../../data/adminTerms'
import { conflict, forbidden, invalidInput, items, mockRead, mockWrite, notFound } from '../mock/server'
import { interestTags, rawPerson, userDisplay } from '../common/mockPeople'
import { toAppId, toDtoId } from '../common/ids'
import type { Id, InterestTagDto, ProjectLinkDto } from '../common/types'
import { ME_ID } from '../../data/mock'
import { GENERATIONS } from '../../data/auth'
import { getMyRoomPick } from '../../data/myBurrow'
import { projectsOfUser } from '../../data/projectLinks'
import { campusesInOrder } from '../../data/campusFloors'
import {
  CAMPUS_FLOORS, CURRENT_TERM, TERMS, addMockNeighbor, drawRecommendations, fieldOf, floorId, getRegulars, isNewTermPending, isRegular, locateUser,
  moveMyBurrow, myEntrance, regularSince, removeMockBurrow, resetToday, setRegular, startNewTermDemo, todaysPicks, type Floor,
} from '../../data/field'
import { mockEvents } from '../../realtime/events'
import { areaMode } from '../config'
import { ENV } from '../../lib/env'
import { dmRoomWith, receivedFrom, roomOf, sendRequest, sentRequestTo, REQUEST_TTL_DAYS } from '../../data/chat'
import { emitMessage } from '../chat/mock'
import { notifyMockUser } from '../notifications/mock'
import { addGuestbookEntry, guestbookCountOf } from '../../data/guestbookStore'
import type { GuestbookEntry } from '../../data/types'
import { seoulYmd, toIso } from '../../lib/time'
import { CHAT_REQUEST_MAX } from '../../lib/validation'
import { GUESTBOOK_MAX, type ExploreApi } from './real'
import {
  FIELD_ENTRANCES_CHANGED,
  type AnswerDto, type ChatStatus, type DailyRecommendationDto, type EntranceDto, type FieldEntranceDto, type FieldEntrancesChangedEvent,
  type GuestbookEntryDto, type RecommendedFriendDto, type TermDto, type UserBurrowDto,
} from './types'

/* ===== 실패 ===== */
const burrowNotFound = () => notFound('BURROW', '땅굴을 찾을 수 없습니다.')
const termNotFound = () => notFound('TERM', '학기를 찾을 수 없습니다.')
const floorNotFound = () => notFound('CAMPUS_FLOOR', '캠퍼스-층을 찾을 수 없습니다.')
const ownBurrow = () => forbidden('내 땅굴에는 할 수 없습니다.', 'OWN_BURROW_NOT_ALLOWED')
/** 새 학기를 고르지 않은 계정은 이사 · 학기 목록 말고는 막음 (02 "새 학기를 고르지 않은 계정") */
function guard() {
  if (isNewTermPending()) throw forbidden('이번 학기의 캠퍼스 · 층을 먼저 골라야 합니다.', 'NEW_TERM_INCOMPLETE')
}

/* ===== 직렬화 (저장소 → DTO) ===== */
const halfOf = (term: string): 1 | 2 => (term.endsWith('상반기') ? 1 : 2)
/** 관리자가 학기를 열었으면(목) 그 수만큼 이름을 뒤로 민다 (data/adminTerms.ts). id 와 들판은 그대로다 */
export const termDto = (term: string): TermDto => ({
  id: toDtoId(term), ...shiftTerm(Number(term.split(' ')[0]), halfOf(term), openedTermCount()), isCurrent: term === CURRENT_TERM,
})
const cfKey = (campus: string, floor: number) => `${campus}|${floor}`
const burrowIdOf = (userId: string): Id => toDtoId(`b-${userId}`)
const entranceDto = (spot: { floor: Floor; seat: number }): EntranceDto => ({ termId: toDtoId(spot.floor.term), campusFloorId: toDtoId(cfKey(spot.floor.campus, spot.floor.floor)), slot: spot.seat })

/** 학기 id → 학기 이름 (없으면 404 TERM_NOT_FOUND) */
function termOf(termId: Id): string {
  const t = toAppId(termId)
  if (!(TERMS as readonly string[]).includes(t)) throw termNotFound()
  return t
}
/** 캠퍼스-층 id → 캠퍼스 · 층 (없으면 404 CAMPUS_FLOOR_NOT_FOUND) */
function campusFloorOf(campusFloorId: Id): { campus: string; floor: number } {
  const [campus, fl] = toAppId(campusFloorId).split('|')
  const floor = Number(fl)
  if (!CAMPUS_FLOORS.some((c) => c.campus === campus && c.floors.includes(floor))) throw floorNotFound()
  return { campus, floor }
}
const floorObj = (term: string, campus: string, floor: number): Floor => ({ id: floorId(term, campus, floor), term, campus, floor })

/** 사람의 땅굴 입구 (이번 학기 → 없으면 지난 학기 들판까지). 땅굴이 없으면 null */
function locate(userId: string): { floor: Floor; seat: number } | null {
  if (userId === ME_ID) return myEntrance()
  const now = locateUser(userId)
  if (now) return now
  for (const term of TERMS) {
    if (term === CURRENT_TERM) continue
    for (const c of CAMPUS_FLOORS) for (const fl of c.floors) {
      const r = fieldOf(floorObj(term, c.campus, fl)).residents.find((x) => !x.mine && x.user.id === userId)
      if (r) return { floor: floorObj(term, c.campus, fl), seat: r.seat }
    }
  }
  return null
}
/** 땅굴 id → 주인 id (없는 땅굴이면 404 BURROW_NOT_FOUND) */
function ownerOfBurrow(burrowId: Id): string {
  const key = toAppId(burrowId)
  const userId = key.startsWith('b-') ? key.slice(2) : ''
  if (!userId || !locate(userId) || !rawPerson(userId)) throw burrowNotFound()
  return userId
}

/** 그 사람의 관통 프로젝트 링크 (KAN-168) */
export const projectLinkDtos = (userId: string): ProjectLinkDto[] =>
  projectsOfUser(userId).map((p) => ({ id: toDtoId(p.id), title: p.title, summary: p.summary || null, url: p.url }))

/** "Q1. 질문" → "질문" (목 데이터의 질문에는 번호가 붙어 있음. 명세는 질문 문구만) */
const stripQ = (q: string) => q.replace(/^Q\d+\.\s*/, '')
export function answersOf(userId: string): AnswerDto[] {
  const u = rawPerson(userId)
  return (u?.qna ?? []).slice(0, 3).map((x, i) => ({ slot: i + 1, introQuestionId: toDtoId(`q:${stripQ(x.q)}`), question: stripQ(x.q), answer: x.a }))
}
/** 추천 카드의 관심사: 나와 겹치는 것을 앞에, 각각은 고른 순서, 앞에서 3개 (서버가 고름) */
export const cardInterests = (tags: InterestTagDto[]): InterestTagDto[] => [...tags.filter((t) => t.isShared), ...tags.filter((t) => !t.isShared)].slice(0, 3)

function entranceItem(r: { seat: number; user: { id: string }; mine?: boolean }): FieldEntranceDto {
  const id = r.mine ? ME_ID : r.user.id
  return { slot: r.seat, burrowId: burrowIdOf(id), isMine: !!r.mine, owner: userDisplay(id), interests: interestTags(id), answers: answersOf(id), intro: rawPerson(id)?.intro || null, projects: projectLinkDtos(id) }
}
const friendDto = (id: string): RecommendedFriendDto => ({ burrowId: burrowIdOf(id), owner: userDisplay(id), interests: cardInterests(interestTags(id)), answers: answersOf(id) })
function dailyDto(): DailyRecommendationDto {
  const picks = todaysPicks()
  // 추천받은 뒤 탈퇴한 사람은 뺌
  return { hasReceived: !!picks, recommendedOn: seoulYmd(Date.now()), items: (picks ?? []).filter((id) => rawPerson(id)).map(friendDto) }
}
function chatStatusOf(userId: string): { status: ChatStatus; chatRoomId: Id | null } {
  if (userId === ME_ID) return { status: 'NONE', chatRoomId: null }
  const dm = dmRoomWith(userId)
  if (dm && !dm.closed) return { status: 'CHATTING', chatRoomId: toDtoId(dm.id) }
  if (sentRequestTo(userId)) return { status: 'REQUEST_SENT', chatRoomId: null }
  if (receivedFrom(userId)) return { status: 'REQUEST_RECEIVED', chatRoomId: null }
  return { status: 'NONE', chatRoomId: null }
}
export function userBurrowDto(userId: string): UserBurrowDto {
  const spot = locate(userId)
  const u = rawPerson(userId)
  if (!u || !spot) throw burrowNotFound()
  const mine = userId === ME_ID
  return {
    burrowId: burrowIdOf(userId), isMine: mine, owner: userDisplay(userId), intro: u.intro || null,
    // 벽지를 직접 고른 사람은 목 데이터에서 나뿐 (꾸미기 모드에서 저장한 값, api/burrow/mock updateBurrow)
    wallpaper: mine ? getMyRoomPick().wallpaper : null,
    interests: interestTags(userId), answers: answersOf(userId), projects: projectLinkDtos(userId), guestbookCount: guestbookCountOf(userId),
    isRegular: !mine && isRegular(userId), chat: chatStatusOf(userId), entrance: entranceDto(spot),
  }
}
/** 방명록 글 (보는 사람 = 나). 주인은 모든 글을 지울 수 있고, 방문자는 자기 글만 */
export const guestbookEntryDto = (g: GuestbookEntry, ownerId: string): GuestbookEntryDto => ({
  id: toDtoId(g.id), author: userDisplay(g.authorId), content: g.text, createdAt: toIso(Date.parse(g.createdAt)),
  canDelete: ownerId === ME_ID || g.authorId === ME_ID, canReport: ownerId === ME_ID || g.authorId !== ME_ID,
})

const GEN_NUMS = GENERATIONS.map((g) => parseInt(g, 10))

/** 새 학기 안내 시연 시작 (목 모드에서만 화면이 부름, index.ts 의 startNewTermDemo) */
export const startMockNewTerm = () => startNewTermDemo()
/** 오늘 받은 추천 지우기 (index.ts 의 resetDailyRecommendationDemo) */
export const resetMockDaily = () => resetToday()

/* ===== 보는 동안 바뀌는 들판 (KAN-159) ===== */
/** 서버처럼 "그 들판의 입구가 바뀌었다"는 소식을 붙어 있는 모든 연결에 보냄 (FIELD_ENTRANCES_CHANGED) */
function emitFieldChanged(f: Floor) {
  const ev: FieldEntrancesChangedEvent = { termId: toDtoId(f.term), campusFloorId: toDtoId(cfKey(f.campus, f.floor)) }
  mockEvents.emit(FIELD_ENTRANCES_CHANGED, ev)
}
/** 그 들판에 새 이웃 한 명이 옴 (온보딩 확정 · 이사 흉내). 시연 ?newcomer=demo · 시험 */
export function addMockNewcomer(termId: Id, campusFloorId: Id): { seat: number; nickname: string } {
  const { campus, floor } = campusFloorOf(campusFloorId)
  const f = floorObj(termOf(termId), campus, floor)
  const r = addMockNeighbor(f)
  emitFieldChanged(f)
  return { seat: r.seat, nickname: r.user.nickname }
}
/** 그 자리의 땅굴이 사라짐 (이사 · 탈퇴 흉내). 내 땅굴이거나 없는 자리면 false */
export function removeMockEntrance(termId: Id, campusFloorId: Id, seat: number): boolean {
  const { campus, floor } = campusFloorOf(campusFloorId)
  const f = floorObj(termOf(termId), campus, floor)
  if (!removeMockBurrow(f, seat)) return false
  emitFieldChanged(f)
  return true
}
/**
 * 다른 사람이 하는 일 흉내 (개발 서버 콘솔, 목 서버만): 보고 있는 화면이 새로고침 없이 바뀌는지 확인
 *   __digulExplore.newcomer()            내 땅굴의 들판에 새 이웃 한 명 (다른 들판은 주소의 ?floor= 값을 넣음: newcomer('2026 하반기|서울|3'))
 *   __digulExplore.leave(7)              그 자리의 땅굴이 사라짐 (이사 · 탈퇴). 서 있는 자리면 방노트에 "이 땅굴은 이사 갔어요"
 */
export const mockFieldActors = {
  newcomer(floor?: string) { const p = placeOf(floor); return addMockNewcomer(p.termId, p.campusFloorId) },
  leave(seat: number, floor?: string) { const p = placeOf(floor); return removeMockEntrance(p.termId, p.campusFloorId, seat) },
}
/** 주소의 ?floor= 값('학기|캠퍼스|층') → 명세의 id. 없으면 내 땅굴의 들판 */
function placeOf(floor?: string): { termId: Id; campusFloorId: Id } {
  if (!floor) return entranceDto(myEntrance())
  const i = floor.indexOf('|')
  return { termId: toDtoId(floor.slice(0, i)), campusFloorId: toDtoId(floor.slice(i + 1)) }
}
if (typeof window !== 'undefined' && ENV.dev && areaMode('explore') === 'mock') {
  (window as unknown as { __digulExplore?: unknown }).__digulExplore = mockFieldActors
}

/* ===== 목 서버 ===== */
/** GET /terms/{termId}/fields 항목의 isEmpty · burrowCount (KAN-133). 빈 층은 목록에 없어서 isEmpty 는 늘 false */
const countOf = (n: number) => ({ isEmpty: n === 0, burrowCount: n })

export const mock: ExploreApi = {
  terms: (signal) => mockRead(() => items(TERMS.map(termDto)), { signal }),

  fieldStatuses: (termId, signal) => mockRead(() => {
    guard()
    const term = termOf(termId)
    // 빈 층(땅굴 0)은 목록에서 뺌 (서버와 같음)
    return items(campusesInOrder().flatMap((c) => [...c.floors].sort((a, b) => a - b).map((fl) => ({
      campusFloorId: toDtoId(cfKey(c.campus, fl)), ...countOf(fieldOf(floorObj(term, c.campus, fl)).residents.length),
    }))).filter((x) => x.burrowCount > 0))
  }, { signal }),

  field: (termId, campusFloorId, signal) => mockRead(() => {
    guard()
    const term = termOf(termId)
    const { campus, floor } = campusFloorOf(campusFloorId)
    const f = fieldOf(floorObj(term, campus, floor))
    return { term: termDto(term), campusFloorId: toDtoId(cfKey(campus, floor)), campusName: campus, floor, items: [...f.residents].sort((a, b) => a.seat - b.seat).map(entranceItem) }
  }, { signal, detail: 'CAMPUS_FLOOR' }),

  moveBurrow: (req) => mockWrite(() => {
    // 이미 이번 학기 들판에 있으면 본문도 보지 않고 지금 값 (두 번 불러도 한 번만 옮김)
    if (isNewTermPending()) {
      const { campus, floor } = campusFloorOf(req.campusFloorId)
      moveMyBurrow(campus, floor)
    }
    return { userId: toDtoId(ME_ID), nextStep: 'HOME' as const, entrance: entranceDto(myEntrance()) }
  }),

  regularBurrows: (signal) => mockRead(() => {
    guard()
    // 주인이 탈퇴한 땅굴은 단골에서도 지워짐 → 안 나옴
    return items(getRegulars().filter((id) => rawPerson(id) && locate(id)).map((id) => ({ burrowId: burrowIdOf(id), owner: userDisplay(id), createdAt: toIso(regularSince(id)) })))
  }, { signal, empty: () => items([]) }),
  addRegular: (burrowId) => mockWrite(() => {
    guard()
    const id = ownerOfBurrow(burrowId)
    if (id === ME_ID) throw ownBurrow()
    setRegular(id, true)
    return { isRegular: true }
  }),
  removeRegular: (burrowId) => mockWrite(() => {
    guard()
    setRegular(ownerOfBurrow(burrowId), false)
    return { isRegular: false }
  }),

  dailyRecommendation: (signal) => mockRead(() => { guard(); return dailyDto() }, { signal }),
  drawRecommendation: (req) => mockWrite(() => {
    guard()
    // 오늘 이미 받았으면 본문을 보지 않고 저장된 결과 (조건을 바꿔도 처음 결과)
    if (todaysPicks()) return dailyDto()
    if (!GEN_NUMS.includes(req.generation)) throw invalidInput({ generation: '고를 수 있는 기수가 아닙니다.' })
    const campuses = [...new Set((req.campusIds ?? []).map((c) => toAppId(c)))]
    const known = new Set(campusesInOrder().map((c) => c.campus))
    if (campuses.some((c) => !known.has(c))) throw notFound('CAMPUS', '없는 캠퍼스입니다.')
    const at = req.campusFloorId == null ? null : campusFloorOf(req.campusFloorId)
    if (at && campuses.length && (campuses.length > 1 || campuses[0] !== at.campus)) throw invalidInput({ campusFloorId: '층은 고른 캠퍼스 하나의 층이어야 합니다.' })
    drawRecommendations({ campuses: at ? [at.campus] : campuses, floor: at?.floor ?? null, gen: req.generation })
    return dailyDto()
  }),

  userBurrow: (userId, signal) => mockRead(() => { guard(); return userBurrowDto(toAppId(userId)) }, { signal, detail: 'BURROW' }),
  /** 방문 남기기: 받기만 한다. 목 서버의 내 방문자수는 고정 값이라 세지 않는다 (KAN-141) */
  recordVisit: (burrowId) => mockWrite(() => {
    guard()
    ownerOfBurrow(burrowId)
    return null
  }),

  writeGuestbook: (burrowId, content) => mockWrite(() => {
    guard()
    const text = content.trim()
    if (!text) throw invalidInput({ content: '본문을 입력해 주세요.' })
    if (content.length > GUESTBOOK_MAX) throw invalidInput({ content: `본문은 ${GUESTBOOK_MAX}자를 넘을 수 없습니다.` })
    const ownerId = ownerOfBurrow(burrowId)
    if (ownerId === ME_ID) throw ownBurrow()
    return guestbookEntryDto(addGuestbookEntry(ownerId, ME_ID, content), ownerId)
  }),

  sendChatRequest: (req) => mockWrite(() => {
    guard()
    const message = req.message?.trim() ? req.message : null
    if (message && message.length > CHAT_REQUEST_MAX) throw invalidInput({ message: `인사는 ${CHAT_REQUEST_MAX}자를 넘을 수 없습니다.` })
    const rid = toAppId(req.receiverId)
    if (rid === ME_ID) throw invalidInput({ receiverId: '나에게는 대화를 요청할 수 없습니다.' })
    if (!rawPerson(rid)) throw notFound('USER', '사용자를 찾을 수 없습니다.')
    const res = sendRequest(rid, message ?? '')
    if (!res.ok) {
      const text = { CHAT_ROOM_ALREADY_EXISTS: '이미 대화 중인 사람입니다.', CHAT_REQUEST_ALREADY_SENT: '이미 대화 요청을 보냈습니다.', CHAT_REQUEST_ALREADY_RECEIVED: '상대가 이미 대화 요청을 보냈습니다.' }
      throw conflict(res.why, text[res.why])
    }
    // 서버가 하는 일 7: 내가 거절한 그 사람의 요청이 살아 있으면 새 요청 대신 수락 → 대화방이 바로 열림 (첫 메시지 소식도 보냄)
    if (res.chatRoomId) {
      const room = roomOf(res.chatRoomId)
      room?.messages.forEach((m) => emitMessage(room.id, m))
      return { chatRequestId: null, createdAt: null, expiresAt: null, chatRoomId: toDtoId(res.chatRoomId) }
    }
    const r = sentRequestTo(rid)!
    return { chatRequestId: toDtoId(r.id), createdAt: toIso(r.at), expiresAt: toIso(r.at + REQUEST_TTL_DAYS * 86_400_000), chatRoomId: null }
  }),

}

/**
 * 다른 사람이 하는 일 흉내: authorId 가 내 땅굴(ownerId 기본 나)의 방명록에 글을 씀 → 주인에게 GUESTBOOK_ENTRY_CREATED (명세 09).
 * 쓰기 API(POST /burrows/{burrowId}/guestbook-entries)와 같은 저장소. 개발 서버 콘솔: __digulMock.guestbook.write('yerin', '놀러 왔어요')
 */
export const mockGuestbookActors = {
  write(authorId = 'yerin', text = '땅굴 구경 잘하고 가요!', ownerId = ME_ID) {
    if (authorId === ownerId || !rawPerson(authorId)) return null
    const g = addGuestbookEntry(ownerId, authorId, text)
    notifyMockUser(ownerId, 'GUESTBOOK_ENTRY_CREATED', { actorId: authorId })
    return g.id
  },
}
