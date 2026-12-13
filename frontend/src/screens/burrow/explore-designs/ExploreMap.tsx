import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import RoomModeToggle from '../../../components/RoomModeToggle'
import { floorLabel, type Resident } from '../../../data/field'
import { useFieldChanges, useRegularOwnerIds, type FieldPlace, type FieldVM } from '../../../api/explore'
import { useVillage } from '../Minimap'
import { EmptyField, ExploreOverlays, ExploreTools, FieldGate, HomeButton, PANEL_COVER, capture, useExploreBase, useExploreKeys } from './common'
import { ExploreNote, useExploreNotePanel } from '../ExploreNote'
import { NEIGHBOR_FILTERS, neighborMatch, useNeighborFilter, type NeighborFilter } from '../neighborFilter'
import { FieldArt } from './FieldArt'
import { DECOR_BOUNDS } from './MapDecor'
import { MyHoleMark } from '../myHole'
import { LADDER, MAP_COLORS, cellKey, keptHole, nearestInDir, route, type Dir } from './fieldGeo'
import { Mole2D } from './parts'
import { useMyWorn } from '../../../data/moleItems'
import { HomeIcon } from '../../../components/Icons'
import { ControlHint, HelpButton, RightControls, RoundButton, ZoomPill, type ExploreHint } from '../ExploreControls'
import { ExploreViewToggle } from './ViewToggle'
import s from '../Burrow.module.css'
import rv from '../../../components/RoomView.module.css'
import d from './designs.module.css'
import b from './map.module.css'

/*
 * 탐색 보기 "마을지도" (2D 일러스트 탑뷰, 05 탐색). 2026-11-16, docs/explore-designs.md. 2026-12-09 실제 들판 API 로 옮김 (hotfix-v1 11)
 * - 층 하나(마을)를 지도처럼: 끌어서 옮기기 · 휠/+·− 키로 확대·축소 · 0 키 전체 보기
 * - 오른쪽 아래 (KAN-140, 마을 탐험과 같은 모양): 확대 알약(+ · 가까이/중간/멀리 점 · −) → 나(내 두더지로) → ?(조작 안내 다시 보기).
 *   가장 멀리 단계 = 켜진 구역 전체 보기(예전 '전체' 버튼). 휠 · +/− 키는 단계 사이도 부드럽게, 점은 지금 배율에 가장 가까운 단계
 * - 땅굴(구멍)을 누르면 두더지가 길을 따라 걸어감. 방향키 = 그 방향 ±45° 가장 가까운 땅굴(디자인 A 와 같은 규칙)
 * - 오른쪽 방노트는 마을 탐험과 같은 컴포넌트(ExploreNote). 펼친 채 시작(?panel=closed 면 접힌 채), 접혀 있을 때 땅굴을 누르면 다시 펼침.
 *   두더지 옆 안내판 카드는 없앰 (KAN-125, 같은 관심사 · 칩 · 땅굴 놀러가기는 방노트에)
 * - 위쪽 필터: 모두 · 단골 · 겹치는 관심사 (맞는 땅굴만 진하게 + 이름표). "접속 중"은 명세 범위 밖이라 없음.
 *   방노트의 이웃 목록 탭 필터와 같은 값이고, 마을 탐험으로 갔다 와도 유지 (neighborFilter.ts, KAN-147)
 * - 작은 지도(미니맵)는 없음: 지도 자체가 마을 전체라서 (KAN-147). 마을 탐험의 미니맵 펼치기가 이 보기로 옴
 * - 3D 를 안 씀 (SVG 바탕 한 장 + 땅굴 버튼). 끄는 동안만 will-change 로 레이어를 옮기고, 멈추면 다시 선명하게
 * 배치·길은 3D 들판과 같은 fieldLayout150.json (fieldGeo.ts)
 */

const BASE = 10 // 바탕 SVG 기본 배율 (px/m)
const G = { x0: DECOR_BOUNDS.x0, z0: DECOR_BOUNDS.z0, w: DECOR_BOUNDS.x1 - DECOR_BOUNDS.x0, h: DECOR_BOUNDS.z1 - DECOR_BOUNDS.z0 }
const K_MIN = 2, K_MAX = 30
// 화면에서 지도가 잘 보이는 곳: 위 보기 토글 · 필터 아래 ~ 모드 토글 위, 왼쪽 버튼 줄 오른쪽 (가운데 맞추기·따라가기 기준. KAN-147 에서 미니맵이 빠졌지만 여유는 그대로)
const TOP_SAFE = 120, BOTTOM_SAFE = 140, LEFT_SAFE = 320
const START_K = 12
/** 확대 알약 단계 (가까이 → 멀리). 멀리 = 켜진 구역 전체가 들어오는 배율(farK), 가까이 · 중간은 고정 배율 (KAN-140) */
const LEVELS = ['near', 'mid', 'far'] as const
type Level = (typeof LEVELS)[number]
const LEVEL_NAME: Record<Level, string> = { near: '가까이', mid: '중간', far: '멀리 (전체)' }
const NEAR_K = 20
/** 단계 사이를 같은 단계로 보는 여유 (배율 비) */
const LEVEL_EPS = 1.04
type ZoomState = { lv: Level; canIn: boolean; canOut: boolean }
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)
const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** 들판을 받은 뒤 그림. 들판이 바뀌면 새로 만듦 (key) */
export default function ExploreMap({ hint }: { hint: ExploreHint }) {
  return <FieldGate>{(field, home) => <MapView key={field.floor.id} field={field} home={home} hint={hint} />}</FieldGate>
}

function MapView({ field: fieldIn, home, hint }: { field: FieldVM; home: FieldPlace | null; hint: ExploreHint }) {
  const base = useExploreBase(fieldIn, home)
  const { field, bySeat, floor } = base
  const v = useVillage(field)
  const regulars = useRegularOwnerIds() // GET /me/regular-burrows
  const worn = useMyWorn() // GET /me/burrow 가 늦게 와도 받은 모습으로 (KAN-123)
  // 방노트: 마을지도는 펼친 채 시작 (?panel=closed 면 접힌 채, ?tab=neighbors 면 이웃 목록 탭). 접고 펼치기·탭은 마을 탐험과 같은 useExploreNotePanel
  const note = useExploreNotePanel(base.params.get('panel') !== 'closed', base.params.get('tab') === 'neighbors' ? 'neighbors' : 'note')
  const panelOpen = note.open
  const [seat, setSeat] = useState(base.startSeat)
  const [walking, setWalking] = useState(false)
  const [filter, setFilter] = useNeighborFilter()
  const [hover, setHover] = useState<number | null>(null)
  // 확대 알약의 켜진 점 · +/− 쓸 수 있는지 (배율이 바뀌어 달라질 때만 다시 그림)
  const [zs, setZs] = useState<ZoomState>({ lv: 'mid', canIn: true, canOut: true })
  const scene = useRef<HTMLDivElement>(null)
  const ground = useRef<SVGSVGElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const moleEl = useRef<HTMLDivElement>(null)
  const cam = useRef({ k: 10, px: 0, py: 0 })
  const camAnim = useRef<number>(0)
  const mole = useRef({ x: 0, z: 0, facing: 1 as 1 | -1 })
  const walk = useRef<{ raf: number; seat: number } | null>(null)
  const seatRef = useRef(seat)
  seatRef.current = seat
  const cover = panelOpen ? PANEL_COVER : 0
  const focusX = panelOpen ? 0.403 : 0.5

  const holePos = useCallback((n: number): [number, number] => {
    const h = v?.seats.get(n)
    // 자리가 없으면(빈 들판) 사다리 옆. 서 있던 땅굴이 보는 동안 사라졌으면 그 자리 그대로 (두더지가 사다리로 튀지 않게, KAN-159)
    return h ? [h.x, h.z] : [LADDER.x + 1.9, LADDER.z - 1.4]
  }, [v])

  /* ---------- 카메라 (px/m 배율 k, 들판 원점의 화면 위치 px·py) ---------- */
  const size = () => ({ W: scene.current?.clientWidth ?? 1440, H: scene.current?.clientHeight ?? 896 })
  const usable = () => { const { W, H } = size(); return { x0: LEFT_SAFE, x1: W - cover, y0: TOP_SAFE, y1: H - BOTTOM_SAFE, W, H } }
  const clampCam = () => {
    const c = cam.current, u = usable()
    c.k = Math.min(K_MAX, Math.max(K_MIN, c.k))
    if (!v) return
    // 화면(쓸 수 있는 곳) 가운데가 켜진 구역 둘레 안에 있게
    const lb = DECOR_BOUNDS, m = 6
    const cx = (u.x0 + u.x1) / 2, cy = (u.y0 + u.y1) / 2
    const wx = (cx - c.px) / c.k, wz = (cy - c.py) / c.k
    const nx = Math.min(lb.x1 + m, Math.max(lb.x0 - m, wx)), nz = Math.min(lb.z1 + m, Math.max(lb.z0 - m, wz))
    c.px = cx - nx * c.k; c.py = cy - nz * c.k
  }
  const applyCam = () => {
    clampCam()
    const { k, px, py } = cam.current
    if (ground.current) ground.current.style.transform = `translate(${px + G.x0 * k}px, ${py + G.z0 * k}px) scale(${k / BASE})`
    const L = layer.current
    if (L) {
      L.style.setProperty('--k', String(k)); L.style.setProperty('--px', String(px)); L.style.setProperty('--py', String(py))
      L.dataset.tier = k < 9 ? 'far' : k < 16 ? 'mid' : 'near'
    }
    syncZoom(k)
  }
  /** 화면 가운데(쓸 수 있는 곳)에 world 점이 오도록 (부드럽게) */
  const centerOn = (x: number, z: number, k = cam.current.k, ms = 450) => {
    const u = usable()
    const cx = (u.x0 + u.x1) / 2, cy = (u.y0 + u.y1) / 2
    animateCam({ k, px: cx - x * k, py: cy - z * k }, ms)
  }
  const animateCam = (to: { k: number; px: number; py: number }, ms: number) => {
    cancelAnimationFrame(camAnim.current)
    const from = { ...cam.current }
    if (ms <= 0 || reduceMotion()) { Object.assign(cam.current, to); applyCam(); return }
    const t0 = performance.now()
    setLayerMoving(true)
    const step = () => {
      const t = Math.min(1, (performance.now() - t0) / ms), e = ease(t)
      // 배율은 로그로 보간 (확대가 고르게 보임)
      const k = Math.exp(Math.log(from.k) + (Math.log(to.k) - Math.log(from.k)) * e)
      // 화면 가운데 world 점도 보간
      const u = usable(), cx = (u.x0 + u.x1) / 2, cy = (u.y0 + u.y1) / 2
      const fw = [(cx - from.px) / from.k, (cy - from.py) / from.k], tw = [(cx - to.px) / to.k, (cy - to.py) / to.k]
      const wx = fw[0] + (tw[0] - fw[0]) * e, wz = fw[1] + (tw[1] - fw[1]) * e
      Object.assign(cam.current, { k, px: cx - wx * k, py: cy - wz * k })
      applyCam()
      if (t < 1) camAnim.current = requestAnimationFrame(step)
      else setLayerMoving(false)
    }
    camAnim.current = requestAnimationFrame(step)
  }
  // 전체 보기에서 가장자리 나무는 상단 필터 양옆까지 사용한다. 기본 시점의 여유는 유지.
  const overview = () => { const { W, H } = size(); return { x0: 170, x1: W - cover - 45, y0: 30, y1: H - 75 } }
  /** 울타리와 주변 장식이 들어오는 배율. 중간보다는 늘 멀게 */
  const fitK = () => {
    if (!v) return K_MIN
    const u = overview(), lb = DECOR_BOUNDS, pad = 1
    const k = Math.min(14, Math.max(K_MIN, Math.min((u.x1 - u.x0 - 60) / (lb.x1 - lb.x0 + pad * 2), (u.y1 - u.y0) / (lb.z1 - lb.z0 + pad * 2))))
    return Math.min(k, START_K / 1.3)
  }
  const levelK = (lv: Level) => (lv === 'near' ? NEAR_K : lv === 'mid' ? START_K : fitK())
  /** 지금 배율에 가장 가까운 단계 (로그 거리) · 더 가까이 · 더 멀리 갈 단계가 있는지 */
  const syncZoom = (k: number) => {
    let lv: Level = 'mid', best = Infinity
    for (const l of LEVELS) { const d = Math.abs(Math.log(k / levelK(l))); if (d < best) { best = d; lv = l } }
    const next: ZoomState = { lv, canIn: k * LEVEL_EPS < NEAR_K, canOut: k > fitK() * LEVEL_EPS }
    setZs((p) => (p.lv === next.lv && p.canIn === next.canIn && p.canOut === next.canOut ? p : next))
  }
  /** 단계로: 멀리(전체)는 켜진 구역 가운데로, 가까이 · 중간은 화면 가운데를 그대로 두고 배율만 */
  const goLevel = (lv: Level, ms = 450) => {
    if (lv === 'far') {
      if (!v) return
      const lb = DECOR_BOUNDS
      const u = overview(), k = fitK()
      animateCam({ k, px: (u.x0 + u.x1) / 2 - (lb.x0 + lb.x1) / 2 * k, py: (u.y0 + u.y1) / 2 - (lb.z0 + lb.z1) / 2 * k }, ms)
      return
    }
    animateCam(zoomBy(levelK(lv) / cam.current.k), ms)
  }
  /** + · − 버튼: 지금 배율보다 한 단계 가까이 · 멀리 (휠로 단계 사이에 있으면 가까운 쪽 다음 단계) */
  const stepLevel = (dir: 1 | -1) => {
    const k = cam.current.k
    const ks = LEVELS.map((l) => [l, levelK(l)] as const)
    const pick = dir < 0
      ? ks.filter(([, lk]) => lk > k * LEVEL_EPS).sort((a, b) => a[1] - b[1])[0]
      : ks.filter(([, lk]) => lk * LEVEL_EPS < k).sort((a, b) => b[1] - a[1])[0]
    if (pick) goLevel(pick[0], 300)
  }
  const zoomBy = (f: number, at?: { x: number; y: number }) => {
    const c = cam.current, u = usable()
    const p = at ?? { x: (u.x0 + u.x1) / 2, y: (u.y0 + u.y1) / 2 }
    const k = Math.min(K_MAX, Math.max(K_MIN, c.k * f))
    const wx = (p.x - c.px) / c.k, wz = (p.y - c.py) / c.k
    return { k, px: p.x - wx * k, py: p.y - wz * k }
  }
  // 끌거나 움직이는 동안만 레이어를 합성 레이어로 (멈추면 다시 선명하게 그림)
  const movingT = useRef(0)
  const setLayerMoving = (on: boolean) => {
    window.clearTimeout(movingT.current)
    const g = ground.current
    if (!g) return
    if (on) g.style.willChange = 'transform'
    else movingT.current = window.setTimeout(() => { g.style.willChange = 'auto' }, 160)
  }

  /* ---------- 두더지 ---------- */
  const drawMole = () => {
    const el = moleEl.current, p = mole.current
    if (el) { el.style.setProperty('--x', String(p.x)); el.style.setProperty('--z', String(p.z)); el.dataset.facing = String(p.facing) }
  }
  /** 걸어가는 동안 두더지가 화면 가장자리에 가까우면 카메라가 따라감 */
  const follow = () => {
    const c = cam.current, u = usable(), p = mole.current
    const sx = c.px + p.x * c.k, sy = c.py + p.z * c.k
    const m = 150
    let dx = 0, dy = 0
    if (sx < u.x0 + m) dx = u.x0 + m - sx; else if (sx > u.x1 - m) dx = u.x1 - m - sx
    if (sy < u.y0 + m * 0.6) dy = u.y0 + m * 0.6 - sy; else if (sy > u.y1 - m * 0.6) dy = u.y1 - m * 0.6 - sy
    if (dx || dy) { c.px += dx * 0.18; c.py += dy * 0.18; applyCam() }
  }

  const walkTo = useCallback((target: number) => {
    if (!v || base.leaving || !bySeat.has(target)) return
    const cur = mole.current
    const startCell = cellKey(Math.round(cur.x / 2), Math.round(cur.z / 2))
    const fromCell = v.adj.has(startCell) ? startCell : v.holeCell.get(seatRef.current) ?? startCell
    if (target === seatRef.current && !walk.current) return
    const pts = route(v, fromCell, target)
    const path: [number, number][] = [[cur.x, cur.z], ...pts]
    const cum = [0]
    for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]))
    const len = cum[cum.length - 1]
    if (walk.current) cancelAnimationFrame(walk.current.raf)
    setSeat(target); setWalking(true); setHover(null)
    const dur = reduceMotion() ? 0 : Math.min(2400, Math.max(500, (len / 12) * 1000))
    const t0 = performance.now()
    const at = (dist: number): [number, number] => {
      let i = 1
      while (i < cum.length - 1 && cum[i] < dist) i++
      const seg = cum[i] - cum[i - 1] || 1, f = Math.min(1, Math.max(0, (dist - cum[i - 1]) / seg))
      return [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * f, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * f]
    }
    const step = () => {
      const t = dur ? Math.min(1, (performance.now() - t0) / dur) : 1
      // 걷기는 처음·끝만 살짝 느리게
      const e = t < 0.15 ? (t / 0.15) ** 2 * 0.075 : t > 0.85 ? 1 - ((1 - t) / 0.15) ** 2 * 0.075 : 0.075 + (t - 0.15) / 0.7 * 0.85
      const [x, z] = at(len * e)
      if (Math.abs(x - mole.current.x) > 0.01) mole.current.facing = x < mole.current.x ? -1 : 1
      mole.current.x = x; mole.current.z = z
      drawMole(); follow()
      if (t < 1) { walk.current = { raf: requestAnimationFrame(step), seat: target }; return }
      walk.current = null
      setWalking(false)
      base.rememberSeat(target)
    }
    walk.current = { raf: requestAnimationFrame(step), seat: target }
  }, [v, base, bySeat]) // eslint-disable-line react-hooks/exhaustive-deps

  // 처음: 서 있는 자리에 두더지, 켜진 구역 전체가 보이게 (자리가 화면 밖이면 그 자리 쪽으로).
  // 보는 동안 들판 값이 바뀌어(새 땅굴 · 사라진 땅굴, KAN-159) 지도를 다시 계산해도 두더지와 카메라는 그대로 두고 한계만 다시 맞춤
  const placed = useRef(false)
  useLayoutEffect(() => {
    if (!v) return
    if (placed.current) { applyCam(); return }
    placed.current = true
    const [x, z] = holePos(seat)
    Object.assign(mole.current, { x, z })
    // 내 두더지 둘레부터 (이름표가 보이는 배율, 중간 단계). 마을 전체는 알약의 멀리 단계 · 0 키
    centerOn(x, z, START_K, 0)
    drawMole()
  }, [v]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (walk.current) cancelAnimationFrame(walk.current.raf); cancelAnimationFrame(camAnim.current) }, [])
  // 오른쪽 카드를 접고 펴면 쓸 수 있는 폭이 바뀜
  useEffect(() => { applyCam() }, [cover]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = scene.current
    if (!el) return
    const ro = new ResizeObserver(() => applyCam())
    ro.observe(el)
    return () => ro.disconnect()
  }, [v]) // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- 끌기 · 휠 ---------- */
  const drag = useRef<{ x: number; y: number; px: number; py: number; moved: boolean } | null>(null)
  const suppressClick = useRef(false)
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    const t = e.target as HTMLElement
    if (t.closest('[data-ui]')) return
    cancelAnimationFrame(camAnim.current)
    drag.current = { x: e.clientX, y: e.clientY, px: cam.current.px, py: cam.current.py, moved: false }
    suppressClick.current = false
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const g = drag.current
    if (!g) return
    const dx = e.clientX - g.x, dy = e.clientY - g.y
    if (!g.moved && Math.hypot(dx, dy) < 5) return
    if (!g.moved) { g.moved = true; setLayerMoving(true); capture(scene.current, e.pointerId, true); setHover(null) }
    cam.current.px = g.px + dx; cam.current.py = g.py + dy
    applyCam()
  }
  const onPointerUp = (e: React.PointerEvent) => {
    const g = drag.current
    drag.current = null
    if (g?.moved) { suppressClick.current = true; setLayerMoving(false); capture(scene.current, e.pointerId, false) }
  }
  useEffect(() => {
    const el = scene.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement).closest('[data-ui]')) return
      e.preventDefault()
      const r = el.getBoundingClientRect()
      cancelAnimationFrame(camAnim.current)
      Object.assign(cam.current, zoomBy(Math.exp(-e.deltaY * 0.0016), { x: e.clientX - r.left, y: e.clientY - r.top }))
      setLayerMoving(true); applyCam(); setLayerMoving(false)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }) // 매 렌더 최신 함수

  /* ---------- 키 ---------- */
  const here = bySeat.get(seat)
  // 보는 동안 새 이웃이 오면 토스트, 서 있던 땅굴이 사라졌으면 방노트에 알림 (here 가 없어 들어가기는 안 됨)
  const { gone } = useFieldChanges(field, seat, base.setToast)
  const kept = keptHole(v, seat, (n) => bySeat.has(n))
  const enter = () => { if (!walking) base.enter(here) }
  useExploreKeys(!base.leaving, {
    dir: (dir: Dir) => {
      if (walking || !v) return
      const [x, z] = holePos(seat)
      const n = nearestInDir(v.holes, { x, z, seat }, dir)
      if (n != null) walkTo(n)
    },
    enter,
    key: (e) => {
      if (e.key === '+' || e.key === '=') { animateCam(zoomBy(1.35), 220); return true }
      if (e.key === '-' || e.key === '_') { animateCam(zoomBy(1 / 1.35), 220); return true }
      if (e.key === '0') { goLevel('far'); return true }
      return false
    },
  })

  const goHome = () => { if (field.mySeat) { walkTo(field.mySeat) } }
  // 땅굴을 누르면 접힌 방노트도 다시 펼침 (안내판이 없어 마우스로 들어갈 길이 방노트 버튼뿐이라, KAN-125)
  const goSeat = (n: number) => { if (suppressClick.current) { suppressClick.current = false; return } note.show(); walkTo(n) }

  /* ---------- 필터 ---------- */
  const match = (f: NeighborFilter, r: Resident) => neighborMatch(f, r, regulars)
  const others = field.residents.filter((r) => !r.mine)
  const count = (f: NeighborFilter) => others.filter((r) => match(f, r)).length

  const ladderStyle = { '--x': LADDER.x, '--z': LADDER.z } as CSSProperties
  return (
    <main className={s.page}>
      <div ref={scene} className={`${rv.scene} ${b.scene}`} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
        role="application" aria-label={`${floor.campus}-${floor.floor}층 마을 지도. 땅굴을 누르면 두더지가 길을 따라 걸어가요`}>
        {v && (
          <svg ref={ground} className={b.ground} viewBox={`${G.x0} ${G.z0} ${G.w} ${G.h}`} width={G.w * BASE} height={G.h * BASE} aria-hidden>
            <rect x={G.x0} y={G.z0} width={G.w} height={G.h} fill={MAP_COLORS.grass} />
            <FieldArt v={v} detail="rich" floorId={floor.id} />
          </svg>
        )}
        <div ref={layer} className={b.layer} data-tier="mid" data-filter={filter}>
          {v && v.holes.map((h) => {
            const r = bySeat.get(h.seat)
            if (!r) return null
            const sh = base.shared(r)
            const reg = !r.mine && regulars.includes(r.user.id)
            const hit = filter === 'all' || r.mine || match(filter, r)
            return (
              <button key={h.seat} className={b.hole} data-mine={r.mine ? '' : undefined} data-hit={filter !== 'all' && hit && !r.mine ? '' : undefined}
                data-dim={!hit ? '' : undefined} data-here={h.seat === seat ? '' : undefined} data-hover={hover === h.seat ? '' : undefined}
                style={{ '--x': h.x, '--z': h.z, '--ring': h.ring } as CSSProperties}
                onClick={() => goSeat(h.seat)} onPointerEnter={() => setHover(h.seat)} onPointerLeave={() => setHover((c) => (c === h.seat ? null : c))}
                aria-label={r.mine ? `내 땅굴 (${h.seat}번 자리)` : `${r.user.nickname}님의 땅굴, 같은 관심사 ${sh.length}개`}>
                <span className={b.ring} aria-hidden />
                {r.mine && <span className={b.house} aria-hidden><HomeIcon size={12} /></span>}
                {reg && <i className={b.star} aria-hidden>★</i>}
                {!r.mine && sh.length > 0 && <i className={b.badge} data-one={sh.length === 1 ? '' : undefined} aria-hidden title={`같은 관심사 ${sh.length}개`}>{sh.length}</i>}
                <span className={b.name}>
                  {r.mine ? <MyHoleMark /> : r.user.nickname}
                </span>
              </button>
            )
          })}
          {/* 서 있던 땅굴이 보는 동안 사라짐: 그 입구는 두더지가 다른 땅굴로 옮길 때까지 남김 (이름 없고 누를 수 없음. 명세 05 탐색 1, KAN-159) */}
          {kept && (
            <span className={b.hole} data-here="" data-kept="" aria-hidden style={{ '--x': kept.x, '--z': kept.z, '--ring': kept.ring, pointerEvents: 'none' } as CSSProperties}>
              <span className={b.ring} aria-hidden />
            </span>
          )}
          {v && (
            <button className={b.ladder} style={ladderStyle} onClick={() => !suppressClick.current && base.setModal('floor')} aria-label="사다리: 다른 캠퍼스-층으로">
              <span className={b.ladderIcon} aria-hidden />
              <span className={b.name}>사다리 · 다른 층</span>
            </button>
          )}
          <div ref={moleEl} className={b.mole} data-walking={walking ? '' : undefined} aria-hidden>
            <Mole2D worn={worn} size={30} className={b.moleSvg} />
          </div>
        </div>

        <div data-ui><ExploreTools base={base} /></div>
        <div className={b.filters} data-ui role="group" aria-label="강조해서 보기" style={{ left: `${focusX * 100}%` }}>
          {NEIGHBOR_FILTERS.map(([f, name]) => (
            <button key={f} className={filter === f ? b.fOn : b.f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {name}{f !== 'all' && <span>{count(f)}</span>}
            </button>
          ))}
        </div>
        {/* 오른쪽 아래 (KAN-140): 확대 알약 → 나 → ?. 마을 탐험과 같은 모양 · 자리 */}
        <div data-ui>
          <RightControls style={{ right: panelOpen ? 388 : 33 }}>
            <ZoomPill levels={LEVELS} names={LEVEL_NAME} value={zs.lv} label="지도 보기 거리"
              onIn={() => stepLevel(-1)} onOut={() => stepLevel(1)} onPick={(lv) => goLevel(lv)}
              canIn={zs.canIn} canOut={zs.canOut} inLabel="가까이 보기 (+ 키)" outLabel="멀리 보기 (− 키)" />
            <RoundButton onClick={() => { const p = mole.current; centerOn(p.x, p.z, Math.max(cam.current.k, 14)) }} aria-label="내 두더지 보기" title="내 두더지 보기">나</RoundButton>
            <HelpButton hint={hint} />
          </RightControls>
        </div>

        <div data-ui><EmptyField base={base} left={focusX} top="16%" /></div>
        <span data-ui><HomeButton base={base} atHome={seat === field.mySeat} onHome={goHome} /></span>
        <div data-ui>
          <ControlHint hint={hint} className={d.keyHint} style={{ left: `${focusX * 100}%` }}>
            <kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> 옆 땅굴로 · 땅굴을 누르면 길 따라 이동 · 끌어서 지도 옮기기 · <kbd>Enter</kbd> 들어가기
          </ControlHint>
        </div>
        <span data-ui><RoomModeToggle style={{ left: `${focusX * 100}%` }} /></span>
      </div>

      <ExploreViewToggle left={focusX} />
      <ExploreNote panel={note} here={here} gone={gone} onEnter={enter} disabled={walking || base.leaving} onToast={base.setToast}
        neighbors={{ residents: field.residents, label: floorLabel(floor), seat, onGo: walkTo }} />
      <ExploreOverlays base={base} hint={hint} />
    </main>
  )
}
