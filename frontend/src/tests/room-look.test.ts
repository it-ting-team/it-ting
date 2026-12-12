/**
 * 땅굴 방 모습 한 곳 (data/roomLook.ts) — 2026-11-18 1단계 "벽지 문제" (docs/room-diversity-2-2026-11-18.md)
 * 근거
 * - 00 공통 5 · F3 3a-3: 땅굴 무드 = 대표 관심사(맨 앞)의 대분류. 온보딩 문구 "맨 앞 관심사가 땅굴 분위기를 정해요"
 * - spec-design-gaps G-31: 내가 보는 내 방과 남이 보는 내 방이 달랐음 (남이 볼 때만 예전 가중치 규칙)
 * - API v1 (2026-11-22): GET /users/{userId}/burrow 는 가구 · 색을 주지 않음 (04 "가구와 땅굴 무드"). 방문자 뷰는 관심사로 계산
 * - KAN-161 (2026-12-12): 주인이 꾸미기 모드에서 직접 고른 벽지만 서버가 저장하고 준다 (GET /me/burrow · GET /users/{userId}/burrow 의 wallpaper).
 *   고른 벽지가 있으면 그 벽지(내 땅굴 · 방문자 뷰 같음), 대표 관심사를 바꿔도 그대로, "자동"으로 되돌리면 다시 대표 관심사를 따름.
 *   고른 벽지는 견본 색 그대로 보임 (벽 색 덮어쓰기, data/roomLook PICKED_WALL_KEEPS_OWN_COLOR)
 * 목 저장소(sessionStorage · 메모리)를 시험마다 새로 쓰려고 모듈을 다시 불러옴
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type * as LookMod from '../data/roomLook'
import type * as MyMod from '../data/myBurrow'
import type * as MapMod from '../api/explore/mappers'
import type * as BurrowsMod from '../api/explore/mock'
import type * as MyBurrowMockMod from '../api/burrow/mock'
import type * as MyBurrowMapMod from '../api/burrow/mappers'
import type * as InterestsMod from '../data/interests'
import type * as IdsMod from '../api/common/ids'
import { INTEREST_SUBS } from '../data/interests'
import { WALLPAPERS, wallpaperForCategory } from '../data/wallpapers'
import { ME_ID, USERS } from '../data/mock'

let L: typeof LookMod, M: typeof MyMod, P: typeof MapMod, B: typeof BurrowsMod, I: typeof InterestsMod, D: typeof IdsMod
let K: typeof MyBurrowMockMod, KM: typeof MyBurrowMapMod

beforeEach(async () => {
  sessionStorage.clear()
  sessionStorage.setItem('digul.api.knobs', 'fast')
  vi.resetModules()
  I = await import('../data/interests')
  L = await import('../data/roomLook')
  M = await import('../data/myBurrow')
  P = await import('../api/explore/mappers')
  B = await import('../api/explore/mock')
  D = await import('../api/common/ids')
  K = await import('../api/burrow/mock')
  KM = await import('../api/burrow/mappers')
})

const subsOf = (cat: string) => INTEREST_SUBS.filter((s) => s.category === cat)
/** 방문자 뷰가 하는 일 그대로 (screens/burrow/VisitBurrow.tsx): 남의 땅굴 API(목 서버) → toBurrow → roomLookOf (관심사 + 주인이 고른 벽지) */
async function visitLook(id: string) {
  const b = P.toBurrow(await B.mock.userBurrow(D.toDtoId(id)))
  return L.roomLookOf(b.owner.id, b.owner.interests, L.pickedRoom(b.wallpaperId))
}
/** 내 땅굴이 하는 일 그대로 (screens/burrow/MyBurrow.tsx): 내 땅굴 API(목 서버) → toMyBurrow → roomLookOf (관심사 + 내가 고른 벽지) */
async function myLook() {
  const b = KM.toMyBurrow(await K.mock.myBurrow())
  return L.roomLookOf(ME_ID, I.getMyInterests(USERS[ME_ID].interests), L.pickedRoom(b.wallpaperId))
}

describe('계산 규칙: 대표 관심사(맨 앞)의 대분류', () => {
  it('맨 앞 관심사의 대분류로 벽지를 정함 (뒤에 드문 관심사가 있어도)', () => {
    const music = subsOf('music_dance')[0], art = subsOf('art_craft')[0]
    const look = L.roomLookOf('x', [music.name_ko, art.name_ko, art.id])
    expect(look.lead).toBe('music_dance')
    expect(look.wallpaper).toBe(wallpaperForCategory('music_dance'))
    expect(look.from.wallpaper).toBe('auto')
  })
  it('모르는 이름(예전 관심사)은 건너뛰고 그다음을 대표로', () => {
    const book = subsOf('book')[0]
    expect(L.roomLookOf('x', ['없는관심사', book.name_ko]).lead).toBe('book')
  })
  it('관심사가 없으면 기본 벽지', () => {
    expect(L.roomLookOf('x', []).wallpaper).toBe(wallpaperForCategory(undefined))
  })
  it('내 목 관심사(맨 앞 캠핑/글램핑)면 아웃도어 → 예전 남의 땅굴 규칙(08 줄무늬)이 아니라 같은 값', () => {
    const look = L.roomLookOf(ME_ID, USERS[ME_ID].interests)
    expect(look.lead).toBe('outdoor')
    expect(look.wallpaper).toBe(wallpaperForCategory('outdoor'))
  })
})

describe('같은 사람은 내 땅굴과 방문자 뷰가 같은 방', () => {
  it('꾸민 게 없을 때', async () => {
    expect(await visitLook(ME_ID)).toEqual(await myLook())
  })
  it('벽지를 고르지 않은 다른 사람 땅굴은 관심사(대표 관심사의 대분류)로 계산', async () => {
    const v = await visitLook('yerin')
    expect(v.from.wallpaper).toBe('auto')
    expect(v.wallpaper).toBe(wallpaperForCategory(L.leadCategoryOf(USERS.yerin.interests) ?? undefined))
  })
  it('관심사를 바꾸면 계산 값이 따라가고(저장 안 함), 가구는 고르지 않아 늘 빈 값(= 맨 앞 단어)', async () => {
    const book = subsOf('book').slice(0, 3).map((s) => s.name_ko)
    I.setMyInterests(book)
    const v = await visitLook(ME_ID)
    expect(v.lead).toBe('book')
    expect(v.wallpaper).toBe(wallpaperForCategory('book'))
    expect(v.furniture).toEqual({})
    expect(v).toEqual(await myLook())
  })
})

describe('직접 고른 벽지 (KAN-161): 저장하면 내 땅굴과 방문자 뷰에 같이 보임', () => {
  const STARS = 'wallpaper_02_stars'

  it('고른 벽지가 있으면 그 벽지 (대표 관심사로 계산한 값과 달라도), 내 땅굴 = 방문자 뷰', async () => {
    const before = await myLook()
    expect(before.wallpaper).not.toBe(STARS)
    await K.mock.updateBurrow({ wallpaper: 'WALLPAPER_02_STARS' })
    const mine = await myLook()
    expect(mine.wallpaper).toBe(STARS)
    expect(mine.from.wallpaper).toBe('saved')
    expect(await visitLook(ME_ID)).toEqual(mine)
    // 가구 · 대표 관심사는 그대로
    expect(mine.furniture).toEqual(before.furniture)
    expect(mine.lead).toBe(before.lead)
  })

  it('대표 관심사를 다른 대분류로 바꿔도 고른 벽지는 그대로', async () => {
    await K.mock.updateBurrow({ wallpaper: 'WALLPAPER_02_STARS' })
    I.setMyInterests(subsOf('book').slice(0, 3).map((s) => s.name_ko))
    const mine = await myLook()
    expect(mine.lead).toBe('book')
    expect(mine.wallpaper).toBe(STARS)
    expect(wallpaperForCategory('book')).not.toBe(STARS)
    expect(await visitLook(ME_ID)).toEqual(mine)
  })

  it('"자동"(null)으로 되돌리면 다시 대표 관심사를 따름', async () => {
    const before = await myLook()
    await K.mock.updateBurrow({ wallpaper: 'WALLPAPER_02_STARS' })
    await K.mock.updateBurrow({ wallpaper: null })
    const mine = await myLook()
    expect(mine).toEqual(before)
    expect(mine.from.wallpaper).toBe('auto')
    expect(await visitLook(ME_ID)).toEqual(mine)
  })

  it('서버에 저장된 코드를 앱이 모르면(뺀 벽지 등) "자동"으로 그림', async () => {
    const before = await myLook()
    await K.mock.updateBurrow({ wallpaper: 'WALLPAPER_99_NONE' })
    expect(await myLook()).toEqual(before)
    expect(await visitLook(ME_ID)).toEqual(before)
  })
})

describe('고른 벽지의 벽 색 (KAN-161 F: 견본 색 그대로)', () => {
  const names = ['캠핑/글램핑', '영화', '축구']

  it('스위치가 켜져 있음 (끄면 무늬만 바뀌고 벽 색은 대표 관심사를 따름)', () => {
    expect(L.PICKED_WALL_KEEPS_OWN_COLOR).toBe(true)
  })
  it('벽지를 고른 방은 벽 색 덮어쓰기가 그 벽지의 평균색 (01 기본은 단색). 바닥 · 가구 · 러그 값은 고르지 않은 방과 같음', () => {
    const auto = L.roomLookOf('u1', names, null)
    expect(auto.style).not.toBeNull()
    for (const w of WALLPAPERS) {
      const picked = L.roomLookOf('u1', names, L.pickedRoom(w.id))
      expect(picked.wallpaper).toBe(w.id)
      expect(picked.style).toEqual({ ...auto.style, wall: w.solid_color ?? w.avg_color_srgb })
    }
  })
  it('고르지 않은 방 · 모르는 벽지 id 는 벽 색을 덮어쓰지 않음 (예전과 같은 값)', () => {
    const auto = L.roomLookOf('u1', names, null)
    expect(L.roomLookOf('u1', names, L.pickedRoom(null))).toEqual(auto)
    expect(L.roomLookOf('u1', names, L.pickedRoom('wallpaper_99_none'))).toEqual(auto)
    expect(L.roomLookOf('u1', names, L.NO_SAVED_ROOM)).toEqual(auto)
  })
})

describe('저장한 방 값 검사 (roomLookOf 에 저장한 값을 줄 때)', () => {
  const names = ['캠핑/글램핑', '영화', '축구'] // 캠핑/글램핑 = 단어 고르기(캠핑 · 글램핑). v3.9 에서 카페 · 커피가 나뉘어 카페는 한 단어

  it('저장한 게 없으면 계산', () => {
    expect(L.roomLookOf('u1', names, null).from.wallpaper).toBe('auto')
  })
  it('모르는 벽지 id 는 버리고 계산 값', () => {
    expect(L.roomLookOf('u1', names, { wallpaperId: 'wallpaper_99_none', furniture: {}, themeId: null }).wallpaper).toBe(wallpaperForCategory('outdoor'))
  })
  it('관심사에 없는 선택 · 고를 수 없는 단어는 버림, 고를 수 있는 단어는 남김 (v3.8)', () => {
    const first = INTEREST_SUBS.find((s) => s.name_ko === names[0])!
    const cand = M.wordChoices(first.id)
    expect(cand).toEqual(['캠핑', '글램핑'])
    // 영화는 한 단어(고정)라 고를 게 없음, 모르는 단어 · 관심사에 없는 소분류도 버림
    const look = L.roomLookOf('u1', names, { wallpaperId: null, themeId: null, furniture: { [first.id]: cand.at(-1)!, [INTEREST_SUBS.find((s) => s.name_ko === names[1])!.id]: '영화', baseball: '야구' } })
    expect(look.furniture).toEqual({ [first.id]: cand.at(-1)! })
  })
})
