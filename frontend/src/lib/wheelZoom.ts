/**
 * 탐색 들판 줌 휠 → 단계 줌 (ExploreBurrow, camera_zoom_spec 6).
 * 누적 deltaY 가 ±WHEEL_STEP 이면 한 단계, 한 단계 바꾼 뒤 WHEEL_QUIET(ms) 동안 들어오는 휠은 무시, 한동안 안 굴렸으면 새로 셈.
 *
 * 트랙패드 핀치(맥 두 손가락 벌리기 · 오므리기): Chrome · Edge · Firefox 는 ctrlKey 가 붙은 wheel 로 보내고 deltaY 가 작음
 * (오므리기 = +, 벌리기 = −, 마우스 휠과 같은 방향). 예전에는 ctrl+wheel 을 브라우저 확대로 보고 그냥 넘겨서 핀치로 줌이 안 됐음 (KAN-117).
 * 이제 캔버스 위에서는 같은 단계 줌으로 받고, 값이 작으니 PINCH_GAIN 배로 셈 (땅굴 방 roomScene 의 핀치와 같은 배수)
 */
export const WHEEL_STEP = 80
export const WHEEL_QUIET = 250
export const PINCH_GAIN = 4

export interface WheelLike { deltaY: number; deltaMode: number; ctrlKey: boolean }

/** 휠 하나 → 줌 단계 변화 (−1 가까이 · +1 멀리 · 0 아직). 화면마다 하나씩 만들어 씀 */
export function wheelZoomer() {
  let acc = 0, quietUntil = 0, last = 0
  return (e: WheelLike, now: number): -1 | 0 | 1 => {
    if (now < quietUntil) return 0
    if (now - last > WHEEL_QUIET) acc = 0
    last = now
    acc += e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 800 : 1) * (e.ctrlKey ? PINCH_GAIN : 1)
    if (Math.abs(acc) < WHEEL_STEP) return 0
    const step = acc > 0 ? 1 : -1
    acc = 0; quietUntil = now + WHEEL_QUIET
    return step
  }
}
