import * as THREE from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import accUrl from '../assets/models/accessories.glb?url'
import { loadGlb } from './glb'
import { handVisible, itemOf } from '../data/moleItems'

/*
 * 두더지 액세서리 입히기 (accessories v1.5 55개 = 3D 핸드오프 v1.2 43개 + KAN-145 마이크 + KAN-148 10개 + KAN-149 선물 상자, 규칙 docs/accessories_v1_2.md)
 * - 액세서리 노드는 원점이 소켓 위치에 맞춰져 있어서 소켓(socket_head·face·neck·hand_R)의 자식으로 그대로 붙임
 * - 등 리본은 뼈가 있어서 SkeletonUtils.clone + ribbon_back_sway 반복 (서 있을 때 약하게)
 * - 물감 자국 · 볼 반창고(KAN-149, v1.5)는 두더지 몸 뼈 가중치로 붙음 (userData.skin === 'mole'): 아래 bindToMole
 * - 풍선 3종은 매 프레임 위로 세움 (5번)
 * - 손 소품은 동작에 따라 숨김 (2-2번, data/moleItems handVisible)
 * - 채팅방 4명 이상이면 손 소품을 숨김 (v1.2 새 규칙, 아래 handHiddenInChat). 채팅방 3D 연결은 채팅방 3D 적용 때
 */
export const loadAccessories = () => loadGlb(accUrl)

/** 채팅방에서 손 소품을 숨기기 시작하는 인원 (옆 두더지 몸에 박혀서: 4명에서 최대 8.4cm, 2·3명은 겹침 0) */
export const HAND_HIDE_FROM_SEATED = 4
/** 채팅방에 앉은 두더지가 이 수 이상이면 모든 손 소품(hand)을 숨겨야 하는지 */
export const handHiddenInChat = (seated: number) => seated >= HAND_HIDE_FROM_SEATED

const BALLOONS = new Set(['prop_balloon', 'prop_balloon_star', 'prop_balloon_heart'])
const SOCKET: Record<string, string> = { 머리: 'socket_head', 얼굴: 'socket_face', 목: 'socket_neck', 손: 'socket_hand_R' }

/**
 * glb 안 같은 이름 노드에 GLTFLoader 가 붙이는 꼬리(_1, _2 …)를 뗀 뼈 이름.
 * 물감 · 반창고가 두더지 뼈대를 한 벌씩 들고 있어서 두 번째 것의 뼈는 root_1 · upper_body_1 처럼 읽힘
 */
export const moleBoneName = (n: string) => n.replace(/_\d+$/, '')

/**
 * 몸 뼈 가중치로 붙는 아이템(KAN-149 물감 자국 · 볼 반창고)을 착용한 두더지 뼈에 다시 묶음.
 * - glb 의 스킨 메시는 두더지와 같은 뼈대(이름 · 기본 자세 같음)에 묶여 있음 → 같은 이름의 두더지 뼈로 바꿔 끼우고 역행렬은 glb 것을 그대로 씀
 * - 스킨 메시는 붙인 곳의 위치와 상관없이 뼈를 따라 그려짐(attached). 떼기 쉽게 소켓 아래에 둠
 * - glb 메시는 재질마다 primitive 가 하나라 GLTFLoader 가 재질별 SkinnedMesh 여럿으로 읽음(물감 3 · 반창고 2) → 모두 묶어 그룹 하나로 돌려줌
 * - 뼈를 하나라도 못 찾으면 null (엉뚱한 자리에 그리지 않음)
 */
export function bindToMole(src: THREE.Object3D, model: THREE.Object3D): THREE.Object3D | null {
  const froms: THREE.SkinnedMesh[] = []
  src.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) froms.push(o as THREE.SkinnedMesh) })
  if (!froms.length) return null
  const out = new THREE.Group()
  for (const from of froms) {
    const bones = from.skeleton.bones.map((b) => model.getObjectByName(moleBoneName(b.name)) as THREE.Bone | undefined)
    if (bones.some((b) => !b?.isBone)) return null
    const m = from.clone() as THREE.SkinnedMesh
    m.bind(new THREE.Skeleton(bones as THREE.Bone[], from.skeleton.boneInverses), from.bindMatrix)
    out.add(m)
  }
  out.name = src.name
  out.userData = { ...src.userData }
  return out
}

export interface MoleDress {
  setWorn(ids: string[]): void
  /** 손 소품을 통째로 숨김 (채팅방 4명 이상, handHiddenInChat). 동작에 따른 숨김과 따로 겹쳐 적용 */
  setHandsHidden(hidden: boolean): void
  /** 쓴 모자의 맨 위 월드 y (지금 자세). 머리 아이템이 없으면 null. 채팅방 이름표 높이용 (KAN-156) */
  hatTopY(): number | null
  /** mixer.update 다음에 부름. clip = 지금 두더지가 하는 동작 이름 (손 소품 숨김용), moving = 걷는 중 (리본 흔들림 세기) */
  update(dt: number, clip: string, moving?: boolean): void
  dispose(): void
}

export function createMoleDress(model: THREE.Object3D, acc: GLTF): MoleDress {
  let worn: string[] = []
  let handsHidden = false
  const on = new Map<string, THREE.Object3D>()
  let ribbonMixer: THREE.AnimationMixer | null = null
  let ribbonAction: THREE.AnimationAction | null = null
  const root = model.getObjectByName('root') ?? model
  const qRoot = new THREE.Quaternion(), qSock = new THREE.Quaternion()

  function take(id: string) {
    const src = acc.scene.getObjectByName(id)
    if (!src) return null
    const o = src.userData.skin === 'mole' ? bindToMole(src, model) : id === 'ribbon_back' ? cloneSkinned(src) : src.clone()
    if (!o) return null
    o.traverse((m) => {
      const mesh = m as THREE.Mesh
      if (mesh.isMesh) { mesh.castShadow = true; mesh.frustumCulled = false }
    })
    return o
  }

  function setWorn(ids: string[]) {
    worn = ids.filter((id) => itemOf(id))
    for (const [id, o] of on) if (!worn.includes(id)) {
      o.removeFromParent(); on.delete(id)
      if (id === 'ribbon_back') { ribbonMixer?.stopAllAction(); ribbonMixer = null; ribbonAction = null }
    }
    for (const id of worn) {
      if (on.has(id)) continue
      const item = itemOf(id)!
      const sock = model.getObjectByName(SOCKET[item.part])
      const o = take(id)
      if (!sock || !o) continue
      sock.add(o); on.set(id, o)
      if (id === 'ribbon_back') {
        const clip = THREE.AnimationClip.findByName(acc.animations, 'ribbon_back_sway')
        if (clip) { ribbonMixer = new THREE.AnimationMixer(o); ribbonAction = ribbonMixer.clipAction(clip); ribbonAction.play() }
      }
    }
  }

  function update(dt: number, clip: string, moving = false) {
    if (ribbonMixer && ribbonAction) {
      ribbonAction.timeScale = moving ? 1.2 : .6
      ribbonAction.setEffectiveWeight(moving ? 1 : .5)
      ribbonMixer.update(dt)
    }
    for (const [id, o] of on) {
      const item = itemOf(id)
      if (item?.part === '손') o.visible = !handsHidden && handVisible(clip, worn)
      if (BALLOONS.has(id) && o.parent) {
        model.updateWorldMatrix(true, true)
        root.getWorldQuaternion(qRoot)
        o.parent.getWorldQuaternion(qSock)
        o.quaternion.copy(qSock.invert().multiply(qRoot))
      }
    }
  }

  return {
    setWorn, update,
    setHandsHidden(h) { handsHidden = h },
    hatTopY() {
      const id = worn.find((w) => itemOf(w)?.part === '머리')
      const o = id ? on.get(id) : undefined
      if (!o) return null
      const b = new THREE.Box3().setFromObject(o, true)
      return b.isEmpty() ? null : b.max.y
    },
    dispose() { ribbonMixer?.stopAllAction(); for (const o of on.values()) o.removeFromParent(); on.clear() },
  }
}
