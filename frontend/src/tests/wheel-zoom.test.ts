/**
 * 탐색 들판 줌 휠 (lib/wheelZoom.ts, KAN-117 QA "터치패드 줌이 안 됨").
 * 맥 트랙패드 핀치는 ctrlKey 가 붙은 작은 deltaY 의 wheel 로 들어옴 → 마우스 휠과 같은 단계 줌이 되어야 함
 */
import { describe, expect, it } from 'vitest'
import { PINCH_GAIN, WHEEL_QUIET, WHEEL_STEP, wheelZoomer } from '../lib/wheelZoom'

const wheel = (deltaY: number, ctrlKey = false, deltaMode = 0) => ({ deltaY, deltaMode, ctrlKey })

/** 16ms 간격으로 이어서 굴림 → 처음 단계가 바뀐 결과 (없으면 0) */
function roll(events: ReturnType<typeof wheel>[], t0 = 1000) {
  const z = wheelZoomer()
  const steps = events.map((e, i) => z(e, t0 + i * 16))
  return steps.find((s) => s !== 0) ?? 0
}

describe('마우스 휠', () => {
  it('한 칸(100)이면 바로 한 단계, 아래로 = 멀리 · 위로 = 가까이', () => {
    expect(roll([wheel(100)])).toBe(1)
    expect(roll([wheel(-100)])).toBe(-1)
  })
  it('줄 단위(deltaMode 1)도 셈', () => {
    expect(roll([wheel(3, false, 1)])).toBe(1)
  })
  it('한 단계 바꾼 뒤 WHEEL_QUIET 동안은 무시, 지나면 다시', () => {
    const z = wheelZoomer()
    expect(z(wheel(100), 1000)).toBe(1)
    expect(z(wheel(100), 1000 + WHEEL_QUIET - 1)).toBe(0)
    expect(z(wheel(100), 1000 + WHEEL_QUIET + 1)).toBe(1)
  })
  it('한동안 안 굴렸으면 누적을 새로 셈', () => {
    const z = wheelZoomer()
    expect(z(wheel(WHEEL_STEP - 1), 1000)).toBe(0)
    expect(z(wheel(WHEEL_STEP - 1), 1000 + WHEEL_QUIET + 1)).toBe(0)
  })
})

describe('트랙패드 핀치 (ctrl + wheel)', () => {
  // Chrome 맥 핀치: 한 이벤트에 deltaY 가 대략 ±1~5
  it('벌리기(−)는 가까이, 오므리기(+)는 멀리 — 작은 값이 이어져도 한 단계가 됨', () => {
    expect(roll(Array.from({ length: 10 }, () => wheel(-3, true)))).toBe(-1)
    expect(roll(Array.from({ length: 10 }, () => wheel(3, true)))).toBe(1)
  })
  it('같은 양이면 ctrl 없는 휠보다 PINCH_GAIN 배 빨리 넘음', () => {
    const per = 3, need = Math.ceil(WHEEL_STEP / (per * PINCH_GAIN))
    const z = wheelZoomer()
    const steps = Array.from({ length: need }, (_, i) => z(wheel(-per, true), 1000 + i * 16))
    expect(steps.slice(0, -1).every((s) => s === 0)).toBe(true)
    expect(steps.at(-1)).toBe(-1)
  })
})
