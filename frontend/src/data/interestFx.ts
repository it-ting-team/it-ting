/**
 * 관심사 이펙트 데이터 (docs/interest-effects.md, 2026-11-17)
 * three.js 없이 계산만 함 → 땅굴 이펙트(three/interestFx/roomFx.ts)·탐색 들판 이펙트(fieldFx.ts)·테스트가 같이 씀.
 * - 카테고리마다 이펙트 색 (관심사 칩 톤과 같은 계열이되 3D 위에서 잘 보이게 채도를 올림)
 * - 같은 관심사를 고른 사람 수 = 서버 GET /interest-categories 의 userCount (setInterestCounts 로 받아 둠, KAN-123).
 *   예전에는 data/mock.ts 의 목 인원수를 실제 모드에서도 써서 "고른 사람 3,000명" 같은 가짜 숫자가 나왔음
 * - 드문 정도(rarity)는 재지 않음 (KAN-123, 사용자 결정 2026-12-10)
 * - 탐색 들판 구멍마다 보일 것: 대표 관심사(맨 앞) · 펼칠 아이콘 3개(겹치는 것 → 고른 순서) · 겹치는 수 · 접속 중
 */
import type { Category } from './types'
import { INTEREST_CATS, interestCatOf, subOf, subsIn, toSubIds } from './interests'

/**
 * 대분류 이펙트 색 (말풍선 테두리·아이콘·입자·빛줄기). 2026-11-18 확정본 12개.
 * 예전 색을 이어 쓴 것: 음악·댄스(음악) · 사진·영상(사진) · 게임 · 미술·수공예(공예) · 책·글 · 음식·음료(차·커피) · 아웃도어 ·
 * 외국어·자기계발(예전 우주·과학의 남색) · 덕질·수집(예전 반려동물의 분홍) · 반려동물·식물(예전 자연의 초록).
 * 새로: 스포츠 진홍 · 문화생활 자주 (빨강 계열이 셋이라 붉은 쪽·보라 쪽으로 벌림)
 */
export const FX_COLORS: Record<string, string> = {
  food: '#A8693F', sports: '#D23C54', culture: '#B5509E', game: '#3E8EDE', music_dance: '#9C6FD6', outdoor: '#E8902B',
  language_selfdev: '#5B6CE0', book: '#B98A3E', photo_video: '#33A3A4', art_craft: '#E8705A', fandom_collect: '#E57AA6', pet_plant: '#5FAE45',
}
export const fxColor = (cat: string | null | undefined) => (cat && FX_COLORS[cat]) || '#C8643A'

/**
 * 대분류 → 땅굴 입자 모양 (three/interestFx/roomFx.ts 가 그림, 2026-11-18 확정본 12개).
 * 예전 모양을 이어 쓴 것: 음표(음악·댄스) · 플래시(사진·영상) · 잎(반려동물·식물, 반려동물 용품을 고르면 동물이 발자국도) · 픽셀(게임) ·
 * 물감(미술·수공예) · 종이(책·글) · 김(음식·음료) · 불티(아웃도어) · 팝콘(문화생활).
 * 새로: 통통 튀는 공(스포츠) · 말풍선(외국어·자기계발) · 반짝 별(덕질·수집). 예전 우주·과학의 별 반짝은 없어짐
 */
export const FX_STYLE: Record<string, string> = {
  food: 'steam', sports: 'ball', culture: 'popcorn', game: 'pixel', music_dance: 'note', outdoor: 'ember',
  language_selfdev: 'talk', book: 'page', photo_video: 'flash', art_craft: 'paint', fandom_collect: 'star5', pet_plant: 'leaf',
}

/** 세부 관심사 id → 같은 관심사를 고른 사람 수 (서버 값). 관심사 목록을 받기 전에는 비어 있음 */
let COUNT = new Map<string, number>()

/** 받은 관심사 목록(api/onboarding useInterestCatalog 의 categories, tags[].count = userCount)의 인원수를 받아 둔다 */
export function setInterestCounts(categories: readonly Category[]) {
  COUNT = new Map(categories.flatMap((c) => c.tags.map((t) => [t.id, t.count] as const)))
}

/** 같은 관심사를 고른 사람 수 (세부 관심사 id 또는 이름). 관심사 목록을 받기 전이거나 모르면 null */
export const peopleCount = (sub: string): number | null => COUNT.get(subOf(sub)?.id ?? '') ?? null

/** 겹치는 세부 관심사 id (owner 가 고른 순서) */
export function sharedSubs(owner: string[], mine: string[]): string[] {
  const m = new Set(toSubIds(mine))
  return toSubIds(owner).filter((id) => m.has(id))
}

/** 대표 관심사 = 맨 앞에 고른 것 (땅굴 무드와 같은 규칙, data/myBurrow leadCategory) */
export function leadOf(list: string[]): { sub: string; cat: string } | null {
  const id = toSubIds(list)[0]
  const s = id ? subOf(id) : undefined
  return s ? { sub: s.id, cat: s.category } : null
}

export const catName = (cat: string) => interestCatOf(cat)?.name_ko ?? cat
export const subName = (sub: string) => subOf(sub)?.name_ko ?? sub
export const catOfSub = (sub: string) => subOf(sub)?.category ?? null
/** 반려동물 용품처럼 짝 동물이 있는 소분류 (동물이 발자국을 내므로 용품은 입자 없음) */
export const hasPet = (sub: string | null | undefined) => !!(sub && subOf(sub)?.pet)
/** 카테고리 가구 중 주 가구 (이펙트 입자를 내는 가구) */
export const mainFurnitureOf = (cat: string) => INTEREST_CATS.find((c) => c.id === cat)?.furniture[0] ?? null

/** 그 카테고리에서 이 사람이 고른 세부 관심사 (고른 순서) */
export const subsOfCat = (list: string[], cat: string) => {
  const inCat = new Set(subsIn(cat).map((s) => s.id))
  return toSubIds(list).filter((id) => inCat.has(id))
}

/** 탐색 들판 구멍 하나에 보일 이펙트 정보 */
export interface HoleFx {
  seat: number
  /** 땅굴 주인 닉네임 (화면 밖 이웃 이정표) */
  name: string
  /** 대표 카테고리 (말풍선·연기 색) */
  cat: string
  /** 펼쳤을 때 아이콘 (세부 관심사 id, 최대 3개): 겹치는 것 → 고른 순서 */
  icons: string[]
  /** 아이콘 밖으로 남은 관심사 수 */
  more: number
  /** 나와 겹치는 관심사 수 (내 땅굴이면 0) */
  shared: number
  /** 겹치는 세부 관심사 id */
  sharedIds: string[]
  online: boolean
  mine: boolean
  /** 잘 맞는 정도 = 겹치는 관심사 수 (서버 isShared). 잘 맞는 이웃 신호(f_radar) */
  score: number
  /** 이 사람의 세부 관심사 id 전부 (관심사 등불) */
  subs: string[]
  /** 이 들판에서 나와 잘 맞는 쪽 (closeSeatsOf, 겹치는 관심사 고리·미니맵 ♥). holeFxOf 는 false, 들판 단위로 채움 */
  close: boolean
}

export function holeFxOf(seat: number, user: { interests: string[]; online?: boolean; nickname?: string }, mine: boolean, myInterests: string[]): HoleFx | null {
  const ids = toSubIds(user.interests)
  const lead = leadOf(ids)
  if (!lead) return null
  const sharedIds = mine ? [] : sharedSubs(ids, myInterests)
  const icons: string[] = []
  const add = (id: string | null | undefined) => { if (id && !icons.includes(id) && icons.length < 3) icons.push(id) }
  sharedIds.forEach(add)
  ids.forEach(add)
  return {
    seat, name: mine ? '내 땅굴' : user.nickname ?? '', cat: lead.cat, icons, more: Math.max(0, ids.length - icons.length), shared: sharedIds.length, sharedIds,
    online: !!user.online, mine, score: sharedIds.length, subs: ids, close: false,
  }
}

/**
 * 들판에서 "나와 잘 맞는" 자리 (2차). 예전에는 겹치는 관심사가 1개만 있어도 고리·♥ 를 띄웠는데,
 * 인기 관심사를 고른 사람은 들판 거의 모두와 1개쯤 겹쳐서 고리·♥ 가 모든 구멍에 떠 정보가 없었음.
 * → 겹치는 관심사 수가 이 들판에서 위쪽 1/4 (최소 3곳)인 자리만. 같은 수면 자리 번호가 앞인 쪽 (예전 목 인원수 가중치는 KAN-123 에서 뺌:
 *   정수라 같은 수가 많아, 같은 수를 모두 넣으면 겹치는 것 1개인 구멍 모두에 고리가 다시 뜸)
 */
export const CLOSE_TOP = 0.25
export function closeSeatsOf(residents: { seat: number; user: { interests: string[] }; mine?: boolean; shared?: string[] }[], myInterests: string[]): Set<number> {
  // 잘 맞는 정도 = 겹치는 관심사 수. 실제 모드는 서버가 준 겹침(isShared → shared), 없으면 내 관심사와 견줌
  const scored = residents.filter((r) => !r.mine).map((r) => ({ seat: r.seat, score: (r.shared ?? sharedSubs(r.user.interests, myInterests)).length })).filter((x) => x.score > 0)
  scored.sort((a, b) => b.score - a.score || a.seat - b.seat)
  const k = Math.min(scored.length, Math.max(3, Math.ceil((residents.length - 1) * CLOSE_TOP)))
  return new Set(scored.slice(0, k).map((x) => x.seat))
}

/* ---------- 2차 (2026-11-17 저녁) ---------- */

/** 입장 이름표 (r_rollcall): 카테고리마다 하나 (가구가 카테고리 단위라). 겹치는 것이 있는 카테고리 먼저 */
export interface RollcallGroup { cat: string; subs: string[]; shared: number }
export function rollcallOf(owner: string[], viewer?: string[]): RollcallGroup[] {
  const ids = toSubIds(owner)
  const shared = new Set(viewer ? sharedSubs(ids, viewer) : [])
  const groups: RollcallGroup[] = []
  for (const id of ids) {
    const cat = catOfSub(id)
    if (!cat) continue
    let g = groups.find((x) => x.cat === cat)
    if (!g) { g = { cat, subs: [], shared: 0 }; groups.push(g) }
    g.subs.push(id)
    if (shared.has(id)) g.shared++
  }
  return groups.sort((a, b) => b.shared - a.shared)
}
/** 이름표 글자: "음악 · 시티팝, 피아노" (세부 관심사 3개 넘으면 "외 N") */
export function rollcallText(g: RollcallGroup): string {
  const names = g.subs.slice(0, 2).map(subName)
  return `${catName(g.cat)} · ${names.join(', ')}${g.subs.length > 2 ? ` 외 ${g.subs.length - 2}` : ''}`
}

/** 인사하면 퐁 (r_greet): 겹치는 관심사(최대 3개) → 없으면 집주인의 대표(맨 앞) 관심사 */
export function greetTopicsOf(owner: string[], viewer: string[]): { subs: string[]; shared: boolean } {
  const sh = sharedSubs(owner, viewer)
  if (sh.length) return { subs: sh.slice(0, 3), shared: true }
  const r = toSubIds(owner)[0]
  return { subs: r ? [r] : [], shared: false }
}
export function greetLine(t: { subs: string[]; shared: boolean }): string {
  if (!t.subs.length) return ''
  const first = subName(t.subs[0])
  return t.shared ? `“${first}” 이야기 해 볼까요?` : `“${first}”가 궁금하다고 말해 볼까요?`
}
