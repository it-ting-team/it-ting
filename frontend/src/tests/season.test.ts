/**
 * 12월 한정 크리스마스 트리 (KAN-149, data/season.ts · three/roomScene.ts)
 * - 한국 시간 12월 1일 00:00 ~ 31일 23:59 에만 트리. 기기 시간대와 상관없이 한국 날짜로 봄
 * - 시연 손잡이 ?season=xmas → 늘 트리, ?season=off → 늘 화분, 모르는 값은 날짜대로
 * - 트리 glb: 노드 xmas_tree, 꾸미기 칠하기(팔레트 재질 M_<자리>)를 받지 않는 M_xmas_* 재질만
 * - 방 기본 glb 의 화분(floor_plant_big)은 메시 묶음이라 메시만 숨기고 트리를 자식으로 넣을 수 있음
 */
import fs from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { currentSeason, kstMonth, seasonOf } from '../data/season'
import { PALETTE_KEYS } from '../data/roomStyle'

const at = (iso: string) => new Date(iso)

describe('계절 장식: 한국 시간 12월', () => {
  it('한국 시간 11/30 23:59 은 화분, 12/1 00:00 부터 트리', () => {
    expect(seasonOf(null, at('2026-11-30T14:59:59Z'))).toBeNull()
    expect(seasonOf(null, at('2026-11-30T15:00:00Z'))).toBe('xmas')
  })
  it('한국 시간 12/31 23:59 까지 트리, 1/1 00:00 부터 화분', () => {
    expect(seasonOf(null, at('2026-12-31T14:59:59Z'))).toBe('xmas')
    expect(seasonOf(null, at('2026-12-31T15:00:00Z'))).toBeNull()
  })
  it('UTC 로는 11월 30일이어도 한국이 12월이면 트리 (해외 시간대 기기)', () => {
    expect(kstMonth(at('2026-11-30T20:00:00Z'))).toBe(12)
    expect(seasonOf(null, at('2026-11-30T20:00:00Z'))).toBe('xmas')
  })
  it('다른 달(6월 · 1월)은 화분', () => {
    expect(seasonOf(null, at('2026-06-15T03:00:00Z'))).toBeNull()
    expect(seasonOf(null, at('2027-01-10T03:00:00Z'))).toBeNull()
  })
})

describe('계절 장식: 시연 손잡이 ?season=', () => {
  afterEach(() => { history.replaceState(null, '', '/') })
  it('xmas 는 날짜와 상관없이 트리, off 는 12월에도 화분', () => {
    expect(seasonOf('xmas', at('2026-06-15T03:00:00Z'))).toBe('xmas')
    expect(seasonOf('off', at('2026-12-24T03:00:00Z'))).toBeNull()
  })
  it('모르는 값은 날짜대로', () => {
    expect(seasonOf('summer', at('2026-12-24T03:00:00Z'))).toBe('xmas')
    expect(seasonOf('summer', at('2026-06-15T03:00:00Z'))).toBeNull()
  })
  it('주소에서 읽음 (currentSeason)', () => {
    history.replaceState(null, '', '/burrow?season=xmas')
    expect(currentSeason()).toBe('xmas')
    history.replaceState(null, '', '/burrow?season=off')
    expect(currentSeason()).toBeNull()
  })
})

/** glb 의 JSON 덩어리 */
const glbJson = (file: string) => {
  const buf = fs.readFileSync(file)
  const len = buf.readUInt32LE(12)
  return JSON.parse(buf.subarray(20, 20 + len).toString('utf8')) as {
    nodes: { name: string; mesh?: number; children?: number[] }[]
    meshes: { primitives: { material?: number }[] }[]
    materials: { name: string }[]
  }
}

describe('크리스마스 트리 모델', () => {
  const tree = glbJson('src/assets/models/room/xmas_tree_v1_draco_webp.glb')
  it('노드 xmas_tree 하나', () => {
    expect(tree.nodes.map((n) => n.name)).toEqual(['xmas_tree'])
  })
  it('재질은 모두 M_xmas_* (꾸미기 칠하기 · 테마 색을 받지 않음)', () => {
    const names = tree.materials.map((m) => m.name)
    expect(names.length).toBeGreaterThan(3)
    for (const n of names) {
      expect(n).toMatch(/^M_xmas_/)
      expect(PALETTE_KEYS.some((k) => n === `M_${k}`)).toBe(false)
    }
  })
  it('방 기본 glb 의 화분은 메시 묶음(재질 여럿) + 접지 그림자판 자식', () => {
    const base = glbJson('src/assets/models/room/room_base_v3_1_draco_webp.glb')
    const pot = base.nodes.find((n) => n.name === 'floor_plant_big')!
    expect(base.meshes[pot.mesh!].primitives.length).toBeGreaterThan(1)
    expect(pot.children?.map((i) => base.nodes[i].name)).toEqual(['shadow_floor_plant_big'])
  })
})
