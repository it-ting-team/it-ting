import { beforeEach, describe, expect, it, vi } from 'vitest'

// KAN-114: GPU 인데 처음 2초가 느린지 판정(중앙값)하고, 느렸던 것은 이 탭에서만 (기억하지 않음)
vi.mock('../lib/graphicsTier', () => ({ graphicsTier: () => 'gpu' }))

const KEY = 'digul.tier.v1'
/** 새 탭 흉내: 모듈 상태(이 탭에서 느렸는지, 저장값)를 새로 불러옴 */
const fresh = async () => {
  vi.resetModules()
  return import('../lib/deviceTier')
}

beforeEach(() => {
  localStorage.clear()
})

describe('isSlowStart (처음 2초 프레임 간격 판정)', () => {
  it('빠른 프레임 사이에 한 번 길게 멈춘 것은 느리지 않음 (평균은 64ms)', async () => {
    const { isSlowStart } = await fresh()
    const gaps = [...Array(30).fill(16.7), 1500]
    expect(gaps.reduce((a, b) => a + b, 0) / gaps.length).toBeGreaterThan(50)
    expect(isSlowStart(gaps)).toBe(false)
  })

  it('대부분 프레임이 길면 느림', async () => {
    const { isSlowStart } = await fresh()
    expect(isSlowStart(Array(34).fill(60))).toBe(true)
  })

  it('빈 목록은 느리지 않음', async () => {
    const { isSlowStart } = await fresh()
    expect(isSlowStart([])).toBe(false)
  })

  it('짝수 개면 가운데 두 값의 평균으로 (50 은 넘지 않음)', async () => {
    const { isSlowStart } = await fresh()
    expect(isSlowStart([40, 60])).toBe(false)
    expect(isSlowStart([40, 62, 70, 80])).toBe(true)
  })
})

describe('GPU 인데 느렸던 것은 이 탭에서만', () => {
  it('noteGpuSlow 전에는 고화질, 뒤에는 이 탭에서 저사양 단계', async () => {
    const t = await fresh()
    expect(t.gpuSlowThisTab()).toBe(false)
    expect(t.deviceTier()).toBe('gpu')
    t.noteGpuSlow()
    expect(t.gpuSlowThisTab()).toBe(true)
    expect(['strong', 'weak']).toContain(t.deviceTier())
  })

  it('저장하지 않음: localStorage 에 downAt 이 없고, 새 탭은 다시 고화질', async () => {
    const t = await fresh()
    t.noteGpuSlow()
    expect(localStorage.getItem(KEY) ?? '').not.toContain('downAt')
    const next = await fresh()
    expect(next.gpuSlowThisTab()).toBe(false)
    expect(next.deviceTier()).toBe('gpu')
  })

  it('옛 기록의 downAt(방금 시각)은 읽지 않고, strong/weak 판정값은 그대로', async () => {
    localStorage.setItem(KEY, JSON.stringify({ v: 1, low: 'weak', score: 200, downAt: Date.now(), at: Date.now() }))
    const t = await fresh()
    expect(t.gpuSlowThisTab()).toBe(false)
    expect(t.deviceTier()).toBe('gpu')
    expect(t.lowTier()).toBe('weak')
    const info = t.tierInfo()
    expect(info.stored).toEqual(expect.objectContaining({ low: 'weak', score: 200 }))
    expect(info.stored).not.toHaveProperty('downAt')
    // 다음에 저장값을 쓰면(저사양 단계 판정) downAt 이 빠진 채로 남음
    for (const ms of [10, 10, 10]) t.noteRenderCost('hole', ms, 1)
    expect(localStorage.getItem(KEY)).not.toContain('downAt')
  })
})
