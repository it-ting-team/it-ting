/**
 * 두더지 glb 하나로 통일 (3D 핸드오프 mole_v1_4, 2026-11-22)
 * - 앱 · 채팅방이 같은 파일을 씀 (옛 mole.glb · mole_chat.glb 는 없음)
 * - 동작 26개 = v1_3 의 25개 + mole_sit_talk (채팅). 눈(mole_eye_L/R)은 크기(깜빡임) 트랙만 — 위치·회전 트랙이 있으면 눈이 머리 속으로 들어감
 * - `mole` 노드 y = +0.03 → 채팅방은 그룹 높이에서 그만큼 뺌 (MOLE_NODE_Y)
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { LOOP_CLIPS, MOLE_NODE_Y, restoreCoffeeCup, smoothIdleSway, trimLoopSeams } from '../three/moleModel'
import { SIT_Y } from '../three/chatRoomLayout'

const FS = 'node:fs' // @types/node 가 없어서 문자열로 불러 타입 검사를 피함 (vitest 는 app/ 에서 실행)
const fs = (await import(/* @vite-ignore */ FS)) as { readFileSync(p: string): Uint8Array; existsSync(p: string): boolean }
const FILE = 'src/assets/models/mole_v1_4_draco_webp.glb'
function parse(path: string) {
  const buf = fs.readFileSync(path)
  const len = new DataView(buf.buffer, buf.byteOffset, buf.byteLength).getUint32(12, true)
  return JSON.parse(new TextDecoder().decode(buf.subarray(20, 20 + len))) as {
    nodes: { name?: string; translation?: number[]; scale?: number[] }[]
    animations: { name: string; channels: { target: { node: number; path: string } }[] }[]
  }
}
const j = parse(FILE)

describe('mole_v1_4 glb', () => {
  it('옛 두더지 파일이 없고 새 파일 하나만 있음', () => {
    expect(fs.existsSync('src/assets/models/mole.glb')).toBe(false)
    expect(fs.existsSync('src/assets/models/mole_chat.glb')).toBe(false)
  })
  it('동작 26개, 채팅 동작(sit_talk · drink · sit_idle)과 v1_3 의 hop 동작이 있음', () => {
    const names = j.animations.map((a) => a.name)
    expect(names).toHaveLength(26)
    for (const n of ['mole_sit_talk', 'mole_drink', 'mole_sit_idle', 'mole_hop_down', 'mole_hop_up', 'mole_sit_beanbag_v2', 'mole_showcase']) expect(names).toContain(n)
  })
  it('눈 노드는 크기 트랙만 있음 (위치 · 회전 트랙 없음 → 눈이 보임)', () => {
    const idx = new Set(j.nodes.map((n, i) => (/^mole_eye_[LR]$/.test(n.name ?? '') ? i : -1)).filter((i) => i >= 0))
    expect(idx.size).toBe(2)
    for (const a of j.animations) for (const c of a.channels) if (idx.has(c.target.node)) expect(c.target.path, a.name).toBe('scale')
  })
  it('drink · sit_talk 는 상체 트랙만 (하체 트랙이 있으면 앉은 하체가 끌려감)', () => {
    const lower = new Set(j.nodes.map((n, i) => (/^(root|lower_body|foot_L|foot_R)$/.test(n.name ?? '') ? i : -1)).filter((i) => i >= 0))
    for (const name of ['mole_drink', 'mole_sit_talk']) {
      const a = j.animations.find((x) => x.name === name)!
      for (const c of a.channels) expect(lower.has(c.target.node), `${name}: ${j.nodes[c.target.node].name}`).toBe(false)
    }
  })
})

describe('높이: mole 노드 +0.03', () => {
  it('glb 의 mole 노드 y 가 MOLE_NODE_Y 와 같음', () => {
    const mole = j.nodes.find((n) => n.name === 'mole')!
    expect(mole.translation?.[1]).toBeCloseTo(MOLE_NODE_Y, 6)
  })
  it('채팅방 그룹 높이 = sit point − 노드 높이 (더하면 3cm 뜸)', () => {
    expect(SIT_Y - MOLE_NODE_Y).toBeCloseTo(0.10, 6)
  })
})

describe('반복 동작 이음매 (시작 시간 0.0417초)', () => {
  const mk = (name: string, t0: number, len: number) => {
    // 첫 자세 = 마지막 자세인 한 바퀴: P → Q → P
    const times = [t0, t0 + len / 2, t0 + len]
    const tr = new THREE.NumberKeyframeTrack('a.position[y]', times, [0, 1, 0])
    return new THREE.AnimationClip(name, -1, [tr])
  }
  /** 24fps 로 두 바퀴 재생하며 같은 값이 연달아 나오는 횟수 (이음매 멈칫) */
  const stalls = (clip: THREE.AnimationClip, loops = 2) => {
    const o = new THREE.Object3D(); o.name = 'a'
    const m = new THREE.AnimationMixer(o)
    m.clipAction(clip).play()
    let prev = NaN, same = 0
    const frames = Math.round(clip.duration * 24 * loops)
    for (let i = 0; i < frames; i++) {
      m.setTime(i / 24)
      const y = o.position.y
      if (Math.abs(y - prev) < 1e-9) same++
      prev = y
    }
    return same
  }
  const T0 = 1 / 24
  it('당기기 전: 한 바퀴마다 같은 자세가 한 프레임 더 머묾 → 당긴 뒤: 없음', () => {
    const before = mk('mole_sit_idle', T0, 2.5)
    expect(before.duration).toBeCloseTo(2.5 + T0, 6)
    expect(stalls(before)).toBeGreaterThan(0)
    const clips = [mk('mole_sit_idle', T0, 2.5)]
    expect(trimLoopSeams(clips)).toBe(1)
    expect(clips[0].duration).toBeCloseTo(2.5, 6)
    expect(clips[0].tracks[0].times[0]).toBeCloseTo(0, 9)
    expect(stalls(clips[0])).toBe(0)
  })
  it('한 번만 하는 동작은 그대로, 두 번 불러도 같은 결과', () => {
    const once = mk('mole_sit_cushion', T0, 1.125)
    const loop = mk('mole_walk', T0, 1)
    expect(trimLoopSeams([once, loop])).toBe(1)
    expect(once.tracks[0].times[0]).toBeCloseTo(T0, 6)
    expect(trimLoopSeams([once, loop])).toBe(0)
    expect(loop.duration).toBeCloseTo(1, 6)
  })
  it('트랙끼리 같이 쓰는 시간 배열도 한 번만 당김 (glb 로더가 accessor 를 같이 씀, hotfix-v1 33)', () => {
    const shared = new Float32Array([T0, 1 + T0, 2.5 + T0])
    const track = (name: string) => new THREE.VectorKeyframeTrack(name, [0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0])
    const a = track('a.position'), b = track('b.position'), c = track('c.position')
    for (const t of [a, b, c]) t.times = shared
    const loop = new THREE.AnimationClip('mole_sit_idle', -1, [a, b, c])
    const once = new THREE.AnimationClip('mole_sit_cushion', -1, [track('d.position')])
    once.tracks[0].times = shared
    trimLoopSeams([loop, once])
    for (const t of loop.tracks) { expect(t.times[0]).toBeCloseTo(0, 6); expect(t.times[2]).toBeCloseTo(2.5, 6) }
    expect(loop.duration).toBeCloseTo(2.5, 6)
    expect(once.tracks[0].times[0]).toBeCloseTo(T0, 6) // 한 번만 하는 동작이 같이 쓰던 배열은 그대로
  })
  it('반복 동작 목록은 핸드오프 표의 "반복 O" 8개', () => {
    expect([...LOOP_CLIPS].sort()).toEqual(['mole_butt_wiggle', 'mole_idle', 'mole_look_around', 'mole_showcase', 'mole_sit_idle', 'mole_sit_idle_beanbag', 'mole_sit_idle_chair', 'mole_walk'])
  })
})

describe('서 있는 숨쉬기 상체 흔들림 (hotfix-v1 33)', () => {
  const deg = (a: THREE.Quaternion, b: THREE.Quaternion) => THREE.MathUtils.radToDeg(a.angleTo(b))
  const sway = () => {
    // 앞쪽 절반: 작은 원(2°)의 반, 뒤쪽 절반: glb 처럼 8° 로 홱 트는 값
    const n = 49, times: number[] = [], values: number[] = []
    for (let k = 0; k < n; k++) {
      times.push(k / 24)
      const u = k / (n - 1)
      const q = k <= 24
        ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(-Math.cos(Math.PI * u), 0, Math.sin(Math.PI * u)).normalize(), THREE.MathUtils.degToRad(2 * Math.sin(Math.PI * u)))
        : new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0.18, 0, -0.98).normalize(), THREE.MathUtils.degToRad(k > 26 && k < 40 ? 8 : 1))
      values.push(q.x, q.y, q.z, q.w)
    }
    return new THREE.AnimationClip('mole_idle', -1, [new THREE.QuaternionKeyframeTrack('upper_body.quaternion', times, values)])
  }
  const quats = (c: THREE.AnimationClip) => { const v = c.tracks[0].values; return Array.from({ length: v.length / 4 }, (_, k) => new THREE.Quaternion(v[k * 4], v[k * 4 + 1], v[k * 4 + 2], v[k * 4 + 3])) }
  it('뒤쪽 절반을 앞쪽의 거울로: 키 사이가 크게 튀지 않고, 2° 를 넘지 않고, 끝 = 처음', () => {
    const c = sway()
    expect(smoothIdleSway([c])).toBe(true)
    const q = quats(c)
    for (let k = 1; k < q.length; k++) expect(deg(q[k - 1], q[k])).toBeLessThan(0.6)
    for (const x of q) expect(deg(q[0], x)).toBeLessThanOrEqual(2.001)
    expect(deg(q[0], q[q.length - 1])).toBeLessThan(1e-3)
  })
  it('두 번 불러도 같음, mole_idle 이 없으면 안 건드림', () => {
    const c = sway(); smoothIdleSway([c]); const once = Array.from(c.tracks[0].values)
    smoothIdleSway([c]); expect(Array.from(c.tracks[0].values)).toEqual(once)
    expect(smoothIdleSway([new THREE.AnimationClip('mole_walk', 1, [])])).toBe(false)
  })
})

describe('커피 컵 부품 (v1_3 부터 glb 에 크기 0 으로 저장됨)', () => {
  const PARTS = ['coffee_cup_band', 'coffee_cup_body', 'coffee_cup_coffee', 'coffee_cup_handle']
  /** glb 노드 값 그대로 컵(부모) 아래에 부품 4개를 만든 장면 */
  const sceneFromGlb = () => {
    const root = new THREE.Group()
    const cup = new THREE.Group()
    cup.name = 'coffee_cup'
    root.add(cup)
    for (const name of PARTS) {
      const n = j.nodes.find((x) => x.name === name)!
      const o = new THREE.Object3D()
      o.name = name
      if (n.translation) o.position.fromArray(n.translation)
      if (n.scale) o.scale.fromArray(n.scale)
      cup.add(o)
    }
    return root
  }
  // 3D 쪽에서 coffee_cup 기본 크기를 0.0001 로 바꿔 다시 내보내면 이 시험이 실패함 → 이 시험과 restoreCoffeeCup 을 지우면 됨
  it('glb 그대로면 부품 4개가 모두 크기 0 (mole_drink 가 부모 coffee_cup 만 키워서 컵이 안 보였음)', () => {
    const scene = sceneFromGlb()
    for (const name of PARTS) expect(scene.getObjectByName(name)!.scale.x, name).toBe(0)
  })
  it('restoreCoffeeCup: 크기 1 · v1_2 자리로 되돌림 (손잡이는 컵 옆 0.107m)', () => {
    const scene = sceneFromGlb()
    expect(restoreCoffeeCup(scene)).toBe(4)
    for (const name of PARTS) expect(scene.getObjectByName(name)!.scale.toArray(), name).toEqual([1, 1, 1])
    expect(scene.getObjectByName('coffee_cup_handle')!.position.toArray()).toEqual([0.107, 0.088, 0.001])
    expect(scene.getObjectByName('coffee_cup_body')!.position.toArray()).toEqual([0, 0, 0.001])
  })
  it('여러 번 불러도 같은 결과, 크기가 있는 부품(다시 내보낸 glb)은 그대로 둠', () => {
    const scene = sceneFromGlb()
    restoreCoffeeCup(scene)
    expect(restoreCoffeeCup(scene)).toBe(0)
    const handle = scene.getObjectByName('coffee_cup_handle')!
    handle.position.set(0.2, 0.1, 0); handle.scale.setScalar(0.9)
    expect(restoreCoffeeCup(scene)).toBe(0)
    expect(handle.position.toArray()).toEqual([0.2, 0.1, 0])
  })
})
