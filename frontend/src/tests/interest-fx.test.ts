/**
 * 관심사 이펙트 데이터 (data/interestFx.ts) · 켜고 끄기 (lib/fxLab.ts). docs/interest-effects.md
 * 2026-11-18 관심사 확정본(대분류 12 · 소분류 90)으로 예시를 옮김 (docs/interest-tags-2026-11-18.md), v3.9(소분류 199, KAN-77)에서 이름만 새 이름으로:
 * 가장 드문 것 = 탐조 60명(목, v3.9. 예전 기타언어 70명 · 운석수집 30명), 예린의 드문 관심사 = 차 190명(예전 다도)
 */
import { describe, expect, it } from 'vitest'
import { holeFxOf, leadOf, peopleCount, rarestOf, rarityOf, rarityRank, sharedSubs, subsOfCat, SUB_TOTAL } from '../data/interestFx'
import { FX_DEFS, fxOn } from '../lib/fxLab'
import { USERS } from '../data/mock'
import { allCurrentFloors, fieldOf } from '../data/field'

describe('인원수 · 드문 정도', () => {
  it('목 인원수를 이름·id 로 찾음', () => {
    expect(peopleCount('탐조')).toBe(60)
    expect(peopleCount('birdwatching')).toBe(60)
    expect(peopleCount('기타언어')).toBeNull() // v3.9 에서 숨김
    expect(peopleCount('없는 관심사')).toBeNull()
  })
  it('드문 순서: 탐조가 199개 중 가장 드묾', () => {
    expect(SUB_TOTAL).toBe(199)
    expect(rarityRank('탐조')).toBe(1)
    expect(rarityRank('영화')).toBe(SUB_TOTAL) // 3,400명으로 가장 흔함
  })
  it('100명 미만 아주 드묾 · 250명 미만 드묾 · 700명 미만 흔치 않음', () => {
    expect(rarityOf(30)).toBe('legend')
    expect(rarityOf(190)).toBe('rare')
    expect(rarityOf(690)).toBe('uncommon')
    expect(rarityOf(700)).toBeNull()
    expect(rarityOf(null)).toBeNull()
  })
  it('방에서 가장 드문 관심사: 예린은 차(190명)', () => {
    expect(rarestOf(USERS.yerin.interests)).toEqual({ id: 'tea', count: 190, rarity: 'rare' })
    expect(rarestOf(['고양이', '강아지'])).toBeNull()
  })
})

describe('겹치는 관심사 · 대표 관심사', () => {
  it('예린과 나: 캠핑/글램핑 · 드로잉 · 플레이스테이션 (예린이 고른 순서)', () => {
    expect(sharedSubs(USERS.yerin.interests, USERS.me.interests)).toEqual(['camping', 'drawing_painting', 'console_game'])
  })
  it('대표 관심사 = 맨 앞', () => {
    expect(leadOf(['드로잉', '캠핑/글램핑'])).toEqual({ sub: 'drawing_painting', cat: 'art_craft' })
    expect(leadOf([])).toBeNull()
  })
  it('대분류 안에서 고른 것', () => {
    expect(subsOfCat(USERS.me.interests, 'music_dance')).toEqual(['jpop_ost', 'piano_keys'])
  })
})

describe('탐색 들판 구멍 정보 (holeFxOf)', () => {
  it('아이콘은 겹치는 것 → 가장 드문 것 → 고른 순서, 최대 3개', () => {
    const h = holeFxOf(5, { nickname: '도토리', interests: ['고양이', '탐조', '캠핑/글램핑', '보드게임', '헬스'], online: true }, false, ['캠핑/글램핑'])!
    expect(h.icons).toEqual(['camping', 'birdwatching', 'cat'])
    expect(h.more).toBe(2)
    expect(h.shared).toBe(1)
    expect(h.rarity).toBe('legend')
    expect(h.cat).toBe('pet_plant')
    expect(h.name).toBe('도토리')
  })
  it('내 땅굴은 겹침 0 · 흔치 않음(700명 미만)은 들판에서 반짝이지 않음', () => {
    const h = holeFxOf(13, { interests: ['캠핑/글램핑', '시'] }, true, ['캠핑/글램핑'])!
    expect(h.shared).toBe(0)
    expect(h.rarity).toBeNull()
    expect(h.name).toBe('내 땅굴')
  })
  it('관심사가 없으면 null', () => {
    expect(holeFxOf(1, { interests: [] }, false, [])).toBeNull()
  })
  it('목 데이터: 들판 사람 관심사는 인원수 비례 → 아주 드문 관심사(100명 미만)를 가진 사람은 소수', () => {
    const users = allCurrentFloors().flatMap((f) => fieldOf(f).residents).filter((r) => !r.mine).map((r) => r.user)
    const legend = users.filter((u) => holeFxOf(0, u, false, [])?.rarity === 'legend').length
    expect(users.length).toBeGreaterThan(100)
    expect(legend / users.length).toBeLessThan(0.15)
  })
})

describe('남긴 이펙트 (lib/fxLab, hotfix-v1 12)', () => {
  it('땅굴 5개 · 들판 4개만 있고 모두 늘 켜짐 (켜고 끄는 기능 없음)', () => {
    expect(FX_DEFS.filter((d) => d.area === 'room').map((d) => d.id).sort()).toEqual(['r_card', 'r_greet', 'r_poke', 'r_rollcall', 'r_shared'])
    expect(FX_DEFS.filter((d) => d.area === 'field').map((d) => d.id).sort()).toEqual(['f_bubble', 'f_expand', 'f_minimap', 'f_shared'])
    for (const d of FX_DEFS) expect(fxOn(d.id), d.id).toBe(true)
  })
})

/* ---------- 2차 (2026-11-17 저녁) ---------- */
import { RARITY, isRareCount, isOnboardingRare, rarityOf as rarityOf2 } from '../data/rarity'
import { RARE_MAX as MATCH_RARE_MAX, isRare as matchIsRare } from '../screens/burrow/explore-designs/match'
import { closeSeatsOf, greetLine, greetTopicsOf, rollcallOf, rollcallText } from '../data/interestFx'

describe('드문 기준 한 곳 (data/rarity.ts)', () => {
  it('이펙트 · 탐색 시안 B~D 가 같은 250명 기준', () => {
    expect(MATCH_RARE_MAX).toBe(RARITY.rare)
    expect(matchIsRare('차')).toBe(true) // 190명
    expect(matchIsRare('물고기')).toBe(false) // 380명: 예전 400명 기준에선 드묾 → 이제 아님
    expect(isRareCount(249)).toBe(true); expect(isRareCount(250)).toBe(false); expect(isRareCount(null)).toBe(false)
    expect(rarityOf2(99)).toBe('legend'); expect(rarityOf2(699)).toBe('uncommon')
  })
  it('온보딩 "통하는 취향"은 명세대로 SSAFY 규모 5명 이하(전국 목 숫자 550명 미만)', () => {
    expect(isOnboardingRare(540)).toBe(true)
    expect(isOnboardingRare(560)).toBe(false)
  })
})

describe('땅굴: 입장 이름표 · 인사', () => {
  it('입장 이름표: 대분류마다 하나, 겹치는 것이 있는 대분류 먼저', () => {
    const g = rollcallOf(USERS.yerin.interests, USERS.me.interests)
    expect(g.map((x) => x.cat).slice(0, 3).sort()).toEqual(['art_craft', 'game', 'outdoor'])
    expect(g.find((x) => x.cat === 'food')).toMatchObject({ subs: ['baking_dessert', 'tea'], shared: 0 })
    expect(rollcallText({ cat: 'music_dance', subs: ['jpop_ost', 'piano_keys', 'jazz_classical'], shared: 0 })).toBe('음악·댄스 · J-POP, 피아노 외 1')
  })
  it('인사: 겹치면 겹치는 것(최대 3), 없으면 집주인의 가장 드문 것', () => {
    const a = greetTopicsOf(USERS.yerin.interests, USERS.me.interests)
    expect(a).toEqual({ subs: ['camping', 'drawing_painting', 'console_game'], shared: true })
    expect(greetLine(a)).toBe('“캠핑/글램핑” 이야기 해 볼까요?')
    const b = greetTopicsOf(['고양이', '탐조'], ['캠핑/글램핑'])
    expect(b).toEqual({ subs: ['birdwatching'], shared: false })
    expect(greetLine(b)).toContain('궁금하다고')
  })
})

describe('들판: 잘 맞는 이웃 (겹치는 관심사 고리)', () => {
  it('잘 맞는 이웃: 이 들판 위쪽 1/4 (최소 3곳)만 → 인기 관심사 하나 겹친 것으로 모든 구멍에 고리가 뜨지 않음', () => {
    const f = fieldOf(allCurrentFloors()[0])
    const close = closeSeatsOf(f.residents, USERS.me.interests)
    const anyShared = f.residents.filter((r) => !r.mine && sharedSubs(r.user.interests, USERS.me.interests).length > 0).length
    expect(close.size).toBeGreaterThanOrEqual(Math.min(3, anyShared))
    expect(close.size).toBeLessThan(Math.max(4, anyShared))
    const r = closeSeatsOf([{ seat: 1, user: { interests: ['캠핑/글램핑'] } }, { seat: 2, user: { interests: ['차'] } }, { seat: 3, user: { interests: [] } }], ['캠핑/글램핑'])
    expect([...r]).toEqual([1])
  })
})
