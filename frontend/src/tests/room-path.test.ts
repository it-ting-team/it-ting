/**
 * 땅굴 방 길 찾기 (three/roomPath.ts)
 * 근거:
 * - 2026-11-18 "어떤 부분을 클릭해서 그곳으로 갈때 중간에 가구가 있다면 돌아서 가지 못하고 일직선 경로로 가다가 미끄러지는 느낌. 슬쩍 돌아가게"
 * - 2026-12-11 "방안에서 직선방향으로 이동할때 장애물이 있으면 돌아서 가지 못하고 막혀서 계속 직진하려는 오류" → 격자 A* 로 바꿈
 */
import { describe, expect, it } from 'vitest'
import { CELL, clearPath, planPath, type Pt, type Rect } from '../three/roomPath'

const R = 2.75 // roomScene ROOM_R - .5
const box: Rect = { x0: -.5, x1: .5, z0: -.4, z1: .4 }

/** 목 방(/burrow?api=fast&navdbg=1 의 __roomNav.rects(), 2026-12-11) 가구 발자리. 겹치거나 0.1m 남짓 떨어져 붙어 있음 */
const MOCK_ROOM: Rect[] = [
  { x0: -1.306, x1: -.054, z0: -.676, z1: .576 }, { x0: .054, x1: 1.306, z0: -.676, z1: .576 },
  { x0: -.86, x1: .86, z0: -.602, z1: .602 }, { x0: -.602, x1: .602, z0: -.86, z1: .86 },
  { x0: -3.6347, x1: -2.1453, z0: -.8921, z1: .9904 }, { x0: -3.6164, x1: -2.0836, z0: .1136, z1: 1.6464 },
  { x0: -3.1727, x1: -1.4273, z0: -1.1539, z1: .5927 }, { x0: .4961, x1: 2.6819, z0: -3.139, z1: -1.003 },
  { x0: -1.455, x1: -.185, z0: 1.105, z1: 2.375 }, { x0: .215, x1: 1.485, z0: .865, z1: 2.135 },
  { x0: -1.8642, x1: -.5358, z0: -2.161, z1: -.839 }, { x0: 1.4732, x1: 2.6268, z0: -.7637, z1: .2637 },
  { x0: -2.32, x1: -1.28, z0: .7, z1: 1.7 },
]

const inRect = (p: Pt, r: Rect) => p.x > r.x0 + 1e-3 && p.x < r.x1 - 1e-3 && p.z > r.z0 + 1e-3 && p.z < r.z1 - 1e-3
/** 길의 모든 구간이 장애물을 지나지 않는지 */
const walkable = (start: Pt, way: Pt[], rects: Rect[]) => [start, ...way].every((p, i, a) => i === 0 || clearPath(a[i - 1], p, rects))
const len = (start: Pt, way: Pt[]) => [start, ...way].reduce((s, p, i, a) => (i ? s + Math.hypot(p.x - a[i - 1].x, p.z - a[i - 1].z) : 0), 0)
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z)

/**
 * 걷기 흉내 (moleActor walkStep + roomScene clampRoom 을 줄인 것): 점마다 2cm 씩 다가가고, 걸음마다 방 원 · 가구 밖으로 밀어냄.
 * 더 다가가지 못하면 멈춤. 멈춘 자리를 돌려줌
 */
function follow(start: Pt, way: Pt[], rects: Rect[]): Pt {
  const p = { ...start }
  const clamp = () => {
    const d = Math.hypot(p.x, p.z); if (d > R) { p.x *= R / d; p.z *= R / d }
    for (let k = 0; k < 2; k++) for (const f of rects) {
      if (p.x <= f.x0 || p.x >= f.x1 || p.z <= f.z0 || p.z >= f.z1) continue
      const out = [p.x - f.x0, f.x1 - p.x, p.z - f.z0, f.z1 - p.z], i = out.indexOf(Math.min(...out))
      if (i === 0) p.x = f.x0; else if (i === 1) p.x = f.x1; else if (i === 2) p.z = f.z0; else p.z = f.z1
    }
  }
  for (const w of way) {
    let last = Infinity
    for (let n = 0; n < 2000; n++) {
      const d = dist(p, w)
      if (d < .005) break
      if (d > last - 1e-4) return p // 막힘
      last = d
      const go = Math.min(d, .02)
      p.x += (w.x - p.x) / d * go; p.z += (w.z - p.z) / d * go
      clamp()
    }
  }
  return p
}

describe('땅굴 방 길 찾기', () => {
  it('막힌 게 없으면 곧장 (한 점)', () => {
    expect(planPath({ x: -1, z: 1 }, { x: 1, z: 1 }, [box], R)).toEqual([{ x: 1, z: 1 }])
  })

  it('버그 재현: 목 방에서 탁자 뒤로 가면 예전(곧장 + 밀어내기)은 탁자에 막히고, 이제는 돌아서 도착함', () => {
    const s = { x: -.9, z: .9 }, g = { x: -.9, z: -2.4 }
    expect(clearPath(s, g, MOCK_ROOM)).toBe(false)
    // 예전: 모서리 점 그래프가 끊겨 길이 없다고 보고(null) 곧장 걸음 → 탁자 앞에서 멈춤
    const stuck = follow(s, [g], MOCK_ROOM)
    expect(dist(stuck, g)).toBeGreaterThan(2)
    // 이제: 탁자를 돌아 도착
    const way = planPath(s, g, MOCK_ROOM, R)
    expect(way.at(-1)).toEqual(g)
    expect(walkable(s, way, MOCK_ROOM)).toBe(true)
    expect(dist(follow(s, way, MOCK_ROOM), g)).toBeLessThan(.01)
  })

  it('목 방의 갈 수 있는 곳끼리는 모두 막히지 않고 도착함', () => {
    const free: Pt[] = []
    for (let x = -2.6; x <= 2.6; x += .4) for (let z = -2.6; z <= 2.6; z += .4) {
      const p = { x, z }
      if (Math.hypot(x, z) < R && !MOCK_ROOM.some((r) => inRect(p, r))) free.push(p)
    }
    const s = { x: 0, z: 2.5 } // 방 앞쪽 가운데
    let arrived = 0, ended = 0
    for (const g of free) {
      const way = planPath(s, g, MOCK_ROOM, R)
      expect(walkable(s, way, MOCK_ROOM)).toBe(true)
      const end = way.at(-1) ?? s
      // 길이 주는 마지막 점까지는 막힘 없이 감
      expect(dist(follow(s, way, MOCK_ROOM), end)).toBeLessThan(.01)
      if (dist(end, g) < 1e-9) arrived++; else ended++
    }
    // 대부분은 도착점 그대로 (벽과 가구 사이에 갇힌 몇 곳만 가장 가까운 곳)
    expect(arrived).toBeGreaterThan(free.length * .8)
    expect(arrived + ended).toBe(free.length)
  })

  it('가운데 가구가 있으면 돌아서 감 (크게 돌지 않음)', () => {
    const s = { x: -1.5, z: 0 }, g = { x: 1.5, z: 0 }
    expect(clearPath(s, g, [box])).toBe(false)
    const way = planPath(s, g, [box], R)
    expect(way.at(-1)).toEqual(g)
    expect(way.length).toBeLessThanOrEqual(4) // 줄 당기기로 모퉁이 몇 개만 남음
    expect(walkable(s, way, [box])).toBe(true)
    expect(len(s, way)).toBeLessThan(3.4) // 곧장 거리 3m 보다 조금만 김
    expect(dist(follow(s, way, [box]), g)).toBeLessThan(.01)
  })

  it('짧은 쪽으로 돎 (가구가 아래로 치우쳐 있으면 위로)', () => {
    const r: Rect = { x0: -.5, x1: .5, z0: -.2, z1: 1.2 }
    const way = planPath({ x: -1.5, z: .3 }, { x: 1.5, z: .3 }, [r], R)
    expect(way.slice(0, -1).every((p) => p.z < 0)).toBe(true)
  })

  it('U자(오목한) 가구 안에서 등 뒤로 가면 입구로 나와 돌아감', () => {
    // 입구가 아래(-z), 바닥이 위(+z) 인 U. 안쪽에서 U 바닥 너머로
    const u: Rect[] = [
      { x0: -1, x1: -.7, z0: -.6, z1: .8 }, { x0: .7, x1: 1, z0: -.6, z1: .8 }, { x0: -1, x1: 1, z0: .5, z1: .8 },
    ]
    const s = { x: 0, z: .2 }, g = { x: 0, z: 1.6 }
    const way = planPath(s, g, u, R)
    expect(way.at(-1)).toEqual(g)
    expect(walkable(s, way, u)).toBe(true)
    expect(way.some((p) => p.z < -.6 + 1e-9)).toBe(true) // 입구 밖(U 끝 -0.6)까지 나옴
    expect(dist(follow(s, way, u), g)).toBeLessThan(.01)
  })

  it('가구 여러 개가 겹쳐 만든 ㄱ자 구석에 갇히지 않음', () => {
    const l: Rect[] = [{ x0: -.3, x1: 1.2, z0: -.3, z1: .3 }, { x0: -.3, x1: .3, z0: -.3, z1: 1.4 }]
    const s = { x: .8, z: .9 }, g = { x: -.9, z: -.9 } // 구석 안쪽 → ㄱ자 바깥 반대편
    const way = planPath(s, g, l, R)
    expect(way.at(-1)).toEqual(g)
    expect(walkable(s, way, l)).toBe(true)
    expect(dist(follow(s, way, l), g)).toBeLessThan(.01)
  })

  it('좁은 틈(0.1m)으로 지나감 (예전 모서리 점은 0.12m 밖에 찍혀 틈 안에서 빠졌음)', () => {
    const a: Rect = { x0: -.5, x1: .5, z0: -2.5, z1: -.05 }, b: Rect = { x0: -.5, x1: .5, z0: .05, z1: 2.5 }
    const s = { x: -1, z: .6 }, g = { x: 1, z: -.6 }
    const way = planPath(s, g, [a, b], R)
    expect(way.at(-1)).toEqual(g)
    expect(walkable(s, way, [a, b])).toBe(true)
    expect(len(s, way)).toBeLessThan(2.6) // 바깥(방 끝)으로 돌면 5m 넘음
    expect(dist(follow(s, way, [a, b]), g)).toBeLessThan(.01)
  })

  it('대각선으로 가구 모서리를 가로지르지 않음 (겹친 두 가구가 대각선으로 막은 곳)', () => {
    // 오른쪽 아래 · 왼쪽 위 가구가 원점 근처에서 조금 겹침 → 왼쪽 아래와 오른쪽 위는 이어지지 않음
    const h = CELL
    const d: Rect[] = [{ x0: .4 * h, x1: 4, z0: -4, z1: .6 * h }, { x0: -4, x1: .6 * h, z0: .4 * h, z1: 4 }]
    const s = { x: -1, z: -1 }, g = { x: 1, z: 1 }
    const way = planPath(s, g, d, R)
    expect(walkable(s, way, d)).toBe(true)
    const end = way.at(-1)!
    expect(end.x < .4 * h && end.z < .4 * h).toBe(true) // 왼쪽 아래에 머묾
    expect(dist(end, { x: 0, z: 0 })).toBeLessThan(.1) // 막힌 곳 바로 앞(가장 가까운 곳)까지는 감
  })

  it('갈 수 없는 곳(사방이 막힘)이면 가장 가까운 곳까지 가서 멈추고, 다시 눌러도 떨지 않음', () => {
    const g = { x: 0, z: 0 }
    const ring: Rect[] = [
      { x0: -1, x1: 1, z0: -1, z1: -.3 }, { x0: -1, x1: 1, z0: .3, z1: 1 },
      { x0: -1, x1: -.3, z0: -1, z1: 1 }, { x0: .3, x1: 1, z0: -1, z1: 1 },
    ]
    const s = { x: 2, z: .5 }
    const way = planPath(s, g, ring, R)
    expect(way.length).toBeGreaterThan(0)
    const end = way.at(-1)!
    expect(walkable(s, way, ring)).toBe(true)
    expect(ring.some((r) => inRect(end, r))).toBe(false)
    expect(Math.abs(dist(end, g) - 1)).toBeLessThan(CELL * 2) // 고리 바깥 변(원점에서 1m)에 붙음
    expect(dist(follow(s, way, ring), end)).toBeLessThan(.01)
    // 그 자리에서 또 누르면 움직이지 않음
    expect(planPath(end, g, ring, R)).toEqual([])
  })

  it('도착점이 가구 안이면 가구 가장자리 가장 가까운 곳까지', () => {
    const s = { x: -1.5, z: 0 }, g = { x: .3, z: 0 } // box 안 (오른쪽 변 쪽)
    const way = planPath(s, g, [box], R)
    const end = way.at(-1)!
    expect(inRect(end, box)).toBe(false)
    expect(walkable(s, way, [box])).toBe(true)
    expect(dist(end, { x: .5, z: 0 })).toBeLessThan(CELL * 2) // 오른쪽 변 가운데
  })

  it('경계 위 점(clampRoom 이 변으로 민 도착점)은 막힌 것으로 안 봄', () => {
    const g = { x: .5, z: 0 } // box 오른쪽 변 위
    expect(planPath({ x: 1.5, z: 0 }, g, [box], R)).toEqual([g])
  })

  it('가구 안에서 출발해도 빠져나옴 (일어난 자리가 방석 발자리 안일 때)', () => {
    const s = { x: 0, z: 0 }
    expect(planPath(s, { x: 1.5, z: 0 }, [box], R)).toEqual([{ x: 1.5, z: 0 }])
    // 빠져나간 뒤 다른 가구를 돌아야 하는 경우도
    const wall: Rect = { x0: .8, x1: 1.1, z0: -1, z1: 1 }
    const way = planPath(s, { x: 1.6, z: 0 }, [box, wall], R)
    expect(way.at(-1)).toEqual({ x: 1.6, z: 0 })
    expect(walkable(s, way, [box, wall])).toBe(true)
  })

  it('방 밖 점은 안 씀 (벽에 붙은 가구는 안쪽으로 돎)', () => {
    const wall: Rect = { x0: -.6, x1: .6, z0: -2.9, z1: -1.6 } // 뒤쪽 벽에 붙은 침대 같은 것
    const s = { x: -1.4, z: -1.9 }, g = { x: 1.4, z: -1.9 }
    const way = planPath(s, g, [wall], R)
    expect(way.at(-1)).toEqual(g)
    for (const p of way) expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(R + 1e-9)
    expect(walkable(s, way, [wall])).toBe(true)
  })

  it('가구 20개여도 빠름 (클릭 한 번)', () => {
    const rects: Rect[] = []
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2, r = 1.2 + (i % 3) * .5
      rects.push({ x0: Math.cos(a) * r - .2, x1: Math.cos(a) * r + .2, z0: Math.sin(a) * r - .2, z1: Math.sin(a) * r + .2 })
    }
    planPath({ x: -2.4, z: .3 }, { x: 2.4, z: -.3 }, rects, R) // 격자 만들기 (처음 한 번)
    const t0 = performance.now()
    for (let i = 0; i < 20; i++) planPath({ x: -2.4, z: .3 }, { x: 2.4, z: -.3 }, rects, R)
    expect((performance.now() - t0) / 20).toBeLessThan(20)
  })
})
