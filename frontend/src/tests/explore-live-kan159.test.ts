/**
 * KAN-159: 탐색을 보고 있는 동안 들판에 땅굴이 생기거나 사라지면 새로고침 없이 반영
 * - 견주기(fieldDiff) · 토스트 문구(newcomerToast) · 구역 수(steadyZones) · 소식 모으기(createBatcher)
 * - 목 서버: 새 이웃 · 사라진 땅굴이 들판 조회에 반영되고 소식(FIELD_ENTRANCES_CHANGED)이 명세 모양으로 나감
 * 명세: docs/api/05-explore-visit.md "실시간 소식", docs/spec/05-explore-visit.md 탐색 1
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createBatcher, fieldDiff, newcomerToast, steadyZones } from '../api/explore/fieldDiff'
import layout from '../data/fieldLayout150.json'
import { buildVillage, keptHole, type Layout } from '../screens/burrow/explore-designs/fieldGeo'
import type { FieldData, FieldUser, Floor, Resident } from '../data/field'
import type * as MockMod from '../api/explore/mock'
import type * as MapMod from '../api/explore/mappers'
import type * as IdsMod from '../api/common/ids'
import type * as FieldMod from '../data/field'
import type * as StreamMod from '../realtime/eventStream'

const FLOOR: Floor = { id: '2026 하반기|서울|2', term: '2026 하반기', campus: '서울', floor: 2 }
const user = (nickname: string): FieldUser => ({ id: `u-${nickname}`, nickname } as FieldUser)
const res = (seat: number, nickname = `이웃${seat}`, mine = false): Resident => (mine ? { seat, user: user(nickname), mine: true } : { seat, user: user(nickname) })
const fieldOf = (residents: Resident[], floor: Floor = FLOOR): FieldData => {
  const maxSeat = Math.max(0, ...residents.map((r) => r.seat))
  return { floor, residents, maxSeat, zones: Math.max(1, Math.ceil(maxSeat / 25)), mySeat: residents.find((r) => r.mine)?.seat ?? null }
}

describe('fieldDiff: 같은 들판의 앞뒤 값을 자리 번호로 견줌', () => {
  it('없던 번호는 새로 온 땅굴 (자리 순), 없어진 번호는 사라진 땅굴', () => {
    const before = fieldOf([res(1), res(2), res(3)])
    const after = fieldOf([res(1), res(3), res(5, '새벽산책'), res(4, '밤고구마')])
    const d = fieldDiff(before, after)!
    expect(d.added.map((r) => r.seat)).toEqual([4, 5])
    expect(d.removed).toEqual([2])
  })
  it('내 땅굴이 새로 생긴 것은 새 이웃이 아님 (이사 와서 내 입구가 놓임)', () => {
    const d = fieldDiff(fieldOf([res(1)]), fieldOf([res(1), res(2, '나', true)]))!
    expect(d.added).toEqual([])
  })
  it('바뀐 것이 없으면 둘 다 비어 있음', () => {
    const f = fieldOf([res(1), res(2)])
    expect(fieldDiff(f, fieldOf([res(1), res(2)]))).toEqual({ added: [], removed: [] })
  })
  it('다른 들판이면(층 · 학기를 옮김) 견주지 않음', () => {
    const other: Floor = { ...FLOOR, id: '2026 하반기|서울|3', floor: 3 }
    expect(fieldDiff(fieldOf([res(1)]), fieldOf([res(1), res(2)], other))).toBeNull()
  })
})

describe('newcomerToast: 새 이웃 토스트 문구', () => {
  it('한 명이면 닉네임, 여럿이면 수, 없으면 없음', () => {
    expect(newcomerToast([])).toBeNull()
    expect(newcomerToast([res(4, '새벽산책')])).toBe('새 이웃 새벽산책님이 왔어요')
    expect(newcomerToast([res(4), res(5), res(6)])).toBe('새 이웃 3명이 왔어요')
  })
})

describe('steadyZones: 보는 동안 구역 수는 줄지 않음', () => {
  it('같은 들판이면 지금까지 본 것 중 큰 값, 다른 들판이면 그 들판 값', () => {
    const two = fieldOf([res(1), res(26)])
    const one = fieldOf([res(1)])
    expect(two.zones).toBe(2)
    expect(steadyZones(null, two)).toBe(2)
    expect(steadyZones({ id: FLOOR.id, zones: 2 }, one)).toBe(2) // 26번이 사라져도 그대로
    expect(steadyZones({ id: FLOOR.id, zones: 1 }, two)).toBe(2) // 26번이 생기면 늘어남
    expect(steadyZones({ id: '다른 들판', zones: 4 }, one)).toBe(1)
  })
})

describe('keptHole: 서 있던 땅굴이 사라져도 마을지도 · 미니맵에 그 입구를 남김 (명세 05 탐색 1)', () => {
  const L = layout as unknown as Layout
  it('서 있는 자리가 들판 값에 없으면 그 자리, 땅굴이 있거나 자리가 없으면 없음', () => {
    const burrows = new Set([1, 2, 3, 26])
    const v = buildVillage(L, 2, [...burrows], null)
    const has = (n: number) => burrows.has(n)
    const kept = keptHole(v, 5, has)! // 5번 땅굴이 보는 동안 사라졌고 두더지가 거기 서 있음
    expect(kept).toMatchObject({ seat: 5, occupied: false })
    expect(v.holes.some((h) => h.seat === 5)).toBe(false) // 받은 값의 구멍 목록에는 없음 → 따로 그려야 남음
    expect([kept.x, kept.z]).toEqual([v.seats.get(5)!.x, v.seats.get(5)!.z])
    expect(keptHole(v, 2, has)).toBeUndefined() // 땅굴이 그대로 있음
    expect(keptHole(v, 0, has)).toBeUndefined() // 빈 들판의 사다리 옆
    expect(keptHole(v, 60, has)).toBeUndefined() // 켜지지 않은 구역
    expect(keptHole(null, 5, has)).toBeUndefined() // 배치를 아직 못 받음
  })
})

describe('createBatcher: 소식을 모아 한 번만 다시 받기', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })
  const make = () => {
    const state = { hidden: false, flushed: 0 }
    const b = createBatcher({ wait: 2000, hidden: () => state.hidden, flush: () => { state.flushed++ } })
    return { state, b }
  }
  it('기다리는 동안 온 소식은 한 번으로 묶음', () => {
    const { state, b } = make()
    b.hit(); vi.advanceTimersByTime(500); b.hit(); b.hit()
    expect(state.flushed).toBe(0)
    vi.advanceTimersByTime(1500)
    expect(state.flushed).toBe(1)
    expect(b.pending()).toBe(false)
    vi.advanceTimersByTime(10_000)
    expect(state.flushed).toBe(1) // 주기적으로 다시 받지 않음
    b.hit(); vi.advanceTimersByTime(2000)
    expect(state.flushed).toBe(2)
  })
  it('탭이 가려져 있으면 표시만 해 두고, 다시 보이면 바로 한 번', () => {
    const { state, b } = make()
    state.hidden = true
    b.hit(); b.hit(); vi.advanceTimersByTime(60_000)
    expect(state.flushed).toBe(0)
    expect(b.pending()).toBe(true)
    state.hidden = false
    b.visible()
    expect(state.flushed).toBe(1)
    b.visible() // 미뤄 둔 것이 없으면 아무것도 안 함
    expect(state.flushed).toBe(1)
  })
  it('기다리는 중에 탭이 가려지면 미루고, 다시 보이면 한 번', () => {
    const { state, b } = make()
    b.hit(); state.hidden = true
    vi.advanceTimersByTime(2000)
    expect(state.flushed).toBe(0)
    state.hidden = false; b.visible()
    expect(state.flushed).toBe(1)
  })
  it('기다리는 중에 다시 보이는 것은 타이머에 맡김 (두 번 받지 않음)', () => {
    const { state, b } = make()
    b.hit(); b.visible()
    expect(state.flushed).toBe(0)
    vi.advanceTimersByTime(2000)
    expect(state.flushed).toBe(1)
  })
  it('stop 하면 모아 둔 것을 버림 (다른 들판으로 옮김 · 화면을 나감)', () => {
    const { state, b } = make()
    b.hit(); b.stop(); vi.advanceTimersByTime(5000); b.visible()
    expect(state.flushed).toBe(0)
  })
})

describe('목 서버: 보는 동안 생기거나 사라진 땅굴', () => {
  let M: typeof MockMod, P: typeof MapMod, D: typeof IdsMod, F: typeof FieldMod, S: typeof StreamMod
  const CUR = '2026 하반기'
  beforeAll(() => { window.history.replaceState(null, '', '/?api=fast') }) // 목 서버 지연 없이
  beforeEach(async () => {
    sessionStorage.clear(); localStorage.clear()
    vi.resetModules()
    M = await import('../api/explore/mock')
    P = await import('../api/explore/mappers')
    D = await import('../api/common/ids')
    F = await import('../data/field')
    S = await import('../realtime/eventStream')
  })
  const id = (s: string) => D.toDtoId(s)
  /** 열린 목 연결에서 소식 값을 모음 */
  async function listen() {
    const got: unknown[] = []
    const stream = S.createEventStream({ url: () => '/api/v1/me/event-stream', createSource: S.mockEventSource })
    stream.subscribe('FIELD_ENTRANCES_CHANGED', (d) => got.push(d))
    stream.start()
    await new Promise((r) => setTimeout(r, 0)) // 목 연결은 다음 틱에 열림
    return { got, stop: () => stream.stop() }
  }

  it('새 이웃: 가장 큰 번호 + 1 자리에 놓이고, 그 들판의 소식이 명세 모양(termId · campusFloorId)으로 나감', async () => {
    const before = P.toField(await M.mock.field(id(CUR), id('서울|2')))
    const { got, stop } = await listen()
    const made = M.addMockNewcomer(id(CUR), id('서울|2'))
    expect(made.seat).toBe(before.maxSeat + 1)
    expect(got).toEqual([{ termId: id(CUR), campusFloorId: id('서울|2') }])
    const after = P.toField(await M.mock.field(id(CUR), id('서울|2')))
    const d = fieldDiff(before, after)!
    expect(d.added.map((r) => r.seat)).toEqual([made.seat])
    expect(d.added[0].user.nickname).toBe(made.nickname)
    expect(d.removed).toEqual([])
    expect(after.mySeat).toBe(before.mySeat)
    // 주인 카드를 열 수 있는 사람 (방문 API 가 찾음)
    expect(F.locateUser(d.added[0].user.id)).toBeTruthy()
    stop()
  })
  it('새 이웃이 잇달아 오면 번호가 이어지고, 26번째 자리가 생기면 구역이 하나 늘어남', async () => {
    const before = P.toField(await M.mock.field(id(CUR), id('서울|2')))
    const need = 26 - before.maxSeat
    const seats: number[] = []
    for (let i = 0; i < Math.max(2, need); i++) seats.push(M.addMockNewcomer(id(CUR), id('서울|2')).seat)
    expect(seats).toEqual(seats.map((_, i) => before.maxSeat + 1 + i))
    const after = P.toField(await M.mock.field(id(CUR), id('서울|2')))
    expect(after.zones).toBe(Math.max(1, Math.ceil(after.maxSeat / 25)))
    if (need > 0 && before.zones === 1) expect(after.zones).toBe(2)
  })
  it('사라진 땅굴: 들판 조회에서 빠지고 소식이 나감. 번호는 다시 쓰지 않음', async () => {
    const before = P.toField(await M.mock.field(id(CUR), id('서울|2')))
    const target = before.residents.find((r) => !r.mine)!
    const { got, stop } = await listen()
    expect(M.removeMockEntrance(id(CUR), id('서울|2'), target.seat)).toBe(true)
    expect(got).toEqual([{ termId: id(CUR), campusFloorId: id('서울|2') }])
    const after = P.toField(await M.mock.field(id(CUR), id('서울|2')))
    expect(fieldDiff(before, after)).toEqual({ added: [], removed: [target.seat] })
    const made = M.addMockNewcomer(id(CUR), id('서울|2'))
    expect(made.seat).toBe(before.maxSeat + 1)
    stop()
  })
  it('내 땅굴 · 없는 자리는 사라지게 할 수 없고 소식도 없음', async () => {
    const before = P.toField(await M.mock.field(id(CUR), id('서울|2')))
    const { got, stop } = await listen()
    expect(M.removeMockEntrance(id(CUR), id('서울|2'), before.mySeat!)).toBe(false)
    expect(M.removeMockEntrance(id(CUR), id('서울|2'), 9999)).toBe(false)
    expect(got).toEqual([])
    stop()
  })
  it('다른 들판의 소식은 그 들판의 id 로 나감 (받는 쪽이 보고 있는 들판인지 고름)', async () => {
    const { got, stop } = await listen()
    M.addMockNewcomer(id(CUR), id('서울|3'))
    expect(got).toEqual([{ termId: id(CUR), campusFloorId: id('서울|3') }])
    const mine = P.toField(await M.mock.field(id(CUR), id('서울|2')))
    const other = P.toField(await M.mock.field(id(CUR), id('서울|3')))
    expect(P.samePlace({ termId: D.toAppId(id(CUR)), campusFloorId: D.toAppId(id('서울|3')) }, other.place)).toBe(true)
    expect(P.samePlace(mine.place, other.place)).toBe(false)
    stop()
  })
  it('새 이웃이 온 들판으로 내가 이사해도 자리 번호가 겹치지 않음', async () => {
    const made = M.addMockNewcomer(id(CUR), id('서울|3'))
    F.moveMyBurrow('서울', 3)
    const f = P.toField(await M.mock.field(id(CUR), id('서울|3')))
    expect(f.mySeat).toBe(made.seat + 1)
    expect(new Set(f.residents.map((r) => r.seat)).size).toBe(f.residents.length)
    expect(M.addMockNewcomer(id(CUR), id('서울|3')).seat).toBe(made.seat + 2)
  })
  it('층마다 땅굴 수(field-statuses)에도 반영됨', async () => {
    const count = async () => (await M.mock.fieldStatuses(id(CUR))).items.find((x) => x.campusFloorId === id('서울|2'))!.burrowCount
    const n = await count()
    M.addMockNewcomer(id(CUR), id('서울|2'))
    expect(await count()).toBe(n + 1)
  })
})
