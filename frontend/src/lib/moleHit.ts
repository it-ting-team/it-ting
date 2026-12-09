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
/** 반원 반지름(px), 구름 지름(px), 화면 가장자리 여백(px), 머리 꼭대기에서 반원 가운데까지(px) */
export const WHEEL = { radius: 96, size: 76, margin: 8, lift: 14 } as const

/** 반원 가운데에서 각 버튼 가운데까지 (px) */
export const WHEEL_OFFSETS = WHEEL_ANGLES.map((a) => {
  const r = (a * Math.PI) / 180
  return { x: Math.round(WHEEL.radius * Math.cos(r)), y: Math.round(WHEEL.radius * Math.sin(r)) }
})

/**
 * 반원 가운데 자리. 머리 꼭대기(head) 조금 위에 두고, 버튼이 화면(w × h) 밖으로 나가면 안쪽으로 밀어 넣음.
 * 화면이 휠보다 좁으면 가운데에 둠
 */
export function wheelCenter(head: { x: number; y: number }, w: number, h: number): { x: number; y: number } {
  const half = WHEEL.size / 2, m = WHEEL.margin
  const xs = WHEEL_OFFSETS.map((o) => o.x), ys = WHEEL_OFFSETS.map((o) => o.y)
  const lo = m + half - Math.min(...xs), hi = w - m - half - Math.max(...xs)
  const x = lo > hi ? w / 2 : Math.min(Math.max(head.x, lo), hi)
  const top = m + half - Math.min(...ys), bottom = h - m - half - Math.max(...ys)
  const y = top > bottom ? h / 2 : Math.min(Math.max(head.y - WHEEL.lift, top), bottom)
  return { x, y }
}

/** 두 화면 위치가 1px 넘게 다른지 (바뀔 때만 알리려고) */
export function moleScreenChanged(a: MoleScreen | null, b: MoleScreen | null): boolean {
  if (!a || !b) return a !== b
  const d = (p: number, q: number) => Math.abs(p - q) >= 1
  return d(a.x, b.x) || d(a.y, b.y) || d(a.box.x0, b.box.x0) || d(a.box.x1, b.box.x1) || d(a.box.y0, b.box.y0) || d(a.box.y1, b.box.y1)
}
