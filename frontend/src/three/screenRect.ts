/**
 * 3D 상자를 화면 사각형으로 (three.js 없이 숫자만 다뤄서 테스트하기 쉽게 따로 둠).
 * 우체통 둘러보기 강조(roomScene onMailboxScreen, KAN-115)가 씀
 */

/** 장면 컨테이너 기준 CSS px 사각형 (위가 0) */
export interface ScreenRect { x: number; y: number; w: number; h: number }

/**
 * Vector3.project(camera) 를 거친 점들(NDC, -1~1)을 감싸는 화면 사각형.
 * 점 하나라도 카메라 뒤(z ≥ 1)면 사각형이 뒤집혀 나오므로 null (숨김)
 */
export function rectFromNdc(points: readonly { x: number; y: number; z: number }[], W: number, H: number): ScreenRect | null {
  if (points.length === 0) return null
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const p of points) {
    if (!(p.z < 1)) return null
    const x = (p.x * .5 + .5) * W, y = (-p.y * .5 + .5) * H
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/** 1px 넘게 바뀌었는지 (null ↔ 값 바뀜 포함). 프레임마다 알리지 않으려고 */
export function screenRectMoved(a: ScreenRect | null, b: ScreenRect | null): boolean {
  if (!a || !b) return a !== b
  return Math.abs(a.x - b.x) >= 1 || Math.abs(a.y - b.y) >= 1 || Math.abs(a.w - b.w) >= 1 || Math.abs(a.h - b.h) >= 1
}
