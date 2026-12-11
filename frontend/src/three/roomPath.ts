/**
 * 땅굴 방 길 찾기 (2026-11-18 처음, 2026-12-11 격자 A* 로 바꿈)
 *
 * 2026-11-18 판은 가구 사각형 모서리에서 CORNER(0.12m) 밖에 점을 찍고 서로 보이는 점끼리 이은 그래프(가시성 그래프)를 썼음.
 * 실제 방에서는 가구 발자리(두더지 반지름만큼 넓힌 사각형)가 서로 겹치거나 0.12m 보다 가깝게 붙고 벽에도 닿아서,
 * 모서리 점 대부분(목 방 기준 52개 중 32개)이 "다른 가구 안" 이나 "방 밖" 이라 빠졌음 → 그래프가 끊겨 null →
 * 부르는 쪽(moleActor walkStep)이 예전처럼 곧장 걸어가다 clampRoom 에 밀려 가구에 붙어 멈춤 (2026-12-11 사용자 제보 "돌아서 가지 못하고 계속 직진").
 *
 * 이제:
 * - 방(반지름 roomR 원)을 CELL(4cm) 격자로 나눠 칸마다 막힘(원 밖 · 사각형 안)을 미리 칠해 둠 (같은 장애물이면 다시 안 칠함)
 * - 8방향 A*. 대각선은 옆 두 칸이 다 열려 있을 때만 (모서리를 파고들지 않음)
 * - 도착점에 갈 수 없으면(가구 안 · 다른 칸에 갇힘) 갈 수 있는 칸 중 도착점에 가장 가까운 칸으로
 * - 갈 데가 없으면(지금 자리가 가장 가까움) 빈 길 [] → 부르는 쪽은 제자리에서 멈춤 (떨지 않음)
 * - 격자 길은 줄 당기기(string pulling)로 펴서 곧게 갈 수 있는 데는 곧게: 연속 좌표 그대로 clearPath 로 확인
 * - 걷는 동안(moleActor walkStep)은 다음 점이 바로 보이면 앞당겨 넘어가서 모서리를 살짝 둥글게 돎
 *
 * three 없이 순수 함수 (시험: src/tests/room-path.test.ts)
 */

export interface Rect { x0: number; x1: number; z0: number; z1: number }
export interface Pt { x: number; z: number }

/** 격자 한 칸 (m). 가구 사이 4cm 넘는 틈은 지나감. 방(반지름 2.75m)이 139×139 칸 */
export const CELL = .04
/** 경계 위에 있는 점(clampRoom 이 변으로 밀어낸 점)은 막힌 것으로 안 봄 */
const EDGE = 1e-3
/** 갈 수 있는 가장 가까운 곳이 지금 자리보다 이만큼도 안 가까우면 움직이지 않음 (m) */
const STAY = .05

const inside = (p: Pt, r: Rect, e = EDGE) => p.x > r.x0 + e && p.x < r.x1 - e && p.z > r.z0 + e && p.z < r.z1 - e

/** 선분 a→b 가 사각형 안쪽(경계에서 EDGE 만큼 줄인 것)을 지나는지 (Liang–Barsky) */
function crosses(a: Pt, b: Pt, r: Rect): boolean {
  const x0 = r.x0 + EDGE, x1 = r.x1 - EDGE, z0 = r.z0 + EDGE, z1 = r.z1 - EDGE
  if (x0 >= x1 || z0 >= z1) return false
  const dx = b.x - a.x, dz = b.z - a.z
  const p = [-dx, dx, -dz, dz], q = [a.x - x0, x1 - a.x, a.z - z0, z1 - a.z]
  let t0 = 0, t1 = 1
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-12) { if (q[i] < 0) return false; continue }
    const t = q[i] / p[i]
    if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t } else { if (t < t0) return false; if (t < t1) t1 = t }
  }
  return t1 > t0
}

/**
 * a 에서 b 로 곧장 갈 수 있는지. a 나 b 가 이미 들어가 있는 사각형은 무시 (그 안에서 빠져나오는 길은 막지 않음:
 * 일어난 자리가 방석 발자리 안이거나, 겹친 발자리 때문에 clampRoom 이 다 못 밀어낸 경우)
 * 방은 둥근 볼록 모양이라 방 안의 두 점을 잇는 선은 늘 방 안 → 벽은 따로 안 봄
 */
export function clearPath(a: Pt, b: Pt, rects: readonly Rect[]): boolean {
  for (const r of rects) {
    if (inside(a, r) || inside(b, r)) continue
    if (crosses(a, b, r)) return false
  }
  return true
}

/* ---------- 격자 ---------- */

interface Grid { n: number; c: number; open: Uint8Array }
let cached: { key: string; grid: Grid } | null = null

/** 장애물이 같으면(가구를 옮기거나 집주인이 움직이지 않았으면) 지난 격자를 그대로 씀 */
function gridFor(rects: readonly Rect[], roomR: number): Grid {
  let key = `${roomR}`
  for (const r of rects) key += `|${r.x0},${r.x1},${r.z0},${r.z1}`
  if (cached && cached.key === key) return cached.grid
  const c = Math.ceil(roomR / CELL), n = c * 2 + 1
  const open = new Uint8Array(n * n)
  for (let i = 0; i < n; i++) {
    const x = (i - c) * CELL
    for (let j = 0; j < n; j++) {
      const z = (j - c) * CELL
      if (Math.hypot(x, z) > roomR) continue
      const p = { x, z }
      // 칸은 선분 검사(crosses, EDGE 만큼 줄인 사각형)보다 조금 넓게 막음 → 열린 칸끼리 잇는 선은 늘 clearPath 를 통과 (경계 위 소수점 오차)
      if (rects.some((r) => inside(p, r, EDGE / 2))) continue
      open[i * n + j] = 1
    }
  }
  const grid: Grid = { n, c, open }
  cached = { key, grid }
  return grid
}

const px = (g: Grid, k: number): Pt => ({ x: (Math.floor(k / g.n) - g.c) * CELL, z: ((k % g.n) - g.c) * CELL })

/** f 값이 작은 칸부터 꺼내는 이진 힙 */
class Heap {
  private k: number[] = []; private f: number[] = []
  get size() { return this.k.length }
  push(k: number, f: number) {
    const a = this.k, b = this.f; let i = a.length; a.push(k); b.push(f)
    while (i > 0) { const p = (i - 1) >> 1; if (b[p] <= f) break; a[i] = a[p]; b[i] = b[p]; i = p }
    a[i] = k; b[i] = f
  }
  pop(): number {
    const a = this.k, b = this.f, top = a[0], lk = a.pop()!, lf = b.pop()!
    if (a.length) {
      let i = 0; const m = a.length
      for (;;) {
        let s = i * 2 + 1; if (s >= m) break
        if (s + 1 < m && b[s + 1] < b[s]) s++
        if (b[s] >= lf) break
        a[i] = a[s]; b[i] = b[s]; i = s
      }
      a[i] = lk; b[i] = lf
    }
    return top
  }
}

const DIRS: [number, number, number][] = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]]

/** 격자 점들을 줄 당기기로 폄: 앞에서부터 곧장 보이는 데까지 건너뛰고, 남은 점끼리 한 번 더 건너뜀 */
function pull(pts: Pt[], rects: readonly Rect[]): Pt[] {
  const fwd: Pt[] = [pts[0]]
  let i = 0
  while (i < pts.length - 1) {
    let j = i + 1
    while (j + 1 < pts.length && clearPath(pts[i], pts[j + 1], rects)) j++
    fwd.push(pts[j]); i = j
  }
  // 남은 점(보통 몇 개)끼리 가장 먼 보이는 점으로
  const out: Pt[] = [fwd[0]]
  i = 0
  while (i < fwd.length - 1) {
    let j = fwd.length - 1
    while (j > i + 1 && !clearPath(fwd[i], fwd[j], rects)) j--
    out.push(fwd[j]); i = j
  }
  return out
}

/**
 * start → goal 길 (start 는 빼고 도착할 곳까지의 점들).
 * - 곧장 갈 수 있으면 [goal]
 * - 돌아가야 하면 모퉁이 점들 + goal
 * - goal 에 갈 수 없으면(가구 안, 막힌 곳) 갈 수 있는 곳 중 goal 에 가장 가까운 곳이 마지막 점
 * - 지금 자리보다 더 가까이 갈 수 없으면 [] (움직이지 않음)
 * @param roomR 두더지 중심이 갈 수 있는 방 반지름 (clampRoom 과 같은 값)
 */
export function planPath(start: Pt, goal: Pt, rects: readonly Rect[], roomR: number): Pt[] {
  const s: Pt = { x: start.x, z: start.z }, t: Pt = { x: goal.x, z: goal.z }
  const goalOpen = Math.hypot(t.x, t.z) <= roomR + 1e-6 && !rects.some((r) => inside(t, r))
  if (goalOpen && clearPath(s, t, rects)) return [t]

  const g = gridFor(rects, roomR), { n, c, open } = g
  const cellOf = (p: Pt) => {
    const i = Math.round(p.x / CELL) + c, j = Math.round(p.z / CELL) + c
    return { i: Math.max(0, Math.min(n - 1, i)), j: Math.max(0, Math.min(n - 1, j)) }
  }
  const cost = new Float64Array(n * n).fill(Infinity)
  const prev = new Int32Array(n * n).fill(-1)
  const closed = new Uint8Array(n * n)
  const heap = new Heap()
  const hOf = (k: number) => { const p = px(g, k); return Math.hypot(p.x - t.x, p.z - t.z) }
  const seed = (k: number) => {
    const p = px(g, k), d = Math.hypot(p.x - s.x, p.z - s.z)
    if (d < cost[k]) { cost[k] = d; prev[k] = -1; heap.push(k, d + hOf(k)) }
  }

  // 출발: 둘레 칸 중 곧장 갈 수 있는 열린 칸들. 없으면(가구 안에 갇혀 있음) 가장 가까운 열린 칸으로 곧장 빠져나옴
  const sc = cellOf(s)
  for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
    const i = sc.i + di, j = sc.j + dj
    if (i < 0 || j < 0 || i >= n || j >= n) continue
    const k = i * n + j
    if (open[k] && clearPath(s, px(g, k), rects)) seed(k)
  }
  if (!heap.size) {
    let best = -1, bd = Infinity
    for (let k = 0; k < n * n; k++) {
      if (!open[k]) continue
      const p = px(g, k), d = Math.hypot(p.x - s.x, p.z - s.z)
      if (d < bd) { bd = d; best = k }
    }
    if (best < 0) return []
    seed(best)
  }

  // A*. 도착 = goal 이 열려 있고 그 칸 둘레에서 goal 이 곧장 보이는 칸. 못 닿으면 꺼낸 칸 중 goal 에 가장 가까운 칸
  const gc = cellOf(t)
  let end = -1, near = -1, nearD = Infinity
  while (heap.size) {
    const k = heap.pop()
    if (closed[k]) continue
    closed[k] = 1
    const i = Math.floor(k / n), j = k % n
    const hd = hOf(k)
    if (hd < nearD - 1e-9) { nearD = hd; near = k }
    if (goalOpen && Math.abs(i - gc.i) <= 1 && Math.abs(j - gc.j) <= 1 && clearPath(px(g, k), t, rects)) { end = k; break }
    for (const [di, dj, w] of DIRS) {
      const u = i + di, v = j + dj
      if (u < 0 || v < 0 || u >= n || v >= n) continue
      const m = u * n + v
      if (!open[m] || closed[m]) continue
      // 대각선은 옆 두 칸이 다 열려 있어야 (가구 모서리를 가로지르지 않음)
      if (di && dj && (!open[u * n + j] || !open[i * n + v])) continue
      const d = cost[k] + w * CELL
      if (d >= cost[m]) continue
      cost[m] = d; prev[m] = k; heap.push(m, d + hOf(m))
    }
  }

  const last = end >= 0 ? end : near
  if (last < 0) return []
  const cells: Pt[] = []
  for (let k = last; k >= 0; k = prev[k]) cells.unshift(px(g, k))
  const pts = [s, ...cells]
  if (end >= 0) pts.push(t)
  else {
    // 못 가는 곳: 지금 자리가 이미 가장 가까운 곳과 비슷하면 움직이지 않음
    const now = Math.hypot(s.x - t.x, s.z - t.z)
    if (now - nearD < STAY) return []
  }
  return pull(pts, rects).slice(1)
}
