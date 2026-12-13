import { useSyncExternalStore } from 'react'
/**
 * 두더지 꾸미기 액세서리 55개 (3D 핸드오프 accessories v1.2 43개 + KAN-145 마이크 = v1.3, + KAN-148 10개 = v1.4, + KAN-149 선물 상자 = v1.5, 규칙은 v1.2 핸드오프 docs/accessories_v1_2.md)
 *   마이크(prop_mic)는 응원봉과 같은 크기 · 쥐는 자리라 숨김 규칙이 응원봉과 같음 (따로 규칙 없음, docs/work/KAN-145.md)
 *   선물 상자(prop_gift_box)는 앞발 위에 얹어 내미는 모양. 숨김 규칙 · 같이 못 끼는 조합 없음 (마이크와 같음, docs/work/KAN-149.md)
 * - 부위 4곳(머리·얼굴·목·손)마다 하나씩, 최대 4개
 * - 같이 못 끼는 조합: 등 리본 + 작은 캐리어, 산타 수염 + 나비넥타이 · 넥타이 · 목걸이 카메라 · 앞치마, 듀렉 + 산타 보따리 (하나를 끼면 다른 하나는 못 고름)
 * - 관심사 연결 없음(v1.2): 55개 모두 처음부터 고를 수 있음. 레벨 잠금도 없음(2026-11-12 제거: Figma 에 없음).
 *   glb 안 userData.interest · interest_catalog 의 accessories 는 안 씀
 * - 아이콘: design/digul_3d_handoff_accessories_v1_2/icons (512px) → 160px WebP (assets/mole-items/). prop_mic는 KAN-145, KAN-148 10개 · KAN-149 선물 상자는 같은 카메라 · 조명 · 배경으로 렌더
 * - id = glb 노드 이름. 3D 착용은 src/three/moleDress.ts
 */
import none from '../assets/mole-items/none.png'

const ICONS = import.meta.glob<string>('../assets/mole-items/*.webp', { eager: true, query: '?url', import: 'default' })
const iconOf = (id: string) => ICONS[`../assets/mole-items/${id}.webp`] ?? none

export type MolePart = '머리' | '얼굴' | '목' | '손'
export const MOLE_PARTS: { part: MolePart; socket: string }[] = [
  { part: '머리', socket: 'socket_head' },
  { part: '얼굴', socket: 'socket_face' },
  { part: '목', socket: 'socket_neck' },
  { part: '손', socket: 'socket_hand_R' },
]
export const MAX_WORN = 4

export interface MoleItem {
  id: string
  name: string
  part: MolePart
  icon: string
}

type Row = [id: string, name: string, part: MolePart]
const ROWS: Row[] = [
  // 머리 21
  ['hat_beret', '베레모', '머리'],
  ['hat_beanie', '비니', '머리'],
  ['hat_straw', '밀짚모자', '머리'],
  ['hair_tuft', '삐죽 머리털', '머리'],
  ['hair_thin_1', '얇은 한 가닥', '머리'],
  ['hat_party', '고깔모자', '머리'],
  ['hat_flower_pin', '꽃 핀', '머리'],
  ['hair_curl', '곱슬 앞머리', '머리'],
  ['hair_ponytail', '꽁지머리', '머리'],
  ['hair_ribbon', '리본 머리핀', '머리'],
  ['hair_thin_2', '얇은 두 가닥', '머리'],
  ['hat_crown', '작은 왕관', '머리'],
  ['hair_thin_3', '얇은 세 가닥', '머리'],
  ['hat_tiara', '하트 티아라', '머리'],
  ['headphones', '헤드폰', '머리'],
  ['headband_sport', '땀 밴드', '머리'],
  ['hat_chef', '요리사 모자', '머리'],
  ['hat_sprout', '새싹', '머리'],
  ['hat_mortarboard', '학사모', '머리'],
  ['hat_santa', '산타 모자', '머리'], // KAN-148
  ['hat_durag', '듀렉', '머리'],
  // 얼굴 10
  ['glasses_round', '동그란 안경', '얼굴'],
  ['glasses_sun', '선글라스', '얼굴'],
  ['glasses_heart', '하트 안경', '얼굴'],
  ['bandage', '볼 반창고', '얼굴'],
  ['glasses_star', '별 안경', '얼굴'],
  ['glasses_3d', '3D 안경', '얼굴'],
  ['beard_santa', '산타 수염', '얼굴'], // KAN-148
  ['goggles_swim', '물안경', '얼굴'],
  ['glasses_cool', '멋있는 선글라스', '얼굴'],
  ['paint_smudge', '물감 자국', '얼굴'],
  // 목 9
  ['scarf_stripe', '줄무늬 목도리', '목'],
  ['bowtie', '나비넥타이', '목'],
  ['scarf_knit', '니트 목도리', '목'],
  ['ribbon_back', '등 리본', '목'],
  ['camera_neck', '목걸이 카메라', '목'],
  ['chain_bustdown', '버스트다운 체인', '목'], // KAN-148
  ['tie', '넥타이', '목'],
  ['apron', '앞치마', '목'],
  ['back_santa_sack', '산타 보따리', '목'], // 등에 멤 (#171 리뷰에서 손 → 목)
  // 손 15
  ['prop_flower', '꽃 한 송이', '손'],
  ['prop_cup', '커피잔', '손'],
  ['prop_balloon', '풍선', '손'],
  ['prop_candy_star', '별 막대 사탕', '손'],
  ['prop_candy_heart', '하트 막대 사탕', '손'],
  ['prop_balloon_star', '별 풍선', '손'],
  ['prop_balloon_heart', '하트 풍선', '손'],
  ['prop_wand_heart', '하트 요술봉', '손'],
  ['prop_book', '작은 책', '손'],
  ['prop_gamepad', '게임패드', '손'],
  ['prop_palette', '물감 팔레트', '손'],
  ['prop_suitcase', '작은 캐리어', '손'],
  ['prop_lightstick', '응원봉', '손'],
  ['prop_mic', '마이크', '손'],
  ['prop_gift_box', '선물 상자', '손'], // KAN-149
]

export const MOLE_ITEMS: MoleItem[] = ROWS.map(([id, name, part]) => ({ id, name, part, icon: iconOf(id) }))
export const NONE_ICON = none
export const itemOf = (id: string) => MOLE_ITEMS.find((x) => x.id === id)
export const partTotal = (part: MolePart) => MOLE_ITEMS.filter((x) => x.part === part).length

/**
 * 같이 못 끼는 조합
 * - 등 리본 + 작은 캐리어: 리본 꼬리가 캐리어를 뚫음
 * - 산타 수염 + 나비넥타이 · 넥타이 · 목걸이 카메라 · 앞치마: 서 있을 때부터 수염이 목 장식을 덮고 겹침 (KAN-148)
 * - 듀렉 + 산타 보따리: 듀렉 끈이 등의 자루 속으로 들어감 (KAN-148)
 */
export const BLOCKED_PAIRS: [string, string][] = [
  ['ribbon_back', 'prop_suitcase'],
  ['beard_santa', 'bowtie'],
  ['beard_santa', 'tie'],
  ['beard_santa', 'camera_neck'],
  ['beard_santa', 'apron'],
  ['hat_durag', 'back_santa_sack'],
]
export const blockedBy = (id: string, worn: string[]) =>
  BLOCKED_PAIRS.map(([a, b]) => (a === id ? b : b === id ? a : null)).find((x) => x && worn.includes(x)) ?? null

/** 랜덤으로 꾸미기: 부위마다 하나씩, 같이 못 끼는 조합은 뺌 (온보딩 1 · 꾸미기 모드 공용, KAN-153) */
export function randomWorn(rand: () => number = Math.random): string[] {
  const out: string[] = []
  for (const { part } of MOLE_PARTS) {
    const l = MOLE_ITEMS.filter((i) => i.part === part && !blockedBy(i.id, out))
    if (l.length) out.push(l[Math.floor(rand() * l.length)].id)
  }
  return out.slice(0, MAX_WORN)
}

/** 부위별 착용 (없으면 null) */
export function wornByPart(worn: string[]) {
  const by: Record<MolePart, string | null> = { 머리: null, 얼굴: null, 목: null, 손: null }
  for (const id of worn) { const x = itemOf(id); if (x) by[x.part] = id }
  return by
}

/**
 * 동작 중 손 소품을 보일지 (accessories.md 2-2 숨김 규칙)
 * 인사·커피는 항상 숨김, 엉덩이 씰룩·굴 들어가기는 막대 사탕 + 니트 목도리일 때만 숨김
 */
export function handVisible(clipName: string, worn: string[]) {
  const by = wornByPart(worn)
  if (!by.손) return false
  if (clipName === 'mole_greet' || clipName === 'mole_drink') return false
  if ((clipName === 'mole_butt_wiggle' || clipName === 'mole_burrow_enter') && by.목 === 'scarf_knit' && (by.손 === 'prop_candy_star' || by.손 === 'prop_candy_heart')) return false
  return true
}

/** Figma 예시와 같은 기본 착용: 베레모 + 물감 팔레트 */
export const DEFAULT_WORN = ['hat_beret', 'prop_palette']

/*
 * 내 두더지가 지금 낀 것 (백엔드가 없어서 화면끼리 나누는 작은 저장소).
 * 내 땅굴에서 꾸미기를 저장하면 바뀌고, 탐색하기 밭의 두더지도 같은 것을 낌. 새로고침해도 이 탭 안에서는 유지 (sessionStorage).
 */
const WORN_KEY = 'digul.myWorn'
let myWorn: string[] | null = null
export function getMyWorn(): string[] {
  if (myWorn) return myWorn
  try { const v = JSON.parse(sessionStorage.getItem(WORN_KEY) ?? 'null'); if (Array.isArray(v)) return (myWorn = v.filter((x) => typeof x === 'string')) } catch { /* 저장소를 못 쓰면 기본값 */ }
  return (myWorn = DEFAULT_WORN)
}
const wornListeners = new Set<() => void>()
export function setMyWorn(ids: string[]) {
  myWorn = ids
  try { sessionStorage.setItem(WORN_KEY, JSON.stringify(ids)) } catch { /* 무시 */ }
  wornListeners.forEach((f) => f())
}
/** 로그아웃 · 탈퇴 뒤 (lib/signOut afterSignOut): 같은 탭에서 다음 사람이 앞 계정의 모습을 보지 않게 (KAN-123) */
export function resetMyWorn() {
  myWorn = null
  try { sessionStorage.removeItem(WORN_KEY) } catch { /* 무시 */ }
  wornListeners.forEach((f) => f())
}
/** 화면용: 내 두더지 모습. 실제 모드에서 GET /me/burrow(MyWornSync)가 늦게 와도 받은 값으로 다시 그림 (KAN-123) */
export function useMyWorn(): string[] {
  return useSyncExternalStore((f) => { wornListeners.add(f); return () => { wornListeners.delete(f) } }, getMyWorn, getMyWorn)
}
