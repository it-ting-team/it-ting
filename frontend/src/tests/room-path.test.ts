/**
 * 땅굴 방 길 찾기 (three/roomPath.ts)
 * 근거:
 * - 2026-11-18 "어떤 부분을 클릭해서 그곳으로 갈때 중간에 가구가 있다면 돌아서 가지 못하고 일직선 경로로 가다가 미끄러지는 느낌. 슬쩍 돌아가게"
 * - 2026-12-11 "방안에서 직선방향으로 이동할때 장애물이 있으면 돌아서 가지 못하고 막혀서 계속 직진하려는 오류" → 격자 A* 로 바꿈 (KAN-137)
 * - 2026-12-11 "최적 경로로 가지 않고 멀리 돌아감" → 연속 공간 가시성 그래프 + 돌린 발자리 (KAN-138)
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { boxPoly, clearPath, ngonPoly, planPath, pushOut, rectPoly, type Poly, type Pt, type Rect } from '../three/roomPath'

const R = 2.75 // roomScene ROOM_R - .5
/** KAN-137 격자 한 칸 (0.04m). 그때 시험의 허용 오차를 그대로 씀 */
const CELL = .04
const P = (rs: Rect[]): Poly[] => rs.map(rectPoly)
const box: Rect = { x0: -.5, x1: .5, z0: -.4, z1: .4 }
const BOX = P([box])

/**
 * 목 방(/burrow?api=fast&navdbg=1 의 __roomNav.rects(), 2026-12-11, KAN-137) 가구 발자리. 겹치거나 0.1m 남짓 떨어져 붙어 있음.
 * KAN-137 발자리(축 상자 + 두더지 반지름 0.36) 그대로: 좁은 틈(3 · 9 번 사이 0.5cm)이 있어 길 찾기 시험에 좋음
 */
const MOCK_RECTS: Rect[] = [
  { x0: -1.306, x1: -.054, z0: -.676, z1: .576 }, { x0: .054, x1: 1.306, z0: -.676, z1: .576 },
  { x0: -.86, x1: .86, z0: -.602, z1: .602 }, { x0: -.602, x1: .602, z0: -.86, z1: .86 },
  { x0: -3.6347, x1: -2.1453, z0: -.8921, z1: .9904 }, { x0: -3.6164, x1: -2.0836, z0: .1136, z1: 1.6464 },
  { x0: -3.1727, x1: -1.4273, z0: -1.1539, z1: .5927 }, { x0: .4961, x1: 2.6819, z0: -3.139, z1: -1.003 },
  { x0: -1.455, x1: -.185, z0: 1.105, z1: 2.375 }, { x0: .215, x1: 1.485, z0: .865, z1: 2.135 },
  { x0: -1.8642, x1: -.5358, z0: -2.161, z1: -.839 }, { x0: 1.4732, x1: 2.6268, z0: -.7637, z1: .2637 },
  { x0: -2.32, x1: -1.28, z0: .7, z1: 1.7 },
]
const MOCK_ROOM = P(MOCK_RECTS)

/** 볼록 다각형 안(경계에서 1mm 넘게 안쪽)인지. 구현과 따로 셈 (변마다 바깥쪽 반평면) */
function inPoly(p: Pt, poly: Poly, e = 1e-3): boolean {
  const cx = poly.reduce((s, q) => s + q.x, 0) / poly.length, cz = poly.reduce((s, q) => s + q.z, 0) / poly.length
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], l = Math.hypot(b.x - a.x, b.z - a.z)
    if (l < 1e-9) continue
    let nx = (b.z - a.z) / l, nz = -(b.x - a.x) / l
    if (nx * (cx - a.x) + nz * (cz - a.z) > 0) { nx = -nx; nz = -nz }
    if (nx * (p.x - a.x) + nz * (p.z - a.z) > -e) return false
  }
  return true
}
const inRect = (p: Pt, r: Rect) => inPoly(p, rectPoly(r))
/** 길의 모든 구간이 장애물을 지나지 않는지 */
const walkable = (start: Pt, way: Pt[], polys: Poly[]) => [start, ...way].every((p, i, a) => i === 0 || clearPath(a[i - 1], p, polys))
const len = (start: Pt, way: Pt[]) => [start, ...way].reduce((s, p, i, a) => (i ? s + Math.hypot(p.x - a[i - 1].x, p.z - a[i - 1].z) : 0), 0)
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z)

/**
 * 걷기 흉내 (moleActor walkStep + roomScene clampRoom 을 줄인 것): 점마다 2cm 씩 다가가고, 걸음마다 방 원 · 가구 밖으로 밀어냄
 * (clampRoom 과 같은 pushOut). 더 다가가지 못하면 멈춤. 멈춘 자리를 돌려줌
 */
function follow(start: Pt, way: Pt[], polys: Poly[]): Pt {
  const p = { ...start }
  const clamp = () => {
    const d = Math.hypot(p.x, p.z); if (d > R) { p.x *= R / d; p.z *= R / d }
    pushOut(p, polys)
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

/**
 * 가장 짧은 길 참값 (구현과 공유하지 않음): 1cm 격자 16방향(가로세로 · 대각선 · 2:1) Dijkstra.
 * - 칸 가운데가 다각형을 칸 대각선 반(0.71cm)만큼 넓힌 것 밖이어야 열림, 지나가는 칸도 모두 열려 있어야 함 →
 *   격자 길은 늘 실제로 걸을 수 있는 길이라 참 최단 거리보다 짧아지지 않음 (16방향이라 곧은 길도 최대 약 2.7% 길게 잼)
 * - 그래서 "길 찾기 길이 ÷ 참값 ≤ 1.03" 이면 길 찾기는 참 최단 거리보다 3% 넘게 길지 않음
 */
function gridRef(polys: Poly[], roomR: number) {
  const H = .01, m = H * Math.SQRT1_2 + 1e-4, c = Math.ceil(roomR / H), n = c * 2 + 1
  const open = new Uint8Array(n * n)
  const depthOut = (x: number, z: number, poly: Poly) => !inPoly({ x, z }, poly, -m)
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = (i - c) * H, z = (j - c) * H
    if (Math.hypot(x, z) <= roomR - m && polys.every((q) => depthOut(x, z, q))) open[i * n + j] = 1
  }
  const steps: { di: number; dj: number; w: number; via: [number, number][] }[] = []
  for (let di = -2; di <= 2; di++) for (let dj = -2; dj <= 2; dj++) {
    const a = Math.abs(di), b = Math.abs(dj)
    if ((!a && !b) || (a === 2 && b !== 1) || (b === 2 && a !== 1)) continue
    const via: [number, number][] = a === 2 ? [[di / 2, 0], [di / 2, dj]] : b === 2 ? [[0, dj / 2], [di, dj / 2]] : a && b ? [[di, 0], [0, dj]] : []
    steps.push({ di, dj, w: Math.hypot(di, dj) * H, via })
  }
  const key = (p: Pt) => (Math.round(p.x / H) + c) * n + Math.round(p.z / H) + c
  return {
    isOpen: (p: Pt) => open[key(p)] === 1,
    from(src: Pt) {
      const g = new Float64Array(n * n).fill(Infinity)
      const hk: number[] = [], hf: number[] = []
      const push = (k: number, f: number) => { let i = hk.length; hk.push(k); hf.push(f); while (i > 0) { const q = (i - 1) >> 1; if (hf[q] <= f) break; hk[i] = hk[q]; hf[i] = hf[q]; i = q } hk[i] = k; hf[i] = f }
      const pop = (): [number, number] => {
        const top: [number, number] = [hk[0], hf[0]], lk = hk.pop()!, lf = hf.pop()!
        if (hk.length) { let i = 0; for (;;) { let q = 2 * i + 1; if (q >= hk.length) break; if (q + 1 < hk.length && hf[q + 1] < hf[q]) q++; if (hf[q] >= lf) break; hk[i] = hk[q]; hf[i] = hf[q]; i = q } hk[i] = lk; hf[i] = lf }
        return top
      }
      const k0 = key(src); g[k0] = 0; push(k0, 0)
      while (hk.length) {
        const [k, f] = pop()
        if (f > g[k]) continue
        const i = Math.floor(k / n), j = k % n
        for (const st of steps) {
          const u = i + st.di, v = j + st.dj
          if (u < 0 || v < 0 || u >= n || v >= n || !open[u * n + v] || st.via.some(([a, b]) => !open[(i + a) * n + j + b])) continue
          if (f + st.w < g[u * n + v]) { g[u * n + v] = f + st.w; push(u * n + v, f + st.w) }
        }
      }
      return (p: Pt) => g[key(p)]
    },
  }
}

describe('땅굴 방 길 찾기', () => {
  it('막힌 게 없으면 곧장 (한 점)', () => {
    expect(planPath({ x: -1, z: 1 }, { x: 1, z: 1 }, BOX, R)).toEqual([{ x: 1, z: 1 }])
  })

  it('버그 재현: 목 방에서 탁자 뒤로 가면 예전(곧장 + 밀어내기)은 탁자에 막히고, 이제는 돌아서 도착함', () => {
    const s = { x: -.9, z: .9 }, g = { x: -.9, z: -2.4 }
    expect(clearPath(s, g, MOCK_ROOM)).toBe(false)
    // KAN-137 전: 모서리 점 그래프가 끊겨 길이 없다고 보고(null) 곧장 걸음 → 탁자 앞에서 멈춤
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
      if (Math.hypot(x, z) < R && !MOCK_RECTS.some((r) => inRect(p, r))) free.push(p)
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
    expect(clearPath(s, g, BOX)).toBe(false)
    const way = planPath(s, g, BOX, R)
    expect(way.at(-1)).toEqual(g)
    expect(way.length).toBeLessThanOrEqual(4) // 모퉁이 몇 개만
    expect(walkable(s, way, BOX)).toBe(true)
    // 곧장 거리 3m 보다 조금만 김. 가장 짧은 길 = (−1.5,0)→(−0.5,0.4)→(0.5,0.4)→(1.5,0) = 2·√(1+0.16)+1 ≈ 3.154
    expect(len(s, way)).toBeLessThan(3.16)
    expect(dist(follow(s, way, BOX), g)).toBeLessThan(.01)
  })

  it('짧은 쪽으로 돎 (가구가 아래로 치우쳐 있으면 위로)', () => {
    const r: Rect = { x0: -.5, x1: .5, z0: -.2, z1: 1.2 }
    const way = planPath({ x: -1.5, z: .3 }, { x: 1.5, z: .3 }, P([r]), R)
    expect(way.slice(0, -1).every((p) => p.z < 0)).toBe(true)
  })

  it('U자(오목한) 가구 안에서 등 뒤로 가면 입구로 나와 돌아감', () => {
    // 입구가 아래(-z), 바닥이 위(+z) 인 U. 안쪽에서 U 바닥 너머로
    const u = P([
      { x0: -1, x1: -.7, z0: -.6, z1: .8 }, { x0: .7, x1: 1, z0: -.6, z1: .8 }, { x0: -1, x1: 1, z0: .5, z1: .8 },
    ])
    const s = { x: 0, z: .2 }, g = { x: 0, z: 1.6 }
    const way = planPath(s, g, u, R)
    expect(way.at(-1)).toEqual(g)
    expect(walkable(s, way, u)).toBe(true)
    expect(way.some((p) => p.z < -.6 + 1e-9)).toBe(true) // 입구 밖(U 끝 -0.6)까지 나옴
    expect(dist(follow(s, way, u), g)).toBeLessThan(.01)
  })

  it('가구 여러 개가 겹쳐 만든 ㄱ자 구석에 갇히지 않음', () => {
    const l = P([{ x0: -.3, x1: 1.2, z0: -.3, z1: .3 }, { x0: -.3, x1: .3, z0: -.3, z1: 1.4 }])
    const s = { x: .8, z: .9 }, g = { x: -.9, z: -.9 } // 구석 안쪽 → ㄱ자 바깥 반대편
    const way = planPath(s, g, l, R)
    expect(way.at(-1)).toEqual(g)
    expect(walkable(s, way, l)).toBe(true)
    expect(dist(follow(s, way, l), g)).toBeLessThan(.01)
  })

  it('좁은 틈(0.1m)으로 지나감 (예전 모서리 점은 0.12m 밖에 찍혀 틈 안에서 빠졌음)', () => {
    const ab = P([{ x0: -.5, x1: .5, z0: -2.5, z1: -.05 }, { x0: -.5, x1: .5, z0: .05, z1: 2.5 }])
    const s = { x: -1, z: .6 }, g = { x: 1, z: -.6 }
    const way = planPath(s, g, ab, R)
    expect(way.at(-1)).toEqual(g)
    expect(walkable(s, way, ab)).toBe(true)
    expect(len(s, way)).toBeLessThan(2.6) // 바깥(방 끝)으로 돌면 5m 넘음
    expect(dist(follow(s, way, ab), g)).toBeLessThan(.01)
  })

  it('대각선으로 가구 모서리를 가로지르지 않음 (겹친 두 가구가 대각선으로 막은 곳)', () => {
    // 오른쪽 아래 · 왼쪽 위 가구가 원점 근처에서 조금 겹침 → 왼쪽 아래와 오른쪽 위는 이어지지 않음
    const h = CELL
    const d = P([{ x0: .4 * h, x1: 4, z0: -4, z1: .6 * h }, { x0: -4, x1: .6 * h, z0: .4 * h, z1: 4 }])
    const s = { x: -1, z: -1 }, g = { x: 1, z: 1 }
    const way = planPath(s, g, d, R)
    expect(walkable(s, way, d)).toBe(true)
    const end = way.at(-1)!
    expect(end.x < .4 * h && end.z < .4 * h).toBe(true) // 왼쪽 아래에 머묾
    expect(dist(end, { x: 0, z: 0 })).toBeLessThan(.1) // 막힌 곳 바로 앞(가장 가까운 곳)까지는 감
  })

  it('갈 수 없는 곳(사방이 막힘)이면 가장 가까운 곳까지 가서 멈추고, 다시 눌러도 떨지 않음', () => {
    const g = { x: 0, z: 0 }
    const ring = P([
      { x0: -1, x1: 1, z0: -1, z1: -.3 }, { x0: -1, x1: 1, z0: .3, z1: 1 },
      { x0: -1, x1: -.3, z0: -1, z1: 1 }, { x0: .3, x1: 1, z0: -1, z1: 1 },
    ])
    const s = { x: 2, z: .5 }
    const way = planPath(s, g, ring, R)
    expect(way.length).toBeGreaterThan(0)
    const end = way.at(-1)!
    expect(walkable(s, way, ring)).toBe(true)
    expect(ring.some((r) => inPoly(end, r))).toBe(false)
    expect(Math.abs(dist(end, g) - 1)).toBeLessThan(CELL * 2) // 고리 바깥 변(원점에서 1m)에 붙음
    expect(dist(follow(s, way, ring), end)).toBeLessThan(.01)
    // 그 자리에서 또 누르면 움직이지 않음
    expect(planPath(end, g, ring, R)).toEqual([])
  })

  it('도착점이 가구 안이면 가구 가장자리 가장 가까운 곳까지', () => {
    const s = { x: -1.5, z: 0 }, g = { x: .3, z: 0 } // box 안 (오른쪽 변 쪽)
    const way = planPath(s, g, BOX, R)
    const end = way.at(-1)!
    expect(inRect(end, box)).toBe(false)
    expect(walkable(s, way, BOX)).toBe(true)
    expect(dist(end, { x: .5, z: 0 })).toBeLessThan(CELL * 2) // 오른쪽 변 가운데
  })

  it('경계 위 점(clampRoom 이 변으로 민 도착점)은 막힌 것으로 안 봄', () => {
    const g = { x: .5, z: 0 } // box 오른쪽 변 위
    expect(planPath({ x: 1.5, z: 0 }, g, BOX, R)).toEqual([g])
  })

  it('가구 안에서 출발해도 빠져나옴 (일어난 자리가 방석 발자리 안일 때)', () => {
    const s = { x: 0, z: 0 }
    expect(planPath(s, { x: 1.5, z: 0 }, BOX, R)).toEqual([{ x: 1.5, z: 0 }])
    // 빠져나간 뒤 다른 가구를 돌아야 하는 경우도
    const two = P([box, { x0: .8, x1: 1.1, z0: -1, z1: 1 }])
    const way = planPath(s, { x: 1.6, z: 0 }, two, R)
    expect(way.at(-1)).toEqual({ x: 1.6, z: 0 })
    expect(walkable(s, way, two)).toBe(true)
  })

  it('방 밖 점은 안 씀 (벽에 붙은 가구는 안쪽으로 돎)', () => {
    const wall = P([{ x0: -.6, x1: .6, z0: -2.9, z1: -1.6 }]) // 뒤쪽 벽에 붙은 침대 같은 것
    const s = { x: -1.4, z: -1.9 }, g = { x: 1.4, z: -1.9 }
    const way = planPath(s, g, wall, R)
    expect(way.at(-1)).toEqual(g)
    for (const p of way) expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(R + 1e-9)
    expect(walkable(s, way, wall)).toBe(true)
  })

  it('가구 20개여도 빠름 (클릭 한 번)', () => {
    const polys: Poly[] = []
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2, r = 1.2 + (i % 3) * .5
      polys.push(boxPoly(Math.cos(a) * r, Math.sin(a) * r, .2, .2, a, .1))
    }
    // 처음 한 번 (장애물 판이 바뀐 때: 노드 만들기 + 보이는지 계산)도 빠름
    let t0 = performance.now()
    planPath({ x: -2.4, z: .3 }, { x: 2.4, z: -.3 }, polys, R)
    expect(performance.now() - t0).toBeLessThan(20)
    t0 = performance.now()
    for (let i = 0; i < 20; i++) planPath({ x: -2.4, z: .3 }, { x: 2.4, z: -.3 }, polys, R)
    expect((performance.now() - t0) / 20).toBeLessThan(5)
  })
  /* ---------- KAN-138 ---------- */

  it('버그 재현(KAN-138): 0.5cm 틈으로 가면 0.81m 인데 KAN-137 격자는 4.64m 를 돌았음', () => {
    // 3 번(원탁 십자 세로) 위 변과 9 번 발자리 아래 변 사이 0.5cm 틈. 4cm 격자에서는 칸 가운데가 틈에 안 들어가 벽으로 봤음
    expect(MOCK_RECTS[9].z0 - MOCK_RECTS[3].z1).toBeCloseTo(.005, 5)
    const s = { x: .03, z: 1.04 }, g = { x: .66, z: .71 }
    const way = planPath(s, g, MOCK_ROOM, R)
    expect(way.at(-1)).toEqual(g)
    expect(walkable(s, way, MOCK_ROOM)).toBe(true)
    expect(Math.abs(len(s, way) / .81 - 1)).toBeLessThan(.03)
    expect(dist(follow(s, way, MOCK_ROOM), g)).toBeLessThan(.01)
  })

  it('가장 짧은 길: 목 방의 무작위 쌍에서 따로 구한 참값보다 3% 넘게 길지 않음', () => {
    const ref = gridRef(MOCK_ROOM, R)
    let seed = 138
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    // 참값 격자에서 열린 칸 가운데를 출발 · 도착점으로 (참값과 같은 점)
    const pick = (): Pt => {
      for (;;) {
        const p = { x: Math.round((rand() * 2 - 1) * R * 100) / 100, z: Math.round((rand() * 2 - 1) * R * 100) / 100 }
        if (ref.isOpen(p)) return p
      }
    }
    const goals = Array.from({ length: 40 }, pick)
    let n = 0, worst = 0, sum = 0
    for (let k = 0; k < 10; k++) {
      const s = pick(), d = ref.from(s)
      for (const g of goals) {
        const r = d(g)
        if (!isFinite(r) || r < .05) continue // 참값 격자에서 못 가는 쌍(참값 격자가 더 좁게 막음) · 같은 점은 뺌
        const way = planPath(s, g, MOCK_ROOM, R)
        expect(way.at(-1)).toEqual(g) // 참값 격자로 갈 수 있으면 길 찾기도 도착
        expect(walkable(s, way, MOCK_ROOM)).toBe(true)
        const ratio = len(s, way) / r
        worst = Math.max(worst, ratio); sum += ratio; n++
      }
    }
    expect(n).toBeGreaterThan(200)
    expect(worst).toBeLessThanOrEqual(1.03)
    expect(sum / n).toBeLessThan(1) // 16방향 격자는 곧은 길도 조금 길게 잼 (최대 약 2.7%) → 평균은 1 보다 작음
  })

  it('목 방에서 길 한 번 정하는 데 5ms 안쪽 (장애물 판이 바뀐 첫 번째도)', () => {
    const pts: Pt[] = []
    for (let x = -2.5; x <= 2.5; x += .5) for (let z = -2.5; z <= 2.5; z += .5) {
      const p = { x, z }
      if (Math.hypot(x, z) < R && !MOCK_ROOM.some((q) => inPoly(p, q))) pts.push(p)
    }
    // 처음 한 번: 같은 모양인 새 판 (좌표를 아주 조금 바꿔 캐시를 비움)
    const fresh = MOCK_ROOM.map((q) => q.map((v) => ({ x: v.x + 1e-7, z: v.z })))
    let t0 = performance.now()
    planPath(pts[0], pts.at(-1)!, fresh, R)
    expect(performance.now() - t0).toBeLessThan(15)
    t0 = performance.now()
    let n = 0
    for (const a of pts) for (const b of pts) if (a !== b) { planPath(a, b, MOCK_ROOM, R); n++ }
    expect((performance.now() - t0) / n).toBeLessThan(5)
  })

  it('45° 돌린 가구는 돌린 사각형만 막음 (예전 축 상자 안이지만 사각형 밖인 곳으로 감)', () => {
    // 길이 1m · 폭 0.2m 판을 45° 돌림 → 축 상자는 0.85m 정사각형
    const plank = boxPoly(0, 0, .5, .1, Math.PI / 4)
    const aabb: Rect = { x0: Math.min(...plank.map((p) => p.x)), x1: Math.max(...plank.map((p) => p.x)), z0: Math.min(...plank.map((p) => p.z)), z1: Math.max(...plank.map((p) => p.z)) }
    const g = { x: .3, z: .3 }
    expect(inRect(g, aabb)).toBe(true) // 예전 발자리라면 막힌 곳
    expect(inPoly(g, plank)).toBe(false)
    expect(planPath({ x: 1, z: 1 }, g, [plank], R)).toEqual([g])
    expect(planPath({ x: 1, z: 1 }, g, P([aabb]), R).at(-1)).not.toEqual(g) // 축 상자면 가장자리에서 멈춤
    // 판을 가로지르는 길은 막히고, 판 끝을 돌아감
    const s = { x: .6, z: .6 }, t = { x: -.6, z: -.6 }
    expect(clearPath(s, t, [plank])).toBe(false)
    const way = planPath(s, t, [plank], R)
    expect(way.at(-1)).toEqual(t)
    expect(walkable(s, way, [plank])).toBe(true)
    expect(len(s, way)).toBeLessThan(len(s, planPath(s, t, P([aabb]), R)))
  })

  it('boxPoly 는 three 의 rotation.y 와 같은 방향으로 돌리고, pad 팔각형은 둥근 몸 자리를 감쌈', () => {
    const ry = .7, hw = .5, hd = .2, pad = .25
    const o = new THREE.Object3D(); o.position.set(1, 0, 2); o.rotation.y = ry; o.updateMatrixWorld()
    const corners = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, z]) => new THREE.Vector3(x, 0, z).applyMatrix4(o.matrixWorld))
    const poly = boxPoly(1, 2, hw, hd, ry)
    corners.forEach((c, i) => { expect(poly[i].x).toBeCloseTo(c.x, 9); expect(poly[i].z).toBeCloseTo(c.z, 9) })
    // 사각형에서 pad 보다 조금 덜 떨어진 점은 모두 팔각형 안, 모서리 쪽으로 pad·√2 떨어진 점(축 상자로 넓히면 막히던 곳)은 밖
    const oct = boxPoly(1, 2, hw, hd, ry, pad)
    const local = (x: number, z: number) => new THREE.Vector3(x, 0, z).applyMatrix4(o.matrixWorld)
    for (let a = 0; a < Math.PI * 2; a += .1) {
      const cx = Math.cos(a) >= 0 ? hw : -hw, cz = Math.sin(a) >= 0 ? hd : -hd, p = local(cx + Math.cos(a) * pad * .99, cz + Math.sin(a) * pad * .99)
      expect(inPoly({ x: p.x, z: p.z }, oct, 0)).toBe(true)
    }
    const far = local(hw + pad * .9, hd + pad * .9)
    expect(inPoly({ x: far.x, z: far.z }, oct, 0)).toBe(false)
  })

  it('집주인 두더지는 원을 감싸는 정팔각형 (KAN-137 의 큰 네모보다 덜 돎)', () => {
    const r = .36 * 2.1, oct = ngonPoly(0, 0, r, 8)
    // 원(clampRoom 이 미는 곳)은 팔각형 안
    for (let a = 0; a < Math.PI * 2; a += .05) expect(inPoly({ x: Math.cos(a) * r * .999, z: Math.sin(a) * r * .999 }, oct, 0)).toBe(true)
    // 네모 모서리 쪽(원점에서 1.2r, 45°)은 막지 않음
    const g = { x: r * .85, z: r * .85 }
    expect(planPath({ x: 2, z: 2 }, g, [oct], R)).toEqual([g])
    // 옆으로 지나가기: 원을 도는 가장 짧은 길(약 3.39m)보다 조금만 김. 네모면 약 3.63m
    const s = { x: -1.5, z: 0 }, t = { x: 1.5, z: 0 }
    const way = planPath(s, t, [oct], R)
    expect(way.at(-1)).toEqual(t)
    expect(walkable(s, way, [oct])).toBe(true)
    const square = rectPoly({ x0: -r, x1: r, z0: -r, z1: r })
    const L = len(s, way)
    expect(L).toBeGreaterThan(3.38)
    expect(L).toBeLessThan(3.45)
    expect(len(s, planPath(s, t, [square], R))).toBeGreaterThan(3.6)
  })

  it('pushOut: 돌린 발자리 안의 점은 가장 가까운 변으로 밀려나고, 길 찾기는 그 점을 막힌 곳으로 안 봄', () => {
    const f = boxPoly(0, 0, .5, .3, .4, .2)
    const p = { x: .1, z: .05 }
    expect(inPoly(p, f)).toBe(true)
    pushOut(p, [f])
    expect(inPoly(p, f, 1e-6)).toBe(false)
    expect(Math.hypot(p.x - .1, p.z - .05)).toBeLessThan(.6)
    expect(planPath({ x: 2, z: 0 }, p, [f], R).at(-1)).toEqual(p) // 경계 위 도착점
  })
})
