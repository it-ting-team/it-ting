/**
 * 두더지 행동 휠 (KAN-118): 두더지 누름 판정(화면 좌표)과 휠 자리 (lib/moleHit.ts)
 */
import { describe, expect, it } from 'vitest'
import { inBox, moleScreenChanged, pickMole, wheelLayout, wheelOffsets, wheelRadius, WHEEL, type MoleScreen, type MoleTarget } from '../lib/moleHit'

const target = (x0: number, y0: number, x1: number, y1: number, depth: number): MoleTarget => ({ box: { x0, y0, x1, y1 }, depth })

describe('두더지 누름 판정', () => {
  const mine = target(100, 100, 160, 200, 5)
  const host = target(140, 90, 210, 210, 6) // 내 두더지 뒤에서 오른쪽으로 겹침

  it('사각형 안이면 그 두더지, 밖이면 없음', () => {
    expect(pickMole(120, 150, mine, null)).toBe('mine')
    expect(pickMole(300, 150, mine, null)).toBeNull()
    expect(pickMole(190, 150, mine, host)).toBe('host')
  })

  it('가장자리 여유(pad)만큼은 안으로 침', () => {
    expect(inBox(mine.box, 97, 150, 4)).toBe(true)
    expect(inBox(mine.box, 95, 150, 4)).toBe(false)
  })

  it('두 두더지가 겹치면 카메라에 가까운 쪽 하나만', () => {
    expect(pickMole(150, 150, mine, host)).toBe('mine')
    expect(pickMole(150, 150, { ...mine, depth: 7 }, host)).toBe('host')
  })

  it('집주인만 있는 자리를 누르면 내 두더지가 아님', () => {
    expect(pickMole(200, 120, mine, host)).toBe('host')
  })

  it('가구가 두더지 몸보다 앞이면 가구, 뒤면 두더지', () => {
    expect(pickMole(120, 150, mine, null, 4)).toBeNull() // 탁자가 앞 (4m < 5m − 몸 반지름)
    expect(pickMole(120, 150, mine, null, 4.8)).toBe('mine') // 몸에 걸친 거리
    expect(pickMole(120, 150, mine, null, 8)).toBe('mine') // 뒤 벽
  })
})

describe('휠 자리', () => {
  const half = WHEEL.size / 2
  /** 머리 꼭대기 (x, y), 몸 사각형 폭 w px */
  const mole = (x: number, y: number, w = 110): MoleScreen => ({ x, y, box: { x0: x - w / 2, y0: y, x1: x + w / 2, y1: y + w * 1.6 } })
  const buttons = (p: MoleScreen, W = 1000, H = 800) => {
    const c = wheelLayout(p, W, H)
    return wheelOffsets(c.r).map((o) => ({ x: c.x + o.x, y: c.y + o.y }))
  }

  it('버튼은 왼쪽부터 순서대로', () => {
    const xs = buttons(mole(500, 400)).map((b) => b.x)
    expect(xs).toEqual([...xs].sort((a, b) => a - b))
  })

  it('양 끝(인사 · 커피)은 머리 꼭대기 높이 양옆, 가운데 둘은 머리보다 위 (KAN-118 후속: 휠이 머리에서 떨어져 떠 있던 문제)', () => {
    const p = mole(500, 400)
    const [greet, look, scratch, drink] = buttons(p)
    for (const b of [greet, drink]) expect(Math.abs(b.y - p.y)).toBeLessThanOrEqual(1)
    expect(greet.x).toBeLessThan(p.x)
    expect(drink.x).toBeGreaterThan(p.x)
    for (const b of [look, scratch]) expect(b.y + half).toBeLessThan(p.y) // 머리를 가리지 않음
  })

  it('보통 크기는 반지름 96px, 두더지가 화면에서 커지면 반지름도 늘어 양 끝이 머리를 가리지 않음 (최대 maxRadius)', () => {
    expect(wheelRadius(mole(500, 400))).toBe(WHEEL.radius)
    for (const w of [110, 200, 260, 320]) {
      const p = mole(500, 400, w)
      const r = wheelRadius(p)
      const [greet] = wheelOffsets(r)
      if (r < WHEEL.maxRadius) expect(-greet.x - half).toBeGreaterThanOrEqual((w / 2) * WHEEL.hug - 1)
    }
    expect(wheelRadius(mole(500, 400, 260))).toBeGreaterThan(WHEEL.radius)
    expect(wheelRadius(mole(500, 400, 2000))).toBe(WHEEL.maxRadius)
  })

  it('화면 가장자리면 버튼이 다 보이게 안쪽으로 밀어 넣음', () => {
    const w = 1000, h = 800
    for (const p of [mole(10, 20), mole(990, 20), mole(500, 790)]) {
      for (const b of buttons(p, w, h)) {
        expect(b.x - half).toBeGreaterThanOrEqual(WHEEL.margin)
        expect(b.x + half).toBeLessThanOrEqual(w - WHEEL.margin)
        expect(b.y - half).toBeGreaterThanOrEqual(WHEEL.margin)
        expect(b.y + half).toBeLessThanOrEqual(h - WHEEL.margin)
      }
    }
  })

  it('화면이 휠보다 좁으면 가운데', () => {
    const c = wheelLayout(mole(10, 10), 100, 80)
    expect([c.x, c.y]).toEqual([50, 40])
  })

  it('1px 넘게 바뀔 때만 알림', () => {
    const a = { x: 10, y: 10, box: { x0: 0, y0: 10, x1: 20, y1: 50 } }
    expect(moleScreenChanged(a, { ...a, x: 10.5 })).toBe(false)
    expect(moleScreenChanged(a, { ...a, box: { ...a.box, y1: 52 } })).toBe(true)
    expect(moleScreenChanged(a, null)).toBe(true)
    expect(moleScreenChanged(null, null)).toBe(false)
  })
})
