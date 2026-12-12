/**
 * 접촉 그림자 판 위치 (three/contactShadow.ts): 디자이너 room_base_v3_1 의 수납장·스탠드·큰 화분 판이 가구에서 1.2m 떨어져
 * 방 바깥에 떠 있던 문제 (2026-11-22). 실제 glb 의 숫자로 확인
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { SHADOW_OFFSET_MAX, placeShadow, shadowFixedPos, shadowOffset } from '../three/contactShadow'

// shadow_round_table 과 같은 판 메시 가운데 (glb accessor min/max: x -1.22~-0.22, z -1.68~-0.68)
const C = { x: -0.72, z: -1.18 }

describe('접촉 그림자 판', () => {
  it('translation 0 + 크기 배율만 있는 판(수납장 · 스탠드 · 큰 화분)은 가구 아래로 옮겨짐', () => {
    for (const [name, sc] of [['cabinet', { x: 1.15, z: 0.75 }], ['lamp', { x: 0.65, z: 0.65 }], ['plant', { x: 0.8, z: 0.8 }]] as const) {
      const before = shadowOffset(C, sc, { x: 0, z: 0 })
      expect(Math.hypot(before.x, before.z), `${name} 원래는 방 바깥으로 떠 있음`).toBeGreaterThan(0.5)
      const p = shadowFixedPos(C, sc, { x: 0, z: 0 })
      const after = shadowOffset(C, sc, p)
      expect(Math.hypot(after.x, after.z), name).toBeCloseTo(0, 6)
    }
  })
  it('원탁(translation 0.72, 1.18)과 방석처럼 이미 가구 아래인 판은 그대로', () => {
    expect(shadowFixedPos(C, { x: 1, z: 1 }, { x: 0.72, z: 1.18 })).toEqual({ x: 0.72, z: 1.18 })
    const cush = { x: -0.1, z: -1.5 } // 방석 판 메시 가운데 + translation (0.1, 1.5)
    expect(shadowFixedPos(cush, { x: 1, z: 1 }, { x: 0.1, z: 1.5 })).toEqual({ x: 0.1, z: 1.5 })
    expect(SHADOW_OFFSET_MAX).toBeLessThan(0.5)
  })
})

describe('12월 장식 그림자판 놓기 (placeShadow, KAN-149)', () => {
  // 1m 판(가운데 C 로 치우침)을 만든 뒤 놓은 자리의 판 가운데 · 지름을 월드로 잼
  const plate = () => {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(C.x, 0, C.z)
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial()); m.scale.set(0.8, 1, 0.8); m.position.y = 0.002
    return m
  }
  const worldBox = (m: THREE.Mesh) => { m.updateMatrixWorld(true); return new THREE.Box3().setFromObject(m) }
  it('지름 d 판을 (cx, cz) 아래에 놓음', () => {
    const m = plate()
    placeShadow(m, { shadow_center: [-0.05, 0.35], shadow_d: 0.96 })
    const b = worldBox(m)
    expect((b.min.x + b.max.x) / 2).toBeCloseTo(-0.05, 6)
    expect((b.min.z + b.max.z) / 2).toBeCloseTo(0.35, 6)
    expect(b.max.x - b.min.x).toBeCloseTo(0.96, 6)
    expect(b.max.z - b.min.z).toBeCloseTo(0.96, 6)
    expect(m.position.y).toBe(0.002)
  })
  it('가운데를 안 주면 원점 아래, 지름이 없으면 그대로', () => {
    const m = plate()
    placeShadow(m, { shadow_d: 0.5 })
    const b = worldBox(m)
    expect((b.min.x + b.max.x) / 2).toBeCloseTo(0, 6)
    expect(b.max.x - b.min.x).toBeCloseTo(0.5, 6)
    const n = plate()
    placeShadow(n, {})
    expect(n.scale.x).toBe(0.8)
    expect(n.position.x).toBe(0)
  })
})
