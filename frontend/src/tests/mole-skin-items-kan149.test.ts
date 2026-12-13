// @vitest-environment node
/**
 * KAN-149 물감 자국 · 볼 반창고를 두더지 몸 뼈 가중치로 붙이기 (accessories v1.5, moleDress.bindToMole)
 * - glb 의 두 아이템은 두더지와 같은 뼈대(root, foot_L, foot_R, lower_body, upper_body, arm_L, arm_R)를 한 벌씩 들고 있음
 * - GLTFLoader 는 같은 이름 노드에 _1 꼬리를 붙임 → 두 번째 아이템의 뼈는 root_1 … 로 읽힘. 꼬리를 떼고 두더지 뼈를 찾아야 함
 * - 두더지 glb 는 Draco 압축이라 node 에서 못 읽음 → 같은 뼈대(이름 · 기본 자세)를 가진 반창고 뼈대를 두더지 대신 씀
 * - glb 를 GLTFLoader 로 읽으려고 node 환경 (jsdom 에서는 glb 머리를 못 알아봄)
 */
import { beforeAll, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { bindToMole, moleBoneName } from '../three/moleDress'

const MOLE_BONES = ['root', 'foot_L', 'foot_R', 'lower_body', 'upper_body', 'arm_L', 'arm_R']
let acc: GLTF

beforeAll(async () => {
  const FS = 'node:fs' // 브라우저 타입에 node 가 없어서 문자열로 불러옴 (rules.test 와 같은 방식)
  const fs = (await import(/* @vite-ignore */ FS)) as { readFileSync(p: string): Uint8Array }
  const raw = fs.readFileSync('src/assets/models/accessories.glb')
  acc = await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer, '')
})

const skinOf = (o: THREE.Object3D) => o.getObjectByProperty('isSkinnedMesh', true) as THREE.SkinnedMesh
/** 메시의 정점 i 가 뼈를 따라 그려지는 월드 위치 */
const at = (m: THREE.SkinnedMesh, i: number) => {
  const v = new THREE.Vector3().fromBufferAttribute(m.geometry.attributes.position, i)
  return m.applyBoneTransform(i, v).applyMatrix4(m.matrixWorld)
}

describe('몸 뼈 가중치로 붙는 아이템 (KAN-149)', () => {
  it('스킨 아이템은 물감 자국 · 볼 반창고 둘, 둘 다 두더지 뼈 7개에 묶임', () => {
    const skinned = acc.scene.children.filter((o) => o.userData.skin === 'mole').map((o) => o.name).sort()
    expect(skinned).toEqual(['bandage', 'paint_smudge'])
    for (const id of skinned) {
      const sm = skinOf(acc.scene.getObjectByName(id)!)
      expect(sm, id).toBeTruthy()
      expect(sm.skeleton.bones.map((b) => moleBoneName(b.name)), id).toEqual(MOLE_BONES)
    }
  })

  it('뼈 이름 꼬리: 두 번째 아이템의 root_1 → root, 꼬리 없는 이름은 그대로', () => {
    expect(moleBoneName('root_1')).toBe('root')
    expect(moleBoneName('upper_body_2')).toBe('upper_body')
    expect(moleBoneName('foot_L')).toBe('foot_L')
    const names = MOLE_BONES.flatMap((b) => [skinOf(acc.scene.getObjectByName('bandage')!), skinOf(acc.scene.getObjectByName('paint_smudge')!)].map((m) => m.skeleton.bones[MOLE_BONES.indexOf(b)].name))
    expect(new Set(names).size).toBe(MOLE_BONES.length * 2) // 두 아이템의 뼈는 서로 다른 노드 (한쪽은 _1 꼬리)
  })

  it('두더지 뼈에 다시 묶으면 기본 자세에서 glb 자리 그대로, 고개(upper_body)를 돌리면 같이 돌아감', () => {
    const mole = acc.scene.getObjectByName('bandage')!.clone(true) // 두더지 대신: 같은 뼈대
    const molePaint = acc.scene.getObjectByName('paint_smudge')!
    acc.scene.updateMatrixWorld(true)
    mole.updateMatrixWorld(true)
    const src = skinOf(molePaint)
    const out = bindToMole(molePaint, mole)!
    expect(out).toBeTruthy()
    expect(out.name).toBe('paint_smudge')
    expect(out.userData.skin).toBe('mole')
    const m = skinOf(out) // 첫 재질 메시 (glb 의 첫 메시와 같은 것)
    expect(m.skeleton.bones.every((b, k) => b.name === MOLE_BONES[k] && mole.getObjectById(b.id))).toBe(true)
    m.updateMatrixWorld(true)
    const n = m.geometry.attributes.position.count
    for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 50))) expect(at(m, i).distanceTo(at(src, i)), `v${i}`).toBeLessThan(1e-5)

    // 고개 돌리기: 두더지 upper_body 를 돌리면 물감도 따라 움직임 (안 묶였으면 그대로 있음)
    const head = mole.getObjectByName('upper_body')!
    const before = at(m, 0)
    head.rotateY(0.5)
    mole.updateMatrixWorld(true)
    m.skeleton.update()
    expect(at(m, 0).distanceTo(before)).toBeGreaterThan(1e-3)
  })

  it('재질마다 나뉜 스킨 메시(물감 3 · 반창고 2)가 하나도 빠지지 않고 모두 두더지 뼈에 묶임 (PR #174 Codex P1)', () => {
    const mole = acc.scene.getObjectByName('bandage')!.clone(true) // 두더지 대신: 같은 뼈대
    for (const id of ['paint_smudge', 'bandage']) {
      const src = acc.scene.getObjectByName(id)!
      const srcMeshes: THREE.SkinnedMesh[] = []
      src.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) srcMeshes.push(o as THREE.SkinnedMesh) })
      expect(srcMeshes.length, id).toBe(id === 'paint_smudge' ? 3 : 2)
      const out = bindToMole(src, mole)!
      const outMeshes: THREE.SkinnedMesh[] = []
      out.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) outMeshes.push(o as THREE.SkinnedMesh) })
      expect(outMeshes.length, id).toBe(srcMeshes.length)
      const matName = (m: THREE.SkinnedMesh) => (m.material as THREE.Material).name
      expect(outMeshes.map(matName).sort(), id).toEqual(srcMeshes.map(matName).sort())
      for (const m of outMeshes) expect(m.skeleton.bones.every((b, k) => b.name === MOLE_BONES[k] && mole.getObjectById(b.id)), id).toBe(true)
    }
  })

  it('두더지에 뼈가 없으면 붙이지 않음 (엉뚱한 자리에 그리지 않음)', () => {
    expect(bindToMole(acc.scene.getObjectByName('paint_smudge')!, new THREE.Group())).toBeNull()
    expect(bindToMole(acc.scene.getObjectByName('prop_gift_box')!, acc.scene)).toBeNull() // 스킨 메시가 없는 아이템
  })

  it('선물 상자는 손 소켓에 붙는 보통 아이템', () => {
    const g = acc.scene.getObjectByName('prop_gift_box')!
    expect(g.userData.socket).toBe('socket_hand_R')
    expect(g.userData.skin).toBeUndefined()
  })
})
