/**
 * 벽 칸 모델을 돔 벽에 붙이기 (KAN-79, three/wallFit.ts · data/wall_fit_v3_9.json)
 * 표가 벽 칸 · 벽 모델 쌍을 빠짐없이 덮는지, 값이 말이 되는지, 미는 방향이 돔 벽 쪽인지
 */
import { describe, expect, it } from 'vitest'
import { SUB_WORDS } from '../data/interestWords'
import { BIG_SIZES, SLOTS_V38, fits } from '../data/roomPlanV38'
import { WALL_FIT_RAW, pushBack, wallFitOf } from '../three/wallFit'

const WALL_SLOTS = SLOTS_V38.filter((s) => s.slot_type === 'shared_big' && s.kind === 'wall')
const WALL_NODES = [...new Set(SUB_WORDS.flatMap((s) => s.words).filter((w) => w.size === '벽').map((w) => w.node))]
const PAIRS = WALL_SLOTS.flatMap((s) => WALL_NODES.filter((n) => fits(BIG_SIZES[n], s)).map((n) => [s, n] as const))

describe('벽 모델 맞춤 표 (wall_fit_v3_9.json)', () => {
  it('벽 모델이 들어갈 수 있는 칸 · 모델 쌍 11개가 모두 표에 있고, 표에 다른 쌍은 없음', () => {
    expect(WALL_SLOTS.map((s) => s.name).sort()).toEqual(['furniture_slot_04', 'furniture_slot_18', 'furniture_slot_20', 'furniture_slot_24'])
    expect(WALL_NODES.sort()).toEqual(['bike_rack_wall', 'dartboard_wall', 'fan_poster', 'photo_board', 'tv'])
    expect(PAIRS).toHaveLength(11)
    for (const [s, n] of PAIRS) expect(wallFitOf(s.name, n), `${s.name} ${n}`).not.toBeNull()
    const inTable = Object.entries(WALL_FIT_RAW).flatMap(([s, v]) => Object.keys(v.models).map((n) => `${s} ${n}`)).sort()
    expect(inTable).toEqual(PAIRS.map(([s, n]) => `${s.name} ${n}`).sort())
  })

  it('밀 거리 -0.15 ~ 0.35m, 기울기 0 ~ 20°, 고친 뒤 어디도 벽에 묻히지 않음', () => {
    for (const [slot, v] of Object.entries(WALL_FIT_RAW)) {
      expect(v.tilt_deg, slot).toBeGreaterThan(0)
      expect(v.tilt_deg, slot).toBeLessThanOrEqual(20)
      for (const [node, m] of Object.entries(v.models)) {
        expect(m.back_m, `${slot} ${node}`).toBeGreaterThanOrEqual(-0.15)
        expect(m.back_m, `${slot} ${node}`).toBeLessThanOrEqual(0.35)
        expect(m.gap_min_m, `${slot} ${node}`).toBeGreaterThanOrEqual(0)
      }
    }
  })

  it('20칸 다트판: 돔 벽 쪽(방 가운데에서 먼 쪽)으로 약 29cm 밀리고 높이는 그대로', () => {
    const s = WALL_SLOTS.find((x) => x.name === 'furniture_slot_20')!
    const fit = wallFitOf(s.name, 'dartboard_wall')!
    expect(fit.back).toBeCloseTo(0.29, 1)
    expect(fit.tilt).toBeCloseTo((13.6 * Math.PI) / 180, 3)
    const ry = (s.ry_deg * Math.PI) / 180
    const p = pushBack(s.pos_three, ry, fit.back)
    expect(Math.hypot(p[0] - s.pos_three[0], p[2] - s.pos_three[2])).toBeCloseTo(fit.back, 6)
    expect(p[1]).toBe(s.pos_three[1])
    expect(Math.hypot(p[0], p[2])).toBeGreaterThan(Math.hypot(s.pos_three[0], s.pos_three[2]) + 0.25)
  })

  it('18칸 벽걸이 자전거: 벽 판이 묻혀 있어 앞으로 당김', () => {
    expect(wallFitOf('furniture_slot_18', 'bike_rack_wall')!.back).toBeLessThan(0)
  })

  it('표에 없는 쌍 · 벽이 아닌 칸은 null (칸 원점에 똑바로)', () => {
    expect(wallFitOf('furniture_slot_24', 'tv')).toBeNull()
    expect(wallFitOf('furniture_slot_01', 'dartboard_wall')).toBeNull()
    expect(wallFitOf('furniture_slot_20', 'no_such_node')).toBeNull()
  })
})
