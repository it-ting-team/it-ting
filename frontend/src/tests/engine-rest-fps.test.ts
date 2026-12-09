/**
 * 두더지 숨쉬기 끊김 (KAN-121, 팀 피드백 2026-12-09): 저사양(idleStop)에서 쉬면 루프가 멈췄다가 4초마다 1.2초만 깨어나
 * 숨쉬기가 멈췄다 "뽕" 하고 이어졌다 (클립 mole_idle · mole_sit_idle* 은 첫 · 끝 자세가 같음, 원인은 코드).
 * 땅굴은 cb.restFps 를 주어 쉬는 동안에도 멈추지 않고 낮은 fps 로 계속 그린다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startLoop, type Quality } from '../three/engine'

const LOW: Quality = {
  level: 'low', tier: 'strong', pixelRatio: .55, antialias: false, shadows: false, post: false, maxFps: 0,
  idleStop: true, idleAfter: 1, lab: null, breatheEvery: 4, breatheFor: 1.2, bakeStrips: 2, bakeSamples: 4, panScale: .6, idleFps: 15,
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] })
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

/** 쉬는 동안 1초마다 그린 프레임 수 (처음 2초는 깨어 있는 구간이라 뺌) */
function framesPerSecond(restFps?: number) {
  const el = document.createElement('div')
  Object.defineProperty(el, 'clientWidth', { value: 800 }); Object.defineProperty(el, 'clientHeight', { value: 600 })
  const at: number[] = []
  const loop = startLoop(el, { resize() {}, frame: () => { at.push(performance.now()) }, busy: () => false, ...(restFps ? { restFps: () => restFps } : {}) }, { ...LOW })
  vi.advanceTimersByTime(12_000)
  loop.stop()
  const per = Array.from({ length: 10 }, (_, i) => at.filter((t) => t >= 2000 + i * 1000 && t < 3000 + i * 1000).length)
  return per
}

describe('저사양 쉬는 동안 그리기', () => {
  it('restFps 없음: 멈췄다가 4초마다 잠깐 깨어남 (예전 동작, 탐색 · 시작 화면)', () => {
    const per = framesPerSecond()
    expect(per.filter((n) => n === 0).length).toBeGreaterThanOrEqual(5) // 대부분의 초는 한 장도 안 그림
  })
  it('restFps 15: 매초 끊김 없이 약 15장', () => {
    const per = framesPerSecond(15)
    for (const n of per) { expect(n).toBeGreaterThanOrEqual(12); expect(n).toBeLessThanOrEqual(17) }
  })
})
