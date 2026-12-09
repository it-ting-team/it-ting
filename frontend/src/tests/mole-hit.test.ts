/**
 * 두더지 행동 휠 (KAN-118): 두더지 누름 판정(화면 좌표)과 휠 자리 (lib/moleHit.ts)
 */
import { describe, expect, it } from 'vitest'
import { inBox, moleScreenChanged, pickMole, wheelCenter, WHEEL, WHEEL_OFFSETS, type MoleTarget } from '../lib/moleHit'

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

  it('버튼은 왼쪽부터 순서대로, 모두 머리보다 위', () => {
    const xs = WHEEL_OFFSETS.map((o) => o.x)
    expect(xs).toEqual([...xs].sort((a, b) => a - b))
    for (const o of WHEEL_OFFSETS) expect(o.y).toBeLessThan(0)
  })

  it('화면 가운데면 머리 바로 위', () => {
    expect(wheelCenter({ x: 500, y: 400 }, 1000, 800)).toEqual({ x: 500, y: 400 - WHEEL.lift })
  })

  it('화면 가장자리면 버튼이 다 보이게 안쪽으로 밀어 넣음', () => {
    const w = 1000, h = 800
    for (const head of [{ x: 10, y: 20 }, { x: 990, y: 20 }]) {
      const c = wheelCenter(head, w, h)
      for (const o of WHEEL_OFFSETS) {
        expect(c.x + o.x - half).toBeGreaterThanOrEqual(WHEEL.margin)
        expect(c.x + o.x + half).toBeLessThanOrEqual(w - WHEEL.margin)
        expect(c.y + o.y - half).toBeGreaterThanOrEqual(WHEEL.margin)
      }
    }
  })

  it('화면이 휠보다 좁으면 가운데', () => {
    expect(wheelCenter({ x: 10, y: 10 }, 100, 80)).toEqual({ x: 50, y: 40 })
  })

  it('1px 넘게 바뀔 때만 알림', () => {
    const a = { x: 10, y: 10, box: { x0: 0, y0: 10, x1: 20, y1: 50 } }
    expect(moleScreenChanged(a, { ...a, x: 10.5 })).toBe(false)
    expect(moleScreenChanged(a, { ...a, box: { ...a.box, y1: 52 } })).toBe(true)
    expect(moleScreenChanged(a, null)).toBe(true)
    expect(moleScreenChanged(null, null)).toBe(false)
  })
})
