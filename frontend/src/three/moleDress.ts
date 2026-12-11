import * as THREE from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import accUrl from '../assets/models/accessories.glb?url'
import { loadGlb } from './glb'
import { handVisible, itemOf } from '../data/moleItems'

/*
 * 두더지 액세서리 입히기 (accessories v1.4 54개 = 3D 핸드오프 v1.2 43개 + KAN-145 마이크 + KAN-148 10개, 규칙 docs/accessories_v1_2.md)
 * - 액세서리 노드는 원점이 소켓 위치에 맞춰져 있어서 소켓(socket_head·face·neck·hand_R)의 자식으로 그대로 붙임
 * - 등 리본은 뼈가 있어서 SkeletonUtils.clone + ribbon_back_sway 반복 (서 있을 때 약하게)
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

export interface MoleDress {
  setWorn(ids: string[]): void
  /** 손 소품을 통째로 숨김 (채팅방 4명 이상, handHiddenInChat). 동작에 따른 숨김과 따로 겹쳐 적용 */
  setHandsHidden(hidden: boolean): void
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
    const o = id === 'ribbon_back' ? cloneSkinned(src) : src.clone()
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
    dispose() { ribbonMixer?.stopAllAction(); for (const o of on.values()) o.removeFromParent(); on.clear() },
  }
}
