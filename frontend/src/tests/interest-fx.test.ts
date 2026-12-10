/**
 * 관심사 이펙트 데이터 (data/interestFx.ts) · 켜고 끄기 (lib/fxLab.ts). docs/interest-effects.md
 * KAN-123: 고른 사람 수는 서버 userCount(setInterestCounts 로 받아 둠), 드문 정도(rarity)는 재지 않음
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { holeFxOf, leadOf, peopleCount, setInterestCounts, sharedSubs, subsOfCat } from '../data/interestFx'
import { FX_DEFS, fxOn } from '../lib/fxLab'
import { USERS } from '../data/mock'
import { allCurrentFloors, fieldOf } from '../data/field'
import type { Category } from '../data/types'

const catalog = (tags: { id: string; count: number }[]): Category[] => [{ id: 'outdoor', name: '아웃도어', emoji: '•', tone: 'sand', tags: tags.map((t) => ({ ...t, name: t.id })) }]

describe('고른 사람 수 (서버 userCount, KAN-123)', () => {
  beforeEach(() => setInterestCounts([]))
  it('관심사 목록을 받기 전에는 모름(null) — 목 인원수를 쓰지 않음', () => {
    expect(peopleCount('캠핑/글램핑')).toBeNull()
    expect(peopleCount('탐조')).toBeNull()
  })
  it('받은 목록의 userCount 를 이름 · id 로 찾음', () => {
    setInterestCounts(catalog([{ id: 'camping', count: 7 }, { id: 'birdwatching', count: 0 }]))
    expect(peopleCount('캠핑/글램핑')).toBe(7)
    expect(peopleCount('camping')).toBe(7)
    expect(peopleCount('탐조')).toBe(0)
    expect(peopleCount('고양이')).toBeNull() // 목록에 없음
    expect(peopleCount('없는 관심사')).toBeNull()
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
  it('아이콘은 겹치는 것 → 고른 순서, 최대 3개 (드문 것을 끼우지 않음)', () => {
    const h = holeFxOf(5, { nickname: '도토리', interests: ['고양이', '탐조', '캠핑/글램핑', '보드게임', '헬스'], online: true }, false, ['캠핑/글램핑'])!
    expect(h.icons).toEqual(['camping', 'cat', 'birdwatching'])
    expect(h.more).toBe(2)
    expect(h.shared).toBe(1)
    expect(h.score).toBe(1)
    expect(h.cat).toBe('pet_plant')
    expect(h.name).toBe('도토리')
  })
  it('내 땅굴은 겹침 0', () => {
    const h = holeFxOf(13, { interests: ['캠핑/글램핑', '시'] }, true, ['캠핑/글램핑'])!
    expect(h.shared).toBe(0)
    expect(h.name).toBe('내 땅굴')
  })
  it('관심사가 없으면 null', () => {
    expect(holeFxOf(1, { interests: [] }, false, [])).toBeNull()
  })
})

describe('남긴 이펙트 (lib/fxLab, hotfix-v1 12 · KAN-121)', () => {
  it('땅굴 4개 · 들판 4개만 있고 모두 늘 켜짐 (켜고 끄는 기능 없음)', () => {
    expect(FX_DEFS.filter((d) => d.area === 'room').map((d) => d.id).sort()).toEqual(['r_card', 'r_greet', 'r_poke', 'r_rollcall'])
    expect(FX_DEFS.filter((d) => d.area === 'field').map((d) => d.id).sort()).toEqual(['f_bubble', 'f_expand', 'f_minimap', 'f_shared'])
    for (const d of FX_DEFS) expect(fxOn(d.id), d.id).toBe(true)
  })
})

/* ---------- 2차 (2026-11-17 저녁) ---------- */
import { closeSeatsOf, greetLine, greetTopicsOf, rollcallOf, rollcallText } from '../data/interestFx'

describe('땅굴: 입장 이름표 · 인사', () => {
  it('입장 이름표: 대분류마다 하나, 겹치는 것이 있는 대분류 먼저', () => {
    const g = rollcallOf(USERS.yerin.interests, USERS.me.interests)
    expect(g.map((x) => x.cat).slice(0, 3).sort()).toEqual(['art_craft', 'game', 'outdoor'])
    expect(g.find((x) => x.cat === 'food')).toMatchObject({ subs: ['baking_dessert', 'tea'], shared: 0 })
    expect(rollcallText({ cat: 'music_dance', subs: ['jpop_ost', 'piano_keys', 'jazz_classical'], shared: 0 })).toBe('음악·댄스 · J-POP, 피아노 외 1')
  })
  it('인사: 겹치면 겹치는 것(최대 3), 없으면 집주인의 대표(맨 앞) 관심사', () => {
    const a = greetTopicsOf(USERS.yerin.interests, USERS.me.interests)
    expect(a).toEqual({ subs: ['camping', 'drawing_painting', 'console_game'], shared: true })
    expect(greetLine(a)).toBe('“캠핑/글램핑” 이야기 해 볼까요?')
    const b = greetTopicsOf(['고양이', '탐조'], ['캠핑/글램핑'])
    expect(b).toEqual({ subs: ['cat'], shared: false })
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
  it('실제 모드: 서버가 준 겹침(shared)의 수로 고름 — 겹치는 수가 많은 쪽이 잘 맞음', () => {
    const r = closeSeatsOf([
      { seat: 1, user: { interests: ['캠핑/글램핑', '차', '탐조'] }, shared: ['캠핑/글램핑', '차'] },
      { seat: 2, user: { interests: ['캠핑/글램핑'] }, shared: ['캠핑/글램핑'] },
      { seat: 3, user: { interests: ['고양이'] }, shared: [] },
      { seat: 4, user: { interests: ['헬스', '탐조', '차'] }, shared: ['헬스', '탐조', '차'] },
      { seat: 5, user: { interests: ['보드게임'] }, shared: ['보드게임'] },
    ], [])
    expect([...r].sort()).toEqual([1, 2, 4]) // 최소 3곳: 겹침 3(4번) · 2(1번) · 1 중 자리 번호가 앞인 2번
  })
})
