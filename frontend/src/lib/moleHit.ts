/*
 * 두더지 행동 휠 (KAN-118): 두더지를 눌렀는지 화면 좌표로 판정하고, 휠 버튼 자리를 정한다.
 * three 없이 쓰는 순수 함수 (3D 장면 three/roomScene.ts 와 휠 components/MoleActions.tsx 가 함께 씀, 단위 테스트 src/tests/mole-hit.test.ts)
 * 좌표는 모두 장면 컨테이너 기준 px, 위가 0.
 */

/** 화면 사각형 (x0 < x1, y0 위 < y1 아래) */
export interface ScreenBox { x0: number; y0: number; x1: number; y1: number }

/** 두더지가 화면에서 차지하는 자리. head = 머리 꼭대기, box = 발밑부터 머리까지 몸 사각형 */
export interface MoleScreen { x: number; y: number; box: ScreenBox }

/** 판정용: 화면 사각형 + 카메라에서 몸 가운데까지 거리(m) */
export interface MoleTarget { box: ScreenBox; depth: number }

/** 두더지 몸 반지름(m, 크기 1 기준). 가구가 이만큼보다 더 앞에 있어야 가구가 이김 */
export const MOLE_RADIUS = 0.36

/** 점이 사각형 안인지 (pad px 만큼 넉넉히) */
export function inBox(b: ScreenBox, x: number, y: number, pad = 0): boolean {
  return x >= b.x0 - pad && x <= b.x1 + pad && y >= b.y0 - pad && y <= b.y1 + pad
}

/**
 * 누른 점 아래의 두더지. 두 두더지가 겹치면 카메라에 가까운 쪽 하나만.
 * furnitureDepth: 같은 점에서 광선이 처음 맞은 가구까지 거리(m, 없으면 Infinity). 가구가 두더지 몸 앞면보다 앞이면 가구가 이김 (두더지가 탁자 뒤에 있을 때)
 */
export function pickMole(x: number, y: number, mine: MoleTarget | null, host: MoleTarget | null, furnitureDepth = Infinity, pad = 4): 'mine' | 'host' | null {
  const hit = (t: MoleTarget | null) => !!t && inBox(t.box, x, y, pad) && !(furnitureDepth < t.depth - MOLE_RADIUS)
  const m = hit(mine), h = hit(host)
  if (m && h) return mine!.depth <= host!.depth ? 'mine' : 'host'
  return m ? 'mine' : h ? 'host' : null
}

/* ---------- 휠 자리 ---------- */

/** 버튼 각도(도). 화면 좌표(아래가 +y)라 270° = 바로 위. 왼쪽부터 인사 · 두리번 · 헛발질 · 커피 (KAN-118 목업) */
export const WHEEL_ANGLES = [200, 245, 295, 340] as const
/**
 * 반지름(px): 두더지가 보통 크기일 때 radius, 확대해서 머리가 넓어지면 maxRadius 까지 늘림. 구름 지름(px), 화면 가장자리 여백(px)
 * hug: 머리 반쪽 폭(몸 사각형 반쪽 폭 × hug)만큼은 양 끝 버튼이 머리를 가리지 않게 비켜 둠
 */
export const WHEEL = { radius: 96, maxRadius: 150, size: 76, margin: 8, hug: .9 } as const

/** 반원 가운데에서 각 버튼 가운데까지 방향 (반지름 1). CSS 에서 반지름(--r)을 곱해 씀 */
export const WHEEL_DIRS = WHEEL_ANGLES.map((a) => {
  const r = (a * Math.PI) / 180
  return { x: +Math.cos(r).toFixed(4), y: +Math.sin(r).toFixed(4) }
})
/** 가장 아래 버튼(양 끝)이 반원 가운데보다 얼마나 아래인지 (반지름 1, 음수 = 위). 머리 꼭대기가 이 높이 */
export const WHEEL_LOW = Math.max(...WHEEL_DIRS.map((d) => d.y))
/** 양 끝 버튼이 가운데에서 옆으로 얼마나 떨어지는지 (반지름 1) */
const SIDE = Math.max(...WHEEL_DIRS.map((d) => Math.abs(d.x)))

/** 반원 가운데에서 각 버튼 가운데까지 (px) */
export function wheelOffsets(radius: number): { x: number; y: number }[] {
  return WHEEL_DIRS.map((d) => ({ x: Math.round(radius * d.x), y: Math.round(radius * d.y) }))
}
/** 반지름: 양 끝 버튼이 머리 옆에 붙되 머리를 가리지 않을 만큼. 두더지가 화면에서 커지면(창 크기·확대) 함께 늘어남 */
export function wheelRadius(p: MoleScreen): number {
  const half = Math.max(0, (p.box.x1 - p.box.x0) / 2) * WHEEL.hug
  return Math.round(Math.min(WHEEL.maxRadius, Math.max(WHEEL.radius, (half + WHEEL.size / 2) / SIDE)))
}

/**
 * 휠 자리: 반원 가운데(x, y)와 반지름 r. 양 끝 버튼(인사 · 커피)이 머리 꼭대기(p.x, p.y) 높이 양옆에 오게 두고,
 * 버튼이 화면(w × h) 밖으로 나가면 안쪽으로 밀어 넣음. 화면이 휠보다 좁으면 가운데에 둠
 */
export function wheelLayout(p: MoleScreen, w: number, h: number): { x: number; y: number; r: number } {
  const r = wheelRadius(p)
  const offs = wheelOffsets(r)
  const half = WHEEL.size / 2, m = WHEEL.margin
  const xs = offs.map((o) => o.x), ys = offs.map((o) => o.y)
  const lo = m + half - Math.min(...xs), hi = w - m - half - Math.max(...xs)
  const x = lo > hi ? w / 2 : Math.min(Math.max(p.x, lo), hi)
  const top = m + half - Math.min(...ys), bottom = h - m - half - Math.max(...ys)
  const y = top > bottom ? h / 2 : Math.min(Math.max(p.y - Math.round(WHEEL_LOW * r), top), bottom)
  return { x, y, r }
}

/** 두 화면 위치가 1px 넘게 다른지 (바뀔 때만 알리려고) */
export function moleScreenChanged(a: MoleScreen | null, b: MoleScreen | null): boolean {
  if (!a || !b) return a !== b
  const d = (p: number, q: number) => Math.abs(p - q) >= 1
  return d(a.x, b.x) || d(a.y, b.y) || d(a.box.x0, b.box.x0) || d(a.box.x1, b.box.x1) || d(a.box.y0, b.box.y0) || d(a.box.y1, b.box.y1)
}
