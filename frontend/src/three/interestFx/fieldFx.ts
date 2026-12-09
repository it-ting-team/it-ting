import * as THREE from 'three'
import { fxOn } from '../../lib/fxLab'
import { catOfSub, fxColor, subName, type HoleFx } from '../../data/interestFx'
import { createOverlay, type OverlayFrame } from './overlay'
import { badge, bubble, glyph } from './icons'

/*
 * 탐색 들판 관심사 이펙트 (docs/interest-effects.md). holeField 는 만들기·정리만 부름 (배경 굽기·이동 경로 코드는 건드리지 않음)
 * 2026-12-09 (hotfix-v1 12): 아래 셋만 늘 켬. 옆 땅굴 이정표 · 관심사 등불 · 잘 맞는 이웃 신호 · 드문 관심사 반짝 · 접속 중이면 활발 ·
 * 동네 이름표 · 관심사 연기는 그리는 코드까지 지움
 *
 * f_bubble 대표 관심사 말풍선: 구멍 위 대표 관심사(맨 앞) 아이콘 말풍선. 서 있는 구멍은 안내판이 있어서 숨김
 * f_expand 가까이 가면 펼쳐짐: 두더지 옆 구멍(약 6.6m 안)은 관심사 3개 알약으로 (겹치는 것 ♥ → 드문 것 → 고른 순서) + "+N".
 *   첫 관심사는 이름까지 ("♥ 캠핑") → 아이콘만으로는 무슨 관심사인지 몰랐음
 * f_shared 겹치는 관심사 고리: 잘 맞는 구멍 둘레에 고리가 퍼짐 (겹치는 수만큼 최대 3겹) + ♥N 배지
 * 움직이는 구멍 수는 단계별 상한 (overlay.ts: GPU 12 · 가속 꺼짐 5 · 아주 느린 PC 0)
 */

export interface FieldFxOptions {
  container: HTMLElement
  after: Element
  camera: THREE.PerspectiveCamera
  holes: Map<number, { seat: number; x: number; z: number }>
  seats: HoleFx[]
  /** 두더지가 서 있는(또는 가는) 자리와 이동 중인지 */
  here: () => { seat: number; moving: boolean }
  /**
   * 카메라 거리 (m, 줌 단계 v3.10: near 12 · mid 24 · far 46). 멀리 볼수록 한 화면 구멍이 많아서(near 2.5 → far 약 42개)
   * 말풍선을 가까운 순으로 줄임 (BUBBLE_CAP). 없으면 near
   */
  dist?: () => number
}
/** 줌 단계별 말풍선 수 상한 (가까운 순). mid 는 한 화면 구멍 약 12개라 거의 다, far 는 약 42개라 8개 */
const BUBBLE_CAP = { mid: 14, far: 8 }
export interface FieldFx { dispose(): void }

const EXPAND_R = 6.6, ICON_GAP = 27
const SHARE = '#FF8A5B'
const FONT_NAME = "700 11.5px Pretendard, 'Pretendard Variable', system-ui, sans-serif"

interface Seat {
  info: HoleFx
  x: number; z: number
  color: string
  expand: number
  phase: number
  /** 펼친 알약 첫 관심사 이름 폭 (px, 한 번만 잼) */
  nameW: number
  // 이번 프레임
  sx: number; sy: number; bx: number; by: number; dist: number; vis: boolean; active: boolean
}

export function createFieldFx(o: FieldFxOptions): FieldFx {
  const { camera } = o
  const seats: Seat[] = []
  for (const info of o.seats) {
    const h = o.holes.get(info.seat)
    if (!h) continue
    seats.push({
      info, x: h.x, z: h.z, color: fxColor(info.cat), expand: 0, phase: Math.random() * 6, nameW: -1,
      sx: 0, sy: 0, bx: 0, by: 0, dist: 0, vis: false, active: false,
    })
  }

  const v = new THREE.Vector3()
  let W = 1, H = 1
  const P = { x: 0, y: 0, ok: false }
  const proj = (x: number, y: number, z: number) => {
    v.set(x, y, z).project(camera)
    P.x = (v.x * .5 + .5) * W; P.y = (-v.y * .5 + .5) * H; P.ok = v.z < 1 && v.z > -1
    return P
  }
  let still = false
  /** 이번 프레임은 멈춘 모습 (still 단계 또는 가속 꺼짐에서 쉬는 중, overlay calm) */
  let quiet = false

  /** 화면 안 안전한 곳 (정보 패널에 가린 오른쪽·아래 조작 줄을 뺌). 카메라 view offset 으로 장면 가운데(focusX)를 알아냄 */
  const safe = { x0: 0, x1: 0, y0: 0, y1: 0 }
  const measureSafe = () => {
    const view = (camera as THREE.PerspectiveCamera).view
    const focus = view?.enabled ? (W / 2 - view.offsetX) / W : .5
    // 장면이 왼쪽으로 치우쳐 있으면(focusX < 0.5) 오른쪽 정보 패널(오른쪽 32 + 폭 340)이 열려 있음 (ExploreBurrow, 미니맵 coverRight 와 같은 값)
    safe.x0 = 30; safe.x1 = (focus < .49 ? W - 372 : W) - 30
    safe.y0 = 70; safe.y1 = H - 150
  }
  /**
   * 왼쪽 위 버튼 줄·미니맵 (data-fx-avoid) 자리: 그 밑에 숨는 말풍선은 그리지 않음.
   * 그리는 중에 getBoundingClientRect 를 부르면 점프 직후처럼 화면이 막 바뀐 때 강제 레이아웃이 생겨서(가속 꺼짐 점프 가장 긴 간격이 늘었음),
   * 크기가 바뀔 때(ResizeObserver, 레이아웃이 끝난 뒤 불림)만 재고, 새로 생긴 요소는 1초마다 찾기만 함 (querySelectorAll 은 레이아웃을 안 함)
   */
  const avoid: { x0: number; y0: number; x1: number; y1: number }[] = []
  const avoidEls = new Set<HTMLElement>()
  const remeasureAvoid = () => {
    avoid.length = 0
    const cr = o.container.getBoundingClientRect()
    for (const el of avoidEls) {
      if (!el.isConnected) { avoidEls.delete(el); continue }
      const r = el.getBoundingClientRect()
      if (r.width && r.height) avoid.push({ x0: r.left - cr.left - 6, y0: r.top - cr.top - 6, x1: r.right - cr.left + 6, y1: r.bottom - cr.top + 6 })
    }
  }
  const avoidRo = new ResizeObserver(() => { remeasureAvoid(); overlay?.invalidate() })
  avoidRo.observe(o.container)
  const findAvoid = () => {
    ;(o.container.closest('main') ?? o.container.parentElement)?.querySelectorAll<HTMLElement>('[data-fx-avoid]').forEach((el) => {
      if (!avoidEls.has(el)) { avoidEls.add(el); avoidRo.observe(el) }
    })
  }
  findAvoid()
  const avoidPoll = window.setInterval(findAvoid, 1000)
  const inSafe = (x: number, y: number) => x >= safe.x0 && x <= safe.x1 && y >= safe.y0 && y <= safe.y1 && !avoid.some((a) => x > a.x0 && x < a.x1 && y > a.y0 - 20 && y < a.y1 + 40)

  const draw = ({ ctx, W: w, H: h, dt, t, calm }: OverlayFrame) => {
    W = w; H = h
    quiet = still || calm
    measureSafe()
    measureNames()
    const s = overlay.mode.dpr
    const here = o.here()
    const cur = o.holes.get(here.seat)
    const vis: Seat[] = [], shown: Seat[] = []
    for (const st of seats) {
      const g = proj(st.x, .08, st.z)
      st.sx = g.x; st.sy = g.y
      st.vis = g.ok && g.x > -120 && g.x < W + 120 && g.y > -60 && g.y < H + 160
      const b = proj(st.x, .95, st.z)
      st.bx = b.x; st.by = b.y
      st.dist = cur ? Math.hypot(st.x - cur.x, st.z - cur.z) : 99
      st.active = false
      if (st.vis) vis.push(st)
      const standing = st.info.seat === here.seat && !here.moving
      if (!standing && st.vis && b.ok && inSafe(st.bx, st.by + 20)) shown.push(st)
    }
    // 멀리 볼 때(줌 mid·far)는 말풍선을 두더지에서 가까운 순으로 상한까지만
    const D = o.dist?.() ?? 12
    const cap = D > 34 ? BUBBLE_CAP.far : D > 17 ? BUBBLE_CAP.mid : Infinity
    if (shown.length > cap) {
      const keep = new Set([...shown].sort((a, b) => a.dist - b.dist).slice(0, cap))
      for (let i = shown.length - 1; i >= 0; i--) if (!keep.has(shown[i])) shown.splice(i, 1)
    }
    // 움직이는 구멍: 두더지에 가까운 순 N개
    if (!still) [...shown].sort((a, b) => a.dist - b.dist).slice(0, overlay.mode.active).forEach((st) => { st.active = true })
    // 1) 바닥: 겹치는 관심사 고리. 고리는 "잘 맞는" 쪽만 (data/interestFx closeSeatsOf). ♥N 배지는 하나라도 겹치면 그대로
    if (fxOn('f_shared')) for (const st of vis) if (st.info.close && !st.info.mine && st.info.seat !== here.seat) ring(ctx, st, t)
    // 2) 말풍선·펼친 알약 (먼 것 먼저 → 가까운 것이 위)
    shown.sort((a, b) => a.by - b.by)
    for (const st of shown) {
      const near = fxOn('f_expand') && st.dist > .1 && st.dist < EXPAND_R
      st.expand += ((near ? 1 : 0) - st.expand) * Math.min(1, still ? 1 : dt * 7)
      const x = st.bx, y = st.by
      const pill = st.expand > .04
      if (pill) drawPill(ctx, st, x, y, s)
      else if (fxOn('f_bubble')) drawBubble(ctx, st, x, y, s)
      else continue
      if (fxOn('f_shared') && st.info.shared && !st.info.mine) heartBadge(ctx, st, x, y, s)
    }
  }

  /** 펼친 알약의 첫 관심사 이름 ("♥ 캠핑") */
  const firstLabel = (st: Seat) => {
    const id = st.info.icons[0]
    if (!id) return ''
    const mark = st.info.sharedIds.includes(id) && fxOn('f_shared') ? '♥ ' : ''
    return `${mark}${subName(id)}`
  }
  /** 이름 폭은 처음 한 번 (이 모듈이 만든 캔버스로 잼) */
  const meter = document.createElement('canvas').getContext('2d')!
  let measured = false
  const measureNames = () => {
    if (measured) return
    measured = true
    meter.font = FONT_NAME
    for (const st of seats) st.nameW = Math.ceil(meter.measureText(firstLabel(st)).width)
  }
  /** 펼친 알약 반폭 (아이콘 개수 + 첫 이름에 따라) */
  const pillHalf = (st: Seat) => {
    const n = st.info.icons.length + (st.info.more ? .8 : 0)
    const nameW = st.nameW > 0 ? st.nameW + 6 : 46
    const full = (n * ICON_GAP + 10 + nameW) / 2
    return 19 + (full - 19) * st.expand
  }
  const drawBubble = (ctx: CanvasRenderingContext2D, st: Seat, x: number, y: number, s: number) => {
    const b = bubble(st.info.cat, 34, st.color, s)
    const w = b.cv.width / s, h = b.cv.height / s
    ctx.drawImage(b.cv, x - w / 2, y - b.tip / s, w, h)
  }
  const drawPill = (ctx: CanvasRenderingContext2D, st: Seat, x: number, y: number, s: number) => {
    const k = st.expand
    measureNames()
    const half = pillHalf(st), hh = 18
    const cy = y - 24
    const a0 = ctx.globalAlpha
    ctx.save()
    ctx.shadowColor = 'rgba(60,35,20,.28)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1.5
    ctx.fillStyle = '#fbf8f4'
    ctx.beginPath(); ctx.roundRect(x - half, cy - hh, half * 2, hh * 2, hh); ctx.fill()
    ctx.beginPath(); ctx.moveTo(x - 5, cy + hh - 1); ctx.lineTo(x, cy + hh + 7); ctx.lineTo(x + 5, cy + hh - 1); ctx.closePath(); ctx.fill()
    ctx.restore()
    ctx.lineWidth = 2; ctx.strokeStyle = st.color
    ctx.beginPath(); ctx.roundRect(x - half + 1, cy - hh + 1, half * 2 - 2, hh * 2 - 2, hh - 1); ctx.stroke()
    // 내용: [아이콘 이름] [아이콘] [아이콘] [+N] 를 왼쪽부터. 펼치는 동안 가운데에서 나타남
    const icons = st.info.icons
    ctx.globalAlpha = a0 * Math.min(1, k * 1.4)
    let cx = x - half + 6
    const step = (w: number) => { const c = cx + w / 2; cx += w; return x + (c - x) * k }
    for (let i = 0; i < icons.length; i++) {
      const id = icons[i], cat = catOfSub(id) ?? st.info.cat
      const ix = step(ICON_GAP)
      const b = badge(cat, 23, fxColor(cat), s)
      const bw = b.width / s
      ctx.drawImage(b, ix - bw / 2, cy - bw / 2, bw, bw)
      // 표시: 겹치는 것 ♥
      if (st.info.sharedIds.includes(id) && fxOn('f_shared')) ctx.drawImage(glyph('heart', 16, SHARE, s), ix + 5, cy - 18, 11, 11)
      if (i === 0) {
        // 첫 관심사 이름
        const nw = st.nameW + 6
        const tx = step(nw) - nw / 2 + 1
        ctx.font = FONT_NAME; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'
        ctx.fillStyle = st.info.sharedIds.includes(id) && fxOn('f_shared') ? '#b23a2e' : '#3e2a1f'
        ctx.fillText(firstLabel(st), tx, cy + .5)
      }
    }
    if (st.info.more) {
      const mx = step(ICON_GAP * .8)
      ctx.fillStyle = '#6e5444'; ctx.font = "700 10px Pretendard, system-ui, sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.fillText(`+${st.info.more}`, mx - 2, cy + .5)
    }
    ctx.globalAlpha = a0
  }
  const heartBadge = (ctx: CanvasRenderingContext2D, st: Seat, x: number, y: number, s: number) => {
    const left = st.expand > .04 ? x - pillHalf(st) + 2 : x - 17
    const top = st.expand > .04 ? y - 47 : y - 38
    const n = st.info.shared
    const w = n > 9 ? 38 : 32
    ctx.fillStyle = SHARE
    ctx.beginPath(); ctx.roundRect(left - 15, top - 10, w, 20, 10); ctx.fill()
    ctx.strokeStyle = '#fffaf2'; ctx.lineWidth = 1.5; ctx.stroke()
    ctx.drawImage(glyph('heart', 16, '#ffffff', s), left - 11, top - 6, 12, 12)
    ctx.fillStyle = '#ffffff'; ctx.font = '800 12px Pretendard, system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'
    ctx.fillText(String(n), left + 3, top + .5)
  }
  const ellipseOf = (st: Seat, r0: number) => ({
    rx: Math.abs(proj(st.x + r0, .06, st.z).x - st.sx),
    ry: Math.abs(proj(st.x, .06, st.z + r0).y - proj(st.x, .06, st.z - r0).y) / 2,
  })
  const ring = (ctx: CanvasRenderingContext2D, st: Seat, t: number) => {
    // 바닥 원을 화면 타원으로 (카메라가 좌우로 돌지 않아 가로·세로 반지름만 재면 됨)
    const { rx, ry } = ellipseOf(st, 1.25)
    const waves = Math.min(3, st.info.shared)
    ctx.save()
    ctx.strokeStyle = SHARE
    if (quiet || !st.active) {
      ctx.globalAlpha = .75; ctx.lineWidth = 3
      ctx.beginPath(); ctx.ellipse(st.sx, st.sy, rx * 1.08, ry * 1.08, 0, 0, Math.PI * 2); ctx.stroke()
    } else {
      for (let i = 0; i < waves; i++) {
        const u = ((t / 1.8) + i / waves + st.phase) % 1
        const k = 1 + u * .55
        ctx.globalAlpha = (1 - u) * .85
        ctx.lineWidth = 3.2 - u * 1.6
        ctx.beginPath(); ctx.ellipse(st.sx, st.sy, rx * k, ry * k, 0, 0, Math.PI * 2); ctx.stroke()
      }
    }
    ctx.restore()
  }

  // 가속 꺼짐(lite)은 점프하는 1.3초 동안 움직임을 멈춤 (그리는 건 카메라가 멈춘 순간 한 번뿐)
  const overlay = createOverlay(o.container, o.after, camera, draw, (calm) => !(overlay.mode.level === 'lite' && o.here().moving)
    && (seats.some((x) => x.expand > .01 && x.expand < .99) || (!calm && fxOn('f_shared'))))
  still = overlay.mode.level === 'still'
  // 서 있는 자리가 바뀌면(점프) 다시 그림 (still 단계에서도 펼침·숨김이 바뀌므로)
  let lastSeat = -1
  const poll = window.setInterval(() => {
    const h = o.here(); const k = h.seat * 2 + (h.moving ? 1 : 0)
    if (k === lastSeat) return
    lastSeat = k
    // 가속 꺼짐: 점프하는 동안(약 1.3초)은 겹 캔버스를 합성에서도 빼 둠 (화면 가득한 투명 층 하나를 매 프레임 섞는 일이 WARP 에서 점프 fps 를 깎았음)
    if (overlay.mode.level === 'lite') overlay.setHidden(h.moving)
    overlay.invalidate()
  }, 100)
  return {
    dispose() { clearInterval(poll); clearInterval(avoidPoll); avoidRo.disconnect(); overlay.dispose() },
  }
}
