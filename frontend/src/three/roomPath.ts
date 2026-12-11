/**
 * 땅굴 방 길 찾기 (2026-11-18 처음, 2026-12-11 격자 A*, 2026-12-11 KAN-138 연속 공간 가시성 그래프)
 *
 * KAN-137 의 4cm 격자 A* 는 칸 가운데가 사각형 밖이어야 열린 칸이라, 4cm 보다 좁은 틈(발자리끼리 0.5cm 떨어진 곳)을 벽으로 봤음.
 * 목 방에서 (0.03, 1.04) → (0.66, 0.71) 이 0.81m 면 가는데 4.64m 를 돌았음 (사용자 제보 "최적 경로로 가지 않고 멀리 돌아감").
 *
 * 이제 (격자 없이 연속 좌표):
 * - 장애물은 볼록 다각형. 회전한 가구는 회전한 사각형(모서리를 깎은 팔각형), 집주인 두더지는 원을 감싸는 정팔각형
 * - 점(노드): 출발 · 도착, 다각형 꼭짓점을 바깥으로 PUSH(2mm) 민 점(다른 다각형 안이면 뺌, 방 밖이면 방 안으로 당김), 방 벽 원 위 점 WALL_N 개
 * - 두 점 사이 선분이 어떤 다각형 안쪽도 지나지 않으면 이음(가시성 그래프). 꼭짓점끼리 보이는지는 장애물이 같으면 기억해 둠
 * - A* 로 가장 짧은 길. 볼록 다각형 장애물 사이의 가장 짧은 길은 다각형 꼭짓점에서만 꺾이므로 이 그래프 위의 길이 곧 가장 짧은 길
 * - 도착점에 갈 수 없으면(가구 안 · 막힌 곳) 갈 수 있는 곳 중 도착점에 가장 가까운 곳(다각형 변 위 · 벽 위)으로
 * - 지금 자리보다 STAY 넘게 가까워지지 않으면 빈 길 [] → 부르는 쪽은 제자리에서 멈춤 (떨지 않음)
 * - 걷는 동안(moleActor walkStep)은 다음 점이 바로 보이면 앞당겨 넘어가서 모서리를 살짝 둥글게 돎
 * - 두더지를 가구 밖으로 밀어내는 것(roomScene clampRoom)도 같은 다각형(pushOut)
 *
 * three 없이 순수 함수 (시험: src/tests/room-path.test.ts)
 */

export interface Pt { x: number; z: number }
/** 축에 나란한 사각형 (시험 · 원탁 십자) */
export interface Rect { x0: number; x1: number; z0: number; z1: number }
/** 볼록 다각형 (꼭짓점 순서는 시계 · 반시계 아무 쪽이나) */
export type Poly = readonly Pt[]

/** 경계 위에 있는 점(pushOut 이 변으로 밀어낸 점)은 막힌 것으로 안 봄. 선분 검사도 다각형을 이만큼 줄여서 함 (m) */
const EDGE = 1e-3
/** 꼭짓점 · 변 위 점을 다각형 밖으로 미는 거리 (m). EDGE 보다 커야 꼭짓점끼리 잇는 선이 다각형을 스치지 않음 */
const PUSH = 2e-3
/** 벽 위 점은 방 반지름보다 이만큼 안쪽 (m) */
const HAIR = 2e-3
/** 갈 수 있는 가장 가까운 곳이 지금 자리보다 이만큼도 안 가까우면 움직이지 않음 (m) */
const STAY = .05
/**
 * 방 벽 원 위에 찍는 점 수 (5.4° 마다, 약 27cm 간격). 볼록한 방 안에서는 가장 짧은 길이 벽을 따라 휘지 않아 보통은 안 쓰이고,
 * 꼭짓점을 방 안으로 당긴 자리가 막혔을 때 벽과 가구 사이로 지나는 길 · 갈 수 없는 도착점의 가장 가까운 벽 자리를 받쳐 줌.
 * 목 방 150점 쌍 22,350개에서 0 · 32 · 64 · 96 · 128 개 모두 길이가 같았음 (128 개 기준 0.1% 넘게 긴 쌍 0)
 */
export const WALL_N = 64

/* ---------- 다각형 만들기 ---------- */

export const rectPoly = (r: Rect): Pt[] => [{ x: r.x0, z: r.z0 }, { x: r.x1, z: r.z0 }, { x: r.x1, z: r.z1 }, { x: r.x0, z: r.z1 }]

/**
 * 가운데 (cx, cz), 반폭 hw(로컬 x) · hd(로컬 z), y 축으로 ry(three rotation.y, 라디안) 돌린 사각형을 pad 만큼 넓힌 발자리.
 * pad > 0 이면 모서리를 45° 로 깎은 팔각형 (사각형을 반지름 pad 원으로 부풀린 둥근 사각형을 감쌈. 모서리에서 √2 배로 튀어나오지 않음)
 */
export function boxPoly(cx: number, cz: number, hw: number, hd: number, ry: number, pad = 0): Pt[] {
  const c = Math.cos(ry), s = Math.sin(ry)
  // three 의 y 축 회전: 로컬 (x, z) → 월드 (c·x + s·z, −s·x + c·z)
  const w = (lx: number, lz: number): Pt => ({ x: cx + c * lx + s * lz, z: cz - s * lx + c * lz })
  if (pad <= 0) return [w(-hw, -hd), w(hw, -hd), w(hw, hd), w(-hw, hd)]
  const t = pad * Math.tan(Math.PI / 8), a = hw + pad, b = hd + pad, at = hw + t, bt = hd + t
  return [w(at, -b), w(a, -bt), w(a, bt), w(at, b), w(-at, b), w(-a, bt), w(-a, -bt), w(-at, -b)]
}

/** 반지름 r 원을 감싸는 정 n 각형 (변이 원에 닿음) */
export function ngonPoly(cx: number, cz: number, r: number, n = 8): Pt[] {
  const rr = r / Math.cos(Math.PI / n)
  return Array.from({ length: n }, (_, k) => {
    const a = (k + .5) * 2 * Math.PI / n
    return { x: cx + rr * Math.cos(a), z: cz + rr * Math.sin(a) }
  })
}

/* ---------- 다각형 계산 ---------- */

/** 미리 계산한 볼록 다각형: 변 i 는 꼭짓점 i → i+1, 바깥 법선 (nx, nz), 안쪽 = nx·x + nz·z < c */
interface Shape { n: number; px: number[]; pz: number[]; nx: number[]; nz: number[]; c: number[]; x0: number; x1: number; z0: number; z1: number }

function compile(p: Poly): Shape | null {
  let cx = 0, cz = 0
  for (const q of p) { cx += q.x; cz += q.z }
  cx /= p.length; cz /= p.length
  const s: Shape = { n: 0, px: [], pz: [], nx: [], nz: [], c: [], x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity }
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz)
    if (l < 1e-9) continue
    let ux = dz / l, uz = -dx / l
    if (ux * (cx - a.x) + uz * (cz - a.z) > 0) { ux = -ux; uz = -uz }
    s.px.push(a.x); s.pz.push(a.z); s.nx.push(ux); s.nz.push(uz); s.c.push(ux * a.x + uz * a.z)
    s.x0 = Math.min(s.x0, a.x); s.x1 = Math.max(s.x1, a.x); s.z0 = Math.min(s.z0, a.z); s.z1 = Math.max(s.z1, a.z)
  }
  s.n = s.px.length
  return s.n >= 3 ? s : null
}

/** 다각형 안으로 들어간 깊이 (가장 가까운 변까지 거리. 밖이면 0 이하) */
function depth(x: number, z: number, s: Shape): number {
  let d = Infinity
  for (let i = 0; i < s.n; i++) { const v = s.c[i] - s.nx[i] * x - s.nz[i] * z; if (v < d) d = v }
  return d
}

const inside = (p: Pt, s: Shape, e = EDGE) =>
  p.x > s.x0 + e && p.x < s.x1 - e && p.z > s.z0 + e && p.z < s.z1 - e && depth(p.x, p.z, s) > e

/** 선분 a→b 가 다각형(변마다 e 만큼 안으로 줄인 것) 안쪽을 지나는 구간 [t0, t1] (Cyrus–Beck). 없으면 null */
function clip(ax: number, az: number, bx: number, bz: number, s: Shape, e: number): [number, number] | null {
  if (Math.max(ax, bx) <= s.x0 + e || Math.min(ax, bx) >= s.x1 - e || Math.max(az, bz) <= s.z0 + e || Math.min(az, bz) >= s.z1 - e) return null
  const dx = bx - ax, dz = bz - az
  let t0 = 0, t1 = 1
  for (let i = 0; i < s.n; i++) {
    const num = s.c[i] - e - s.nx[i] * ax - s.nz[i] * az, den = s.nx[i] * dx + s.nz[i] * dz
    if (Math.abs(den) < 1e-12) { if (num <= 0) return null; continue }
    const t = num / den
    if (den > 0) { if (t < t1) t1 = t } else if (t > t0) t0 = t
    if (t1 <= t0) return null
  }
  return [t0, t1]
}

const crosses = (a: Pt, b: Pt, s: Shape) => clip(a.x, a.z, b.x, b.z, s, EDGE) !== null

/** 선분이 다각형들 중 하나라도 지나는지 (끝점이 안에 있는지는 보지 않음) */
function blocked(a: Pt, b: Pt, shapes: readonly Shape[]): boolean {
  for (const s of shapes) if (crosses(a, b, s)) return true
  return false
}

/* ---------- 장애물 캐시 ---------- */

/** 최근 장애물 판 몇 개 (clampRoom 은 집주인 빼고, 길 찾기는 집주인 넣고 부름) */
const shapeCache: { key: number[]; shapes: Shape[] }[] = []

function shapesOf(polys: readonly Poly[]): Shape[] {
  const key: number[] = [polys.length]
  for (const p of polys) { key.push(p.length); for (const q of p) key.push(q.x, q.z) }
  for (const e of shapeCache) {
    if (e.key.length !== key.length) continue
    let same = true
    for (let i = 0; i < key.length; i++) if (e.key[i] !== key[i]) { same = false; break }
    if (same) return e.shapes
  }
  const shapes: Shape[] = []
  for (const p of polys) { const s = compile(p); if (s) shapes.push(s) }
  shapeCache.unshift({ key, shapes })
  if (shapeCache.length > 4) shapeCache.pop()
  return shapes
}

/** 다각형 변 중 다른 다각형 밖 · 방 안인 부분 (갈 수 없는 도착점의 가장 가까운 곳 후보) */
interface Free { ax: number; az: number; bx: number; bz: number; nx: number; nz: number }

/** 장애물 판 하나의 그래프: 꼭짓점 노드와 노드끼리 보이는지 (0 = 아직 모름, 1 = 보임, 2 = 막힘) */
interface World { shapes: Shape[]; roomR: number; nodes: Pt[]; vis: Int8Array; free: Free[] | null }
let world: World | null = null

function worldOf(shapes: Shape[], roomR: number): World {
  if (world && world.shapes === shapes && world.roomR === roomR) return world
  const nodes: Pt[] = []
  const free = (p: Pt) => !shapes.some((s) => depth(p.x, p.z, s) > 0)
  const lim = roomR - HAIR
  for (const s of shapes) {
    for (let i = 0; i < s.n; i++) {
      // 꼭짓점 i 는 변 i−1 과 변 i 사이. 두 변에서 모두 PUSH 만큼 떨어지게 이등분선으로 밂
      const j = (i + s.n - 1) % s.n
      let bx = s.nx[j] + s.nx[i], bz = s.nz[j] + s.nz[i]
      const bl = Math.hypot(bx, bz)
      if (bl < 1e-9) continue
      bx /= bl; bz /= bl
      const k = PUSH / Math.max(.3, bx * s.nx[i] + bz * s.nz[i])
      const p = { x: s.px[i] + bx * k, z: s.pz[i] + bz * k }
      // 방 밖이면 방 안으로 당김 (벽과 가구 사이 좁은 틈)
      const d = Math.hypot(p.x, p.z)
      if (d > lim) { p.x *= lim / d; p.z *= lim / d }
      if (free(p)) nodes.push(p)
    }
  }
  for (let k = 0; k < WALL_N; k++) {
    const a = k / WALL_N * Math.PI * 2, p = { x: Math.cos(a) * lim, z: Math.sin(a) * lim }
    if (free(p)) nodes.push(p)
  }
  world = { shapes, roomR, nodes, vis: new Int8Array(nodes.length * nodes.length), free: null }
  return world
}

function freeParts(w: World): Free[] {
  if (w.free) return w.free
  const out: Free[] = []
  const rr = w.roomR - HAIR - PUSH, MARGIN = 3e-3
  for (const s of w.shapes) {
    for (let i = 0; i < s.n; i++) {
      const ax = s.px[i], az = s.pz[i], bx = s.px[(i + 1) % s.n], bz = s.pz[(i + 1) % s.n]
      const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz)
      // 방 원 안 구간
      const A = dx * dx + dz * dz, B = 2 * (ax * dx + az * dz), C = ax * ax + az * az - rr * rr, D = B * B - 4 * A * C
      if (D <= 0) continue
      const sq = Math.sqrt(D)
      let parts: [number, number][] = [[Math.max(0, (-B - sq) / (2 * A)), Math.min(1, (-B + sq) / (2 * A))]]
      if (parts[0][1] <= parts[0][0]) continue
      // 다른 다각형 안 구간을 뺌
      for (const o of w.shapes) {
        if (o === s || !parts.length) continue
        const cut = clip(ax, az, bx, bz, o, 0)
        if (!cut) continue
        const next: [number, number][] = []
        for (const [u, v] of parts) {
          if (cut[1] <= u || cut[0] >= v) { next.push([u, v]); continue }
          if (cut[0] > u) next.push([u, cut[0]])
          if (cut[1] < v) next.push([cut[1], v])
        }
        parts = next
      }
      const m = MARGIN / l
      for (let [u, v] of parts) {
        if (u > 0) u += m
        if (v < 1) v -= m
        if (v > u) out.push({ ax: ax + dx * u, az: az + dz * u, bx: ax + dx * v, bz: az + dz * v, nx: s.nx[i], nz: s.nz[i] })
      }
    }
  }
  w.free = out
  return out
}

/* ---------- 공개 함수 ---------- */

/**
 * a 에서 b 로 곧장 갈 수 있는지. a 나 b 가 이미 들어가 있는 다각형은 무시 (그 안에서 빠져나오는 길은 막지 않음:
 * 일어난 자리가 방석 발자리 안이거나, 겹친 발자리 때문에 clampRoom 이 다 못 밀어낸 경우)
 * 방은 둥근 볼록 모양이라 방 안의 두 점을 잇는 선은 늘 방 안 → 벽은 따로 안 봄
 */
export function clearPath(a: Pt, b: Pt, polys: readonly Poly[]): boolean {
  for (const s of shapesOf(polys)) {
    if (inside(a, s) || inside(b, s)) continue
    if (crosses(a, b, s)) return false
  }
  return true
}

/**
 * p 가 다각형 안이면 가장 가까운 변으로 밀어냄 (p 를 바꿔서 돌려줌). 겹친 다각형 때문에 다른 다각형 안으로 밀릴 수 있어 두 번 돎.
 * roomScene clampRoom 이 씀: 길 찾기와 같은 다각형이라 방향키 걷기 · 밀어내기 · 길 찾기가 어긋나지 않음
 */
export function pushOut<P extends Pt>(p: P, polys: readonly Poly[]): P {
  const shapes = shapesOf(polys)
  for (let k = 0; k < 2; k++) {
    for (const s of shapes) {
      if (p.x <= s.x0 || p.x >= s.x1 || p.z <= s.z0 || p.z >= s.z1) continue
      // 볼록 다각형 안의 점에서 가장 가까운 경계 점 = 가장 가까운 변 직선에 내린 수선의 발
      let d = Infinity, m = -1
      for (let i = 0; i < s.n; i++) { const v = s.c[i] - s.nx[i] * p.x - s.nz[i] * p.z; if (v < d) { d = v; m = i } }
      if (d > 0) { p.x += s.nx[m] * d; p.z += s.nz[m] * d }
    }
  }
  return p
}

/** f 값이 작은 노드부터 꺼내는 이진 힙 */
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

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z)

/**
 * start → goal 가장 짧은 길 (start 는 빼고 도착할 곳까지의 점들).
 * - 곧장 갈 수 있으면 [goal]
 * - 돌아가야 하면 모퉁이 점들(가구 꼭짓점에서 2mm 밖) + goal
 * - goal 에 갈 수 없으면(가구 안, 막힌 곳) 갈 수 있는 곳 중 goal 에 가장 가까운 곳이 마지막 점
 * - 지금 자리보다 더 가까이 갈 수 없으면 [] (움직이지 않음)
 * @param polys 볼록 다각형 장애물 (두더지 중심이 들어가면 안 되는 곳. 몸 두께만큼 넓힌 것)
 * @param roomR 두더지 중심이 갈 수 있는 방 반지름 (clampRoom 과 같은 값)
 */
export function planPath(start: Pt, goal: Pt, polys: readonly Poly[], roomR: number): Pt[] {
  const s: Pt = { x: start.x, z: start.z }, t: Pt = { x: goal.x, z: goal.z }
  const shapes = shapesOf(polys)
  const goalOpen = Math.hypot(t.x, t.z) <= roomR + 1e-6 && !shapes.some((q) => inside(t, q))
  const sShapes = shapes.filter((q) => !inside(s, q)) // 출발점이 들어가 있는 다각형은 무시
  if (goalOpen && !blocked(s, t, sShapes)) return [t]

  const w = worldOf(shapes, roomR), { nodes, vis } = w, N = nodes.length, S = N, T = N + 1
  const pt = (k: number) => (k === S ? s : k === T ? t : nodes[k])
  const visS = new Int8Array(N), visT = new Int8Array(N)
  /** 노드 u(또는 출발점) 에서 노드 v 가 보이는지 (기억해 둠) */
  const see = (u: number, v: number): boolean => {
    if (u === S) { if (!visS[v]) visS[v] = blocked(s, nodes[v], sShapes) ? 2 : 1; return visS[v] === 1 }
    const k = u * N + v
    if (!vis[k]) vis[k] = vis[v * N + u] = blocked(nodes[u], nodes[v], shapes) ? 2 : 1
    return vis[k] === 1
  }
  const seeT = (u: number): boolean => {
    if (u === S) return false // 위에서 곧장 안 보였음
    if (!visT[u]) visT[u] = blocked(nodes[u], t, shapes) ? 2 : 1
    return visT[u] === 1
  }

  // A*. goal 에 못 가면 heap 이 빌 때까지 = 출발점에서 갈 수 있는 노드를 다 닫음
  const g = new Float64Array(N + 2).fill(Infinity), prev = new Int32Array(N + 2).fill(-1), closed = new Uint8Array(N + 2)
  const h = (k: number) => (goalOpen ? dist(pt(k), t) : 0)
  const heap = new Heap()
  g[S] = 0; heap.push(S, h(S))
  while (heap.size) {
    const u = heap.pop()
    if (closed[u]) continue
    closed[u] = 1
    if (u === T) break
    const up = pt(u)
    if (goalOpen) {
      const d = g[u] + dist(up, t)
      if (d < g[T] && seeT(u)) { g[T] = d; prev[T] = u; heap.push(T, d) }
    }
    for (let v = 0; v < N; v++) {
      if (closed[v]) continue
      const d = g[u] + dist(up, nodes[v])
      if (d >= g[v] || !see(u, v)) continue
      g[v] = d; prev[v] = u; heap.push(v, d + h(v))
    }
  }

  const chain = (k: number): Pt[] => { const out: Pt[] = []; for (; k >= 0 && k !== S; k = prev[k]) out.unshift(pt(k)); return out }
  if (closed[T]) return chain(T)

  // 못 가는 곳: 갈 수 있는 곳 중 goal 에 가장 가까운 곳. 후보 = 닿은 노드, 다각형 변(다른 다각형 밖) 위 가장 가까운 점, 벽 위 가장 가까운 점
  let via = S, bestD = dist(s, t), best: Pt | null = null
  for (let k = 0; k < N; k++) if (closed[k]) { const d = dist(nodes[k], t); if (d < bestD) { bestD = d; via = k } }
  const cands: Pt[] = []
  for (const f of freeParts(w)) {
    const dx = f.bx - f.ax, dz = f.bz - f.az, l2 = dx * dx + dz * dz
    const u = l2 > 0 ? Math.max(0, Math.min(1, ((t.x - f.ax) * dx + (t.z - f.az) * dz) / l2)) : 0
    cands.push({ x: f.ax + dx * u + f.nx * PUSH, z: f.az + dz * u + f.nz * PUSH })
  }
  const td = Math.hypot(t.x, t.z)
  if (td > 1e-9) cands.push({ x: t.x / td * (roomR - HAIR), z: t.z / td * (roomR - HAIR) })
  cands.sort((a, b) => dist(a, t) - dist(b, t))
  for (const c of cands) {
    const cd = dist(c, t)
    if (cd >= bestD - 1e-9) break
    if (Math.hypot(c.x, c.z) > roomR || shapes.some((q) => inside(c, q))) continue
    // 닿은 노드(또는 출발점) 중 c 가 보이는 것 → 가장 짧은 길로
    let from = -1, fd = Infinity
    for (let k = 0; k <= N; k++) {
      if (!closed[k]) continue
      const d = g[k] + dist(pt(k), c)
      if (d >= fd) continue
      if (blocked(pt(k), c, k === S ? sShapes : shapes)) continue
      from = k; fd = d
    }
    if (from < 0) continue
    via = from; best = c; bestD = cd
    break
  }
  // 지금 자리가 이미 가장 가까운 곳과 비슷하면 움직이지 않음
  if (dist(s, t) - bestD < STAY) return []
  const way = chain(via)
  if (best) way.push(best)
  return way
}
