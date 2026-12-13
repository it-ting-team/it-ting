import { describe, expect, it } from 'vitest'
import { BLOCKED_PAIRS, MAX_WORN, MOLE_ITEMS, MOLE_PARTS, randomWorn } from '../data/moleItems'

/** 랜덤으로 꾸미기 (KAN-153): 온보딩 1 · 내 땅굴 꾸미기 모드가 같이 씀 */
describe('randomWorn', () => {
  const part = (id: string) => MOLE_ITEMS.find((i) => i.id === id)!.part

  it('부위마다 하나씩, 최대 개수 안에서 고른다', () => {
    for (let n = 0; n < 300; n++) {
      const worn = randomWorn()
      expect(worn).toHaveLength(Math.min(MAX_WORN, MOLE_PARTS.length))
      expect(new Set(worn.map(part)).size).toBe(worn.length)
    }
  })

  it('같이 못 끼는 조합은 어떤 순서로 뽑혀도 나오지 않는다', () => {
    // 부위마다 모든 칸을 골고루: 앞 부위의 아이템 하나를 고정하고 뒤 부위를 처음부터 끝까지 훑음
    for (const [a, b] of BLOCKED_PAIRS) for (let i = 0; i < 60; i++) for (let j = 0; j < 60; j += 3) {
      let k = 0
      const worn = randomWorn(() => (k++ === 0 ? i / 60 : j / 60))
      expect(worn.includes(a) && worn.includes(b)).toBe(false)
    }
  })
})
