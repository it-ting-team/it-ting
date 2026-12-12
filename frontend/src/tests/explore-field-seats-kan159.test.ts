/**
 * KAN-159: 탐색 들판 3D(three/holeField.ts)의 자리 판단 (three/fieldSeats.ts)
 * - 배정이 바뀔 때 남겨 둘 구멍: 장면을 만들 때 · 불러오는 중 · 불러온 뒤 (명세 05 탐색 1 "그 입구는 두더지가 다른 땅굴로 옮길 때까지 남는다")
 * - 방향키로 갈 구멍: 구멍 위에서, 구멍 위가 아닐 때(빈 들판의 사다리 옆)
 * 3D 장면은 WebGL 이 있어야 돌아서 장면 자체는 여기서 만들지 않는다. 장면이 부르는 순서(setOccupied · applyOccupied · 도착)를 아래 Scene 으로 흉내 내 같은 함수를 부른다
 */
import { describe, expect, it } from 'vitest'
import layout from '../data/fieldLayout150.json'
import { holeInDir, keptSeatAfter, keptSeatAtStart, keptSeatWhileLoading, type SeatPos } from '../three/fieldSeats'

/**
 * holeField.ts 의 자리 상태만 옮긴 것: occSeats · keptSeat · curSeat · holes(구멍이 있는 자리).
 * 장면과 같은 순서로 fieldSeats 의 함수를 부른다 (mount → setOccupied(불러오는 중) → build → setOccupied(불러온 뒤) → 도착)
 */
class Scene {
  occ: number[]
  kept: number | null
  cur: number
  holes = new Set<number>()
  built = false
  constructor(private o: { occupied: number[]; startSeat: number; keepSeat?: number | null; mySeat: number | null }) {
    this.occ = o.occupied
    this.cur = o.startSeat
    this.kept = keptSeatAtStart(o.startSeat, o.keepSeat, o.occupied, o.mySeat)
  }
  private place() {
    this.holes = new Set(this.occ)
    if (this.kept != null) this.holes.add(this.kept)
    if (this.o.mySeat != null) this.holes.add(this.o.mySeat)
  }
  /** 불러오기가 끝남: 구멍을 놓고 두더지를 세움. 서 있는 자리에 구멍이 있는지 돌려줌 (없으면 사다리 옆) */
  build() { this.built = true; this.place(); return this.holes.has(this.cur) }
  setOccupied(next: number[]) {
    if (!this.built) { this.kept = keptSeatWhileLoading(this.cur, this.occ, this.kept, next, this.o.mySeat); this.occ = next; return }
    this.occ = next
    this.kept = keptSeatAfter(this.cur, this.holes.has(this.cur), this.occ, this.o.mySeat)
    this.place()
  }
  /** 다른 구멍에 도착: 남겨 둔 구멍을 떠났으면 다시 놓음 */
  arrive(to: number) {
    this.cur = to
    if (this.kept != null && this.kept !== to) { this.kept = keptSeatAfter(this.cur, this.holes.has(this.cur), this.occ, this.o.mySeat); this.place() }
  }
}

describe('keptSeatAtStart: 장면을 다시 만들 때 화면이 넘긴 자리', () => {
  it('처음 서는 자리이고 배정에 없으면 남김', () => {
    expect(keptSeatAtStart(5, 5, [3, 8], 13)).toBe(5)
  })
  it('서 있지 않은 자리 · 넘기지 않음 · 배정에 있음 · 내 자리면 남기지 않음', () => {
    expect(keptSeatAtStart(3, 5, [3, 8], 13)).toBeNull()
    expect(keptSeatAtStart(5, null, [3, 8], 13)).toBeNull()
    expect(keptSeatAtStart(5, undefined, [3, 8], 13)).toBeNull()
    expect(keptSeatAtStart(5, 5, [3, 5, 8], 13)).toBeNull()
    expect(keptSeatAtStart(13, 13, [3, 8], 13)).toBeNull()
  })
})

describe('keptSeatAfter: 불러온 뒤 배정이 바뀜', () => {
  it('서 있는 구멍이 새 배정에서 빠지면 그 자리를 남김', () => {
    expect(keptSeatAfter(5, true, [3, 8], 13)).toBe(5)
  })
  it('서 있는 구멍이 그대로면 남길 것이 없음', () => {
    expect(keptSeatAfter(5, true, [3, 5, 8], 13)).toBeNull()
  })
  it('구멍이 없던 자리(빈 들판의 사다리 옆 0)는 남기지 않음', () => {
    expect(keptSeatAfter(0, false, [1], null)).toBeNull()
  })
  it('내 자리는 배정과 상관없이 구멍이라 남기지 않음', () => {
    expect(keptSeatAfter(13, true, [3, 8], 13)).toBeNull()
  })
})

describe('keptSeatWhileLoading: 불러오는 중(구멍을 놓기 전)에 배정이 바뀜 (PR #180 리뷰)', () => {
  it('처음 서는 자리의 땅굴이 사라지면 그 자리를 남김', () => {
    expect(keptSeatWhileLoading(5, [3, 5, 8], null, [3, 8], 13)).toBe(5)
  })
  it('이미 남기기로 한 자리는 배정이 또 바뀌어도 남김', () => {
    expect(keptSeatWhileLoading(5, [3, 8], 5, [3, 8, 9], 13)).toBe(5)
  })
  it('그 자리에 땅굴이 다시 생기면 남길 것이 없음', () => {
    expect(keptSeatWhileLoading(5, [3, 8], 5, [3, 5, 8], 13)).toBeNull()
  })
  it('앞 배정에 없던 자리(빈 들판의 0) · 내 자리는 남기지 않음', () => {
    expect(keptSeatWhileLoading(0, [], null, [1], null)).toBeNull()
    expect(keptSeatWhileLoading(13, [3, 13], null, [3], 13)).toBeNull()
  })
})

describe('장면이 부르는 순서대로: 서 있는 자리가 새 배정에서 빠지면 구멍이 남고, 떠나면 빈 자리가 됨', () => {
  it('불러오는 중에 시작 자리의 땅굴이 사라짐 → 구멍을 만들고 두더지가 거기에 섬 (사다리 옆이 아님)', () => {
    const s = new Scene({ occupied: [3, 5, 8, 13], startSeat: 5, mySeat: 13 })
    s.setOccupied([3, 8, 13])
    expect(s.kept).toBe(5)
    expect(s.build()).toBe(true)
    expect([...s.holes].sort((a, b) => a - b)).toEqual([3, 5, 8, 13])
  })
  it('불러오는 중에 사라진 뒤 새 이웃이 또 옴 → 그대로 남음', () => {
    const s = new Scene({ occupied: [3, 5, 8], startSeat: 5, mySeat: null })
    s.setOccupied([3, 8])
    s.setOccupied([3, 8, 9])
    expect(s.build()).toBe(true)
    expect(s.holes.has(5)).toBe(true)
    expect(s.holes.has(9)).toBe(true)
  })
  it('불러오는 중에 서 있지 않은 자리의 땅굴이 사라짐 → 남기지 않음', () => {
    const s = new Scene({ occupied: [3, 5, 8], startSeat: 5, mySeat: null })
    s.setOccupied([5, 8])
    expect(s.kept).toBeNull()
    expect(s.build()).toBe(true)
    expect(s.holes.has(3)).toBe(false)
  })
  it('남겨 둔 자리로 다시 만든 장면(keepSeat)을 불러오는 중에 배정이 또 바뀜 → 그대로 남음', () => {
    const s = new Scene({ occupied: [3, 8], startSeat: 5, keepSeat: 5, mySeat: null })
    s.setOccupied([3])
    expect(s.build()).toBe(true)
    expect(s.kept).toBe(5)
  })
  it('불러온 뒤 서 있는 땅굴이 사라짐 → 남고, 다른 구멍에 도착하면 빈 자리가 됨', () => {
    const s = new Scene({ occupied: [3, 5, 8], startSeat: 5, mySeat: null })
    s.build()
    s.setOccupied([3, 8])
    expect(s.kept).toBe(5)
    expect(s.holes.has(5)).toBe(true)
    s.setOccupied([3, 8, 9]) // 남겨 둔 채로 배정이 또 바뀜
    expect(s.holes.has(5)).toBe(true)
    s.arrive(8)
    expect(s.kept).toBeNull()
    expect(s.holes.has(5)).toBe(false)
  })
  it('점프하는 사이 도착할 땅굴이 사라짐 (도착한 뒤에 미뤄 둔 배정을 놓음) → 도착한 구멍이 남음', () => {
    const s = new Scene({ occupied: [3, 5, 8], startSeat: 5, mySeat: null })
    s.build()
    s.cur = 8 // 도착 (미뤄 둔 배정은 그 뒤에 놓음)
    s.setOccupied([3, 5])
    expect(s.kept).toBe(8)
    expect(s.holes.has(8)).toBe(true)
  })
  it('빈 들판에 첫 땅굴이 생김 → 남길 것이 없고, 서 있는 자리(0)에는 구멍이 없음', () => {
    const s = new Scene({ occupied: [], startSeat: 0, mySeat: null })
    expect(s.build()).toBe(false)
    s.setOccupied([1])
    expect(s.kept).toBeNull()
    expect(s.holes.has(0)).toBe(false)
    expect(s.holes.has(1)).toBe(true)
  })
})

describe('holeInDir: 방향키로 갈 구멍 (명세 05 탐색 1 "방향키는 그 방향의 가장 가까운 구멍")', () => {
  const holes: SeatPos[] = [
    { seat: 1, x: 0, z: 0 }, { seat: 2, x: 6, z: 0 }, { seat: 3, x: 12, z: 0 }, { seat: 4, x: 0, z: 6 }, { seat: 5, x: 5, z: -4 },
  ]
  it('위 = -z, 아래 = +z, 왼쪽 = -x, 오른쪽 = +x 의 ±45° 안에서 가장 가까운 구멍', () => {
    expect(holeInDir(holes, holes[0], 1, 'right')).toBe(2)
    expect(holeInDir(holes, holes[0], 1, 'down')).toBe(4)
    expect(holeInDir(holes, holes[1], 2, 'left')).toBe(1)
    expect(holeInDir(holes, holes[3], 4, 'up')).toBe(1)
  })
  it('그 방향에 구멍이 없으면 없음. 서 있는 자리는 고르지 않음', () => {
    expect(holeInDir(holes, holes[0], 1, 'left')).toBeNull()
    expect(holeInDir([holes[0]], holes[0], 1, 'right')).toBeNull()
  })
  it('거리가 비슷하면 방향이 더 곧은 쪽', () => {
    // 오른쪽: 5번(5.5, -2)이 2번(6, 0)보다 조금 가깝지만(5.85m < 6m) 20° 비스듬해서 곧은 2번
    expect(holeInDir([holes[0], holes[1], { seat: 5, x: 5.5, z: -2 }], holes[0], 1, 'right')).toBe(2)
    // 훨씬 가까우면 비스듬해도 그쪽
    expect(holeInDir([holes[0], holes[1], { seat: 5, x: 3, z: -1 }], holes[0], 1, 'right')).toBe(5)
  })
  it('구멍 위가 아니어도(빈 들판의 사다리 옆 → 첫 땅굴이 생김) 두더지가 있는 곳에서 찾음', () => {
    // 장면이 두더지를 세우는 사다리 옆 자리 (holeField: 구멍이 없으면 (1.9, -3.4)), 실제 배치의 1번 자리
    const ladderSide = { x: 1.9, z: -3.4 }
    const [seat, x, z] = (layout.zones[0].holes as number[][])[0]
    const first: SeatPos[] = [{ seat, x, z }]
    const reached = (['up', 'down', 'left', 'right'] as const).filter((d) => holeInDir(first, ladderSide, 0, d) === seat)
    expect(reached).toEqual(['left']) // 1번 자리는 사다리의 왼쪽
  })
  it('실제 배치의 어느 자리에 첫 땅굴이 생겨도 사다리 옆에서 방향키 하나로는 닿음', () => {
    const ladderSide = { x: 1.9, z: -3.4 }
    for (const zone of layout.zones) for (const [seat, x, z] of zone.holes as number[][]) {
      const reached = (['up', 'down', 'left', 'right'] as const).some((d) => holeInDir([{ seat, x, z }], ladderSide, 0, d) === seat)
      expect(reached, `자리 ${seat}`).toBe(true)
    }
  })
})
