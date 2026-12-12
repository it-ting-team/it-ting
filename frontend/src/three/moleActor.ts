import * as THREE from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import { loadMoleGltf } from './moleModel'
import { createMoleDress, type MoleDress } from './moleDress'

/*
 * glb 두더지 (design/digul_3d_handoff_v1_1: v1 + 액세서리 소켓 5개 + mole_showcase). 동작 20개 중 방에서 쓰는 것:
 *   mole_room_drop, mole_idle, mole_walk, mole_turn, mole_drink(상체만),
 *   mole_sit_cushion / _beanbag / _chair, mole_sit_idle / _chair, mole_stand_up_cushion / _beanbag / _chair,
 *   리액션: mole_greet, mole_look_around, mole_ground_scratch
 * 지상 전용(mole_burrow_enter/exit, mole_butt_wiggle)은 굴 입구 기준 자세라 방에서는 안 씀.
 *
 * 모델 파일은 three/moleModel.ts (mole_v1_4_draco_webp.glb, 동작 26개). 채팅방도 같은 파일을 씀
 *
 * 좌표: 두더지 원점 = 두 발 사이 바닥, 정면 +Z. 핸드오프 수치(m)는 키 1m 기준이라 방에서는 scale 배.
 * 구조: actor(위치·회전·scale) > gltf.scene(애니메이션 루트)
 */

export type Reaction = 'greet' | 'look' | 'scratch' | 'drink'
export const REACTIONS: { kind: Reaction; label: string; emoji: string }[] = [
  { kind: 'greet', label: '인사', emoji: '👋' },
  { kind: 'look', label: '두리번', emoji: '👀' },
  { kind: 'scratch', label: '헛발질', emoji: '🐾' },
  { kind: 'drink', label: '커피', emoji: '☕' },
]

export interface Seat { kind: 'cushion' | 'beanbag' | 'chair'; h: number }
/** 가구 userData.furniture. sitAt = 앉는 위치 노드 (sit_point_*: 위치 = 엉덩이 자리, 회전 0 = 카메라 쪽을 봄) */
export interface FurnitureData {
  id: string; label: string; seat?: Seat; sitAt?: THREE.Object3D; act?: 'drink'; stand?: number
  /** 마우스를 올렸을 때 이름표 (관심사 가구) */
  hint?: string
  /** 눌러도 앞까지 걸어가지 않음 (벽걸이·선반 소품) */
  noWalk?: boolean
}

const SIT: Record<Seat['kind'], { sit: string; idle: string; up: string; upOff: number }> = {
  cushion: { sit: 'mole_sit_cushion', idle: 'mole_sit_idle', up: 'mole_stand_up_cushion', upOff: .35 },
  // 빈백 전용 v2 동작 (3D 핸드오프 v3.3, mole_v1_2). 높이 보정이 동작 안에 들어 있음
  beanbag: { sit: 'mole_sit_beanbag_v2', idle: 'mole_sit_idle_beanbag', up: 'mole_stand_up_beanbag_v2', upOff: .7 },
  chair: { sit: 'mole_sit_chair', idle: 'mole_sit_idle_chair', up: 'mole_stand_up_chair', upOff: .7 },
}
/** 모자 소켓에서 머리 꼭대기(모자 윗면)까지 (m, 크기 1). 베레모를 쓴 채 잰 값 (2026-12-09, 서기 0.08 · 앉기 0.08) */
export const CROWN_ABOVE_SOCKET = .08
const UPPER = /^(upper_body|arm_L|arm_R|coffee_cup|mole_eye_L|mole_eye_R)\./
const WALK_BASE = .32          // 재생 속도 1.0일 때 미끄러지지 않는 이동 속도 (m/s)
const WALK_RATE = 1.25         // 걷기 동작 재생 속도 (자연스러운 범위 0.8~1.25배 중 가장 빠르게)
/**
 * 보폭 배율 = 이동 속도 배율 (2026-11-11 1.5배, 2026-11-12 2.25배).
 * 2026-11-13: 동작까지 빨리 틀면 촐싹대 보여서(사용자 의견) 재생 속도는 그대로 두고,
 * mole_walk 의 발 앞뒤 이동(foot_* translation z)을 가운데 기준으로 이만큼 늘려 보폭으로 빨라지게 함. 발은 여전히 미끄러지지 않음
 */
const STRIDE = 2.25
const STRIDE_LIFT = 1.6        // 보폭이 커진 만큼 발을 조금 더 들어 올림 (발 높이 y 의 들림 폭 배율)
const ARRIVE = .7              // 앉는 자리 앞 도착 거리 (m)

export { loadMoleGltf }

/** mole_walk 복제본: 발의 앞뒤 이동(z)을 STRIDE 배, 들림(y)을 STRIDE_LIFT 배로 (각각 곡선의 가운데·바닥 기준). 이름은 그대로 */
const strideCache = new WeakMap<THREE.AnimationClip, THREE.AnimationClip>()
export function strideWalk(src: THREE.AnimationClip) {
  let c = strideCache.get(src)
  if (c) return c
  c = src.clone()
  for (const t of c.tracks) {
    if (!/^foot_[LR]\.position$/.test(t.name)) continue
    const v = t.values
    let zMin = Infinity, zMax = -Infinity, yMin = Infinity
    for (let i = 0; i < v.length; i += 3) { zMin = Math.min(zMin, v[i + 2]); zMax = Math.max(zMax, v[i + 2]); yMin = Math.min(yMin, v[i + 1]) }
    const zMid = (zMin + zMax) / 2
    for (let i = 0; i < v.length; i += 3) {
      v[i + 1] = yMin + (v[i + 1] - yMin) * STRIDE_LIFT
      v[i + 2] = zMid + (v[i + 2] - zMid) * STRIDE
    }
  }
  strideCache.set(src, c)
  return c
}

const smooth = (u: number) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u) }
const wrap = (a: number) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a }

/** 한 단계 동작. tick이 true를 돌려주면 끝. hold면 중간에 끊지 않음(앉기·일어나기·떨어지기) */
interface Step { begin(): void; tick(dt: number): boolean; cancel?(): void; hold?: boolean }

export interface MoleActor {
  object: THREE.Group
  update(dt: number): void
  /** 바닥 한 점으로 걸어감. scratch = 도착해서 땅 긁기 한 번 (지상에서 잔디를 눌렀을 때, animation_list) */
  walkTo(p: THREE.Vector3, o?: { scratch?: boolean }): void
  /** 방향키 입력 (월드 x, z) */
  drive(x: number, z: number): void
  /** 가구를 누름. 동작이 있는 가구면 true */
  interact(g: THREE.Object3D): boolean
  react(kind: Reaction): void
  /** 다른 두더지 앞(1.5m)까지 가서 마주 보고 먼저 인사, 상대는 0.25초 뒤 인사 (ground_move_spec 6번) */
  greetWith(other: MoleActor): void
  /** 그 점을 바라보게 돌기 */
  faceTowards(p: THREE.Vector3): void
  /** delay초 뒤 인사 */
  greet(delay: number): void
  /** 하는 일이 없는지 */
  /**
   * 탐색 들판 구멍 점프 (3D 핸드오프 v3.8 mole_hop_spec, mole_v1_3): down = 구멍으로 쏙 (끝 자세 유지, 숨기는 건 부르는 쪽),
   * up = 구멍에서 뿅 → mole_idle. 제자리·회전 없음·1배속. 돌려주는 값 = 클립 길이(초)
   */
  hop(phase: 'down' | 'up'): number
  /**
   * 기본 자리 (v3.8, 3단계): 땅굴 방에서 앉아 있는 방석(sit_point 가 있는 가구 노드).
   * 정하면 서 있는 채 가만히 있다가 잠시 뒤 스스로 돌아와 앉고, 동작 버튼(인사·두리번·헛발질)은 일어나 방석 앞에서 한 뒤 다시 앉음.
   * stay(내 두더지): 사용자가 걷게 하면 그 뒤로는 스스로 돌아오지 않고 멈춘 자리에 있음. 기본 자리를 다시 누르면 앉음 (KAN-155)
   */
  setHome(g: THREE.Object3D | null, o?: { stay?: boolean }): void
  /** 기본 자리로 걸어가 앉기 (이미 앉아 있으면 아무것도 안 함) */
  sitHome(): void
  /** 걷기·낙하 없이 바로 기본 자리에 앉은 자세로 (정지 그림 · 동작 줄이기) */
  sitHomeNow(): void
  /** 지금 앉아 있는지 */
  isSeated(): boolean
  isIdle(): boolean
  /** 조종·걷기·동작이 하나도 없음 (제자리 숨쉬기만). 저사양 모드에서 그리기를 멈춰도 되는지 */
  isResting(): boolean
  /** 지금 mole_greet 를 하는 중인지 (말풍선 타이밍용) */
  isGreeting(): boolean
  /** 말풍선 붙일 머리 위 월드 좌표 */
  headTop(out: THREE.Vector3): THREE.Vector3
  /**
   * 지금 자세의 머리 꼭대기 월드 좌표 (행동 휠 · 두더지 누름 판정용, KAN-118). 모자 소켓(socket_head)에서 모자 높이만큼 위.
   * headTop 은 발밑 + 1.2m 고정이라 앉거나 몸을 숙이면 실제 머리보다 0.1 ~ 0.3m 위가 됨
   */
  crown(out: THREE.Vector3): THREE.Vector3
  /** 액세서리 바꾸기 (acc 를 넘겨 만든 경우만) */
  setWorn(ids: string[]): void
  /**
   * 지상: 굴로 들어가기 (ground_move_spec 5·5-1). 굴 앞 도착점(굴 중심에서 카메라 쪽 1.75m)까지 걷고
   * 4·10·16·22프레임에 맞춰 멈춘 뒤 mole_turn 으로 굴을 보고, 굴 중심으로 옮겨 mole_burrow_enter. 끝나면 숨김
   */
  enterBurrow(center: THREE.Vector3, o?: BurrowOpts): void
  /** 지상: 굴에서 나오기. 굴 중심에 회전 0으로 두고 mole_burrow_exit → 착지점(굴 앞 1.75m)으로 옮기고 mole_idle */
  exitBurrow(center: THREE.Vector3, o?: BurrowOpts): void
  /** 굴에 들어가서 안 보이는지 */
  isHidden(): boolean
  dispose(): void
}

/** 굴 들어가기·나오기 옵션 */
export interface BurrowOpts {
  /** 다 끝나면 (들어가기: 쏙 사라진 뒤, 나오기: idle 로 이어진 뒤) */
  done?: () => void
  /** 걷기·돌기·굴 동작 없이 바로 (동작 줄이기) */
  instant?: boolean
  /** 걷기·돌기는 하되 굴 동작(enter/exit clip)만 건너뜀 (2D 두더지 E) */
  skipClip?: boolean
  /** 굴 → 카메라 수평 방향 (기본 +Z). 도착점 = 굴 중심 + 1.75m × 이 방향 */
  toward?: THREE.Vector3
}

export function createMoleActor(gltf: GLTF, opts: {
  scale: number
  start: THREE.Vector3
  clamp?: (p: THREE.Vector3) => THREE.Vector3
  /**
   * 길 찾기 (땅굴 방, three/roomPath.ts). 주면 걷기를 시작할 때 가구를 돌아가는 길(점 목록)을 정하고,
   * 걷는 동안 다음 점이 바로 보이면 앞당겨 넘어가 모서리를 살짝 둥글게 돎. 없으면 예전처럼 곧장 (clamp 로 밀어내기만)
   */
  nav?: {
    /** 지나갈 점들 (마지막 = 실제로 멈출 곳. 갈 수 없는 곳이면 가장 가까운 곳). [] = 움직이지 않음 */
    plan(from: { x: number; z: number }, to: { x: number; z: number }): { x: number; z: number }[]
    clear(a: { x: number; z: number }, b: { x: number; z: number }): boolean
    /** 장애물이 바뀔 때마다 커지는 수 (가구가 떨어지거나 치워지면 걷는 중에 길을 다시 정함) */
    version?(): number
  }
  /** 카메라 쪽을 바라보는 yaw (정면 +Z 기준) */
  faceCamera?: number
  /** 처음에 천장에서 떨어질지 (기본 true) */
  drop?: boolean
  /** 서서 가만히 있을 때 두리번까지 기다리는 시간 [최소, 최대] 초 */
  lookEvery?: [number, number]
  /** 처음 바라보는 방향 */
  yaw?: number
  /** 떨어지기 전에 숨어 있는 시간 (천장 구멍이 열리는 동안, 초) */
  dropDelay?: number
  /** 서 있을 때 발 높이 (러그 위 0.03) */
  floorY?: number
  /** 액세서리 glb + 처음 착용 */
  acc?: GLTF
  worn?: string[]
  /** 지상: 땅 높이 (x, z) → y. 주면 서 있는 동안 발을 땅에 붙임 (ground_move_spec 2번, 지면보다 1cm 아래) */
  groundAt?: (x: number, z: number) => number
  /** 지상: 가만히 있으면 center 근처(radius)를 혼자 돌아다님. rest = 쉬는 시간 [최소, 최대] 초. 직접 조종하면 6초 동안 쉼 */
  wander?: { center: THREE.Vector3; radius: number; rest: [number, number] }
  /**
   * F 단순한 두더지 (저사양 실험실, lib/lowLab.ts): 털 재질(sheen·specular·노멀맵의 Physical)을 Lambert 로 바꾸고 액세서리를 뺌.
   * CPU 렌더러에서 두더지 픽셀 비용을 줄임. 모양·동작은 그대로
   */
  simple?: boolean
}): MoleActor {
  const FY = opts.floorY ?? 0
  const S = opts.scale
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const object = new THREE.Group()
  object.name = 'mole-actor'
  // 같은 glb를 여러 마리에 씀. SkeletonUtils.clone 이 SkinnedMesh 뼈 연결까지 복제
  const model = cloneSkinned(gltf.scene)
  const simpleMats = new Map<THREE.Material, THREE.MeshLambertMaterial>()
  model.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false }
    if (m.isMesh && opts.simple) {
      const src = m.material as THREE.MeshStandardMaterial
      let lm = simpleMats.get(src)
      if (!lm) {
        lm = new THREE.MeshLambertMaterial({ color: src.color, map: src.map, side: src.side, transparent: src.transparent, opacity: src.opacity })
        lm.name = `${src.name}_simple`
        simpleMats.set(src, lm)
      }
      m.material = lm
    }
  })
  object.add(model)
  // 머리 꼭대기 (crown): 모자를 붙이는 소켓이 머리를 따라 움직임
  const headSocket = model.getObjectByName('socket_head') ?? null
  const dress: MoleDress | null = opts.acc && !opts.simple ? createMoleDress(model, opts.acc) : null
  dress?.setWorn(opts.worn ?? [])
  object.scale.setScalar(S)
  object.position.copy(opts.start)
  object.rotation.order = 'YXZ'
  object.rotation.y = opts.yaw ?? 0

  const mixer = new THREE.AnimationMixer(model)
  const clips = new Map(gltf.animations.map((c) => [c.name, c.name === 'mole_walk' ? strideWalk(c) : c]))
  const clip = (name: string) => {
    const c = clips.get(name)
    if (!c) throw new Error(`두더지 동작 없음: ${name}`)
    return c
  }
  // 상체를 뺀 하체 전용 클립 (커피를 마시는 동안 서 있기·앉아 있기 위에 겹치기)
  const lower = (name: string) => {
    const key = `${name}#lower`
    if (!clips.has(key)) {
      const c = clip(name).clone(); c.name = key
      c.tracks = c.tracks.filter((t) => !UPPER.test(t.name))
      clips.set(key, c)
    }
    return clips.get(key)!
  }
  const act = (name: string) => mixer.clipAction(name.endsWith('#lower') ? lower(name.slice(0, -6)) : clip(name))
  let current: THREE.AnimationAction | null = null

  /** 기본 재생. fade=0 이면 다른 동작을 모두 멈추고 바로 바꿈 (두더지 위치를 옮길 때) */
  function play(name: string, o: { fade?: number; once?: boolean; from?: number; rate?: number } = {}) {
    const a = act(name)
    // 이미 같은 반복 동작이 돌고 있으면 그대로 둠 (처음부터 다시 틀면 튐)
    if (a === current && !o.once && o.from === undefined && a.isRunning() && a.getEffectiveWeight() > .99) { a.timeScale = o.rate ?? 1; return a }
    const fade = reduce ? 0 : (o.fade ?? .15)
    if (fade === 0) mixer.stopAllAction()
    a.reset()
    a.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity)
    a.clampWhenFinished = !!o.once
    a.time = o.from ?? 0
    a.timeScale = o.rate ?? 1
    a.setEffectiveWeight(1)
    a.play()
    if (current && current !== a && fade > 0) a.crossFadeFrom(current, fade, false)
    current = a
    return a
  }

  /* ---------- 상태 ---------- */
  let pose: 'stand' | 'sit' = 'stand'
  let seatAt: { pos: THREE.Vector3; yaw: number; seat: Seat } | null = null
  let cur: Step | null = null
  let plan: Step[] = []
  const driveDir = new THREE.Vector2()
  let driving = false
  let idleFor = 0
  const yawOf = () => object.rotation.y

  function setPlan(steps: Step[]) {
    if (cur && !cur.hold) { cur.cancel?.(); cur = null }
    plan = steps
  }

  /* ---------- 단계들 ---------- */
  const speed = WALK_BASE * WALK_RATE * STRIDE * S

  /**
   * 길 중간 점에 이만큼 다 와야 (다음 점이 아직 안 보여도) 다음 점으로 (m, 방 단위).
   * 크게 잡으면 안 보이는 다음 점으로 일찍 꺾어 모서리를 파고들어 다시 미끄러짐 (2026-11-18 방문자 뷰에서 확인). 둥글게 도는 건 "다음 점이 보이면 넘어감"이 맡음
   */
  const WAY_NEXT = .05

  function walkStep(target: THREE.Vector3, o: { strict?: boolean; until?: number; keep?: boolean } = {}): Step {
    let goal = target.clone(); let stuck = 0; let last = Infinity
    /** 지나갈 점들 (마지막 = 멈출 곳). nav 가 없거나 strict 면 [goal] */
    let way: { x: number; z: number }[] = [goal]; let wi = 0
    /** 누른 곳 (clamp 된 값). 길을 다시 정할 때 씀 */
    let aim = goal
    /** 누른 곳에 갈 수 없어 가장 가까운 곳으로 가는 중 (도착해도 뒤 단계(앉기 등)는 하지 않음) */
    let partial = false
    /** 길을 정한 때의 장애물 판 · 막혀서 다시 정했는지 */
    let ver = 0, replanned = false
    /**
     * 지금 자리에서 aim 까지 길을 정함. 출발점은 clamp 한 자리 (첫 tick 에 어차피 clamp 가 거기로 밀어냄. 가구 안에서 출발해 가구를 가로지르는 길을 막음)
     * 갈 수 없는 곳이면 길 찾기가 준 가장 가까운 곳이 goal. 더 가까이 갈 데가 없으면 false
     */
    const route = (): boolean => {
      wi = 0; last = Infinity; stuck = 0
      if (o.strict || !opts.nav) { way = [goal]; return true }
      ver = opts.nav.version?.() ?? 0
      const from = opts.clamp ? opts.clamp(object.position.clone()) : object.position
      const p = opts.nav.plan(from, aim)
      if (!p.length) return false
      way = p
      const end = p[p.length - 1]
      goal = new THREE.Vector3(end.x, FY, end.z)
      way[way.length - 1] = goal
      partial = Math.hypot(end.x - aim.x, end.z - aim.z) > .01
      return true
    }
    let idle = false
    return {
      begin() {
        goal.y = FY
        if (!o.strict && opts.clamp) goal = opts.clamp(goal)
        aim = goal.clone(); replanned = false; partial = false
        idle = !route()
        if (idle) return   // 갈 데가 없음: 걷기 동작 없이 바로 끝 (제자리에서 떨지 않음)
        if (current !== act('mole_walk')) play('mole_walk', { from: .125, rate: WALK_RATE, fade: .12 })
      },
      tick(dt) {
        if (idle) { if (!o.keep) plan = []; return true }
        // 걷는 중에 가구가 바뀌면 지금 자리에서 길을 다시 정함
        if (!o.strict && opts.nav?.version && opts.nav.version() !== ver && !route()) { play('mole_idle', { fade: .12 }); if (!o.keep) plan = []; return true }
        // 길 중간: 다음 점이 바로 보이거나 지금 점에 거의 왔으면 넘어감 → 모서리를 살짝 둥글게
        while (wi < way.length - 1) {
          const w = way[wi], near = Math.hypot(w.x - object.position.x, w.z - object.position.z) < WAY_NEXT * S
          if (near || opts.nav?.clear(object.position, way[wi + 1])) { wi++; last = Infinity; stuck = 0 } else break
        }
        const tgt = way[wi], final = wi === way.length - 1, turning = wi > 0
        const dx = tgt.x - object.position.x, dz = tgt.z - object.position.z, d = Math.hypot(dx, dz)
        if (final) {
          if (o.until && d < o.until) return true   // 이어서 approachStep 이 걷기를 끊지 않고 이어 받음
          if (d < .03) {
            object.position.x = goal.x; object.position.z = goal.z; play('mole_idle', { fade: .12 })
            if (partial && !o.keep) plan = []
            return true
          }
        }
        // 몸을 진행 방향으로 (빠르게 따라 돌기. 길을 도는 중에는 조금 더 빨리)
        const want = Math.atan2(dx, dz), diff = wrap(want - yawOf()), ad = Math.abs(diff)
        object.rotation.y = yawOf() + diff * Math.min(1, dt * (turning ? 11 : 9))
        // 많이 틀어져 있으면 제자리에서 먼저 돌기. 길을 도는 중(모서리)에는 멈추지 않고 속도만 줄이며 돎
        const k = turning ? (ad > 1.9 ? 0 : Math.max(.35, Math.min(1, 1.4 - ad * .7))) : (ad > 1.2 ? 0 : 1)
        const go = Math.min(d, speed * dt * k)
        object.position.x += dx / d * go; object.position.z += dz / d * go
        if (!o.strict && opts.clamp) opts.clamp(object.position)
        // 가구에 막혀 더 못 가면 멈춤
        if (d > last - 1e-4 && go > 0) stuck += dt; else stuck = 0
        last = d
        if (stuck > .5) {
          // 막힘 (길을 정한 뒤 집주인이 움직였거나 clamp 와 길이 어긋남): 지금 자리에서 한 번만 다시 정하고, 또 막히면 멈춤
          if (!replanned && opts.nav && !o.strict) { replanned = true; if (route()) return false }
          play('mole_idle', { fade: .12 }); if (!o.keep) plan = []; return true
        }
        return false
      },
      cancel() { play('mole_idle', { fade: .12 }) },
    }
  }

  function turnStep(yaw: () => number): Step {
    let y0 = 0, delta = 0, dur = .5, t = 0
    return {
      begin() {
        y0 = yawOf(); delta = wrap(yaw() - y0); t = 0
        // 120°보다 크면 mole_turn 두 번 (각각 반씩)
        dur = Math.abs(delta) > Math.PI * 2 / 3 ? 1 : .5
        if (Math.abs(delta) > .15) play('mole_turn', { fade: .1 })
      },
      tick(dt) {
        if (Math.abs(delta) <= .15) { object.rotation.y = y0 + delta; return true }
        t += dt
        object.rotation.y = y0 + delta * (dur === 1 ? (t < .5 ? smooth(t / .5) / 2 : .5 + smooth((t - .5) / .5) / 2) : smooth(t / dur))
        if (t >= dur) { object.rotation.y = y0 + delta; play('mole_idle', { fade: .1 }); return true }
        return false
      },
      cancel() { object.rotation.y = y0 + delta; play('mole_idle', { fade: .1 }) },
    }
  }

  function clipStep(name: string, length?: number): Step {
    let t = 0, end = 0
    return {
      begin() { t = 0; end = length ?? clip(name).duration; play(name, { once: !length, fade: .15 }) },
      tick(dt) {
        t += dt
        if (t >= end) { play('mole_idle', { fade: .2 }); return true }
        return false
      },
      cancel() { play('mole_idle', { fade: .15 }) },
    }
  }

  function waitStep(sec: number): Step {
    let t = 0
    return { begin() { t = 0 }, tick(dt) { t += dt; return t >= sec } }
  }

  /** 앉기: 두더지를 앉는 자리로 옮기고 sit 동작 (시작 자세 = 도착점에서 가구를 보고 선 자세) */
  function sitStep(pos: THREE.Vector3, yaw: number, seat: Seat): Step {
    const k = SIT[seat.kind]; let t = 0, end = 0
    return {
      hold: true,
      begin() {
        object.position.set(pos.x, seat.h * S, pos.z); object.rotation.y = yaw
        t = 0; end = clip(k.sit).duration
        play(k.sit, { once: true, fade: 0 })
      },
      tick(dt) {
        t += dt
        if (t < end) return false
        play(k.idle, { fade: .15 })
        pose = 'sit'; seatAt = { pos: pos.clone(), yaw, seat }
        return true
      },
    }
  }

  /** 일어나기: 끝나면 두더지를 "일어난 뒤 서 있는 지점"으로 옮김 */
  function standStep(): Step {
    let t = 0, end = 0
    return {
      hold: true,
      begin() {
        if (pose !== 'sit' || !seatAt) { end = -1; return }
        t = 0; end = clip(SIT[seatAt.seat.kind].up).duration
        play(SIT[seatAt.seat.kind].up, { once: true, fade: .1 })
      },
      tick(dt) {
        if (end < 0) return true
        t += dt
        if (t < end || !seatAt) return false
        const off = SIT[seatAt.seat.kind].upOff * S, y = seatAt.yaw
        object.position.set(seatAt.pos.x + Math.sin(y) * off, FY, seatAt.pos.z + Math.cos(y) * off)
        play('mole_idle', { fade: 0 })
        pose = 'stand'; seatAt = null
        return true
      },
    }
  }

  /** 커피: 서 있기·앉아 있기는 하체만 남기고 그 위에 mole_drink(상체) */
  function drinkStep(): Step {
    let base = '', t = 0, end = 0, out = false
    let full: THREE.AnimationAction | null = null, low: THREE.AnimationAction | null = null, drink: THREE.AnimationAction | null = null
    const restore = (fade: number) => {
      if (!full || !low || !drink) return
      full.reset(); full.time = low.time; full.setEffectiveWeight(1); full.play()
      if (fade > 0) { full.fadeIn(fade); low.fadeOut(fade); drink.fadeOut(fade) } else { low.stop(); drink.stop() }
      current = full
    }
    return {
      begin() {
        base = pose === 'sit' && seatAt ? SIT[seatAt.seat.kind].idle : 'mole_idle'
        if (current !== act(base)) play(base, { fade: .15 })
        full = act(base); low = act(`${base}#lower`); drink = act('mole_drink')
        const f = reduce ? 0 : .2
        low.reset(); low.setLoop(THREE.LoopRepeat, Infinity); low.time = full.time; low.setEffectiveWeight(1); low.play()
        drink.reset(); drink.setLoop(THREE.LoopOnce, 1); drink.clampWhenFinished = true; drink.setEffectiveWeight(1); drink.play()
        if (f) { low.fadeIn(f); drink.fadeIn(f); full.fadeOut(f) } else full.stop()
        t = 0; end = clip('mole_drink').duration; out = false
      },
      tick(dt) {
        t += dt
        if (!out && t >= end - .25) { out = true; restore(reduce ? 0 : .25) }
        return t >= end
      },
      cancel() { if (!out) restore(.15) },
    }
  }

  /** 떨어지기: dropDelay 동안 숨어 있다가 (천장 구멍이 열리는 동안) mole_room_drop */
  function dropStep(): Step {
    const delay = opts.dropDelay ?? 0
    let t = 0, end = 0, started = false
    const start = () => { started = true; object.visible = true; play('mole_room_drop', { once: true, fade: 0 }) }
    return {
      hold: true,
      begin() { t = 0; end = clip('mole_room_drop').duration; if (delay > 0) { object.visible = false; play('mole_idle', { fade: 0 }) } else start() },
      tick(dt) {
        t += dt
        if (!started) { if (t >= delay) { const over = t - delay; start(); mixer.update(over) } return false }
        if (t - delay < end) return false
        play('mole_idle', { fade: .15 }); return true
      },
    }
  }

  const camYaw = () => opts.faceCamera ?? 0
  const standUp = (): Step[] => [standStep()]

  /* ---------- 처음: 천장에서 떨어지기 ---------- */
  if (reduce || opts.drop === false) play('mole_idle', { fade: 0, from: Math.random() * 2 }); else { cur = dropStep(); cur.begin() }
  const [lookMin, lookMax] = opts.lookEvery ?? [9, 9]
  let lookAfter = lookMin + Math.random() * (lookMax - lookMin)

  /* ---------- 지상: 혼자 돌아다니기 ---------- */
  const W = opts.wander
  let userFor = W ? 4 : 0   // 직접 조종한 뒤 지난 시간이 아니라 "쉬어야 할 남은 시간" (처음에도 잠깐 쉼)
  let wanderAfter = W ? W.rest[0] + Math.random() * (W.rest[1] - W.rest[0]) : Infinity
  const userAct = () => { userFor = 6; idleFor = 0; homeAfter = HOME_WAIT }

  /* ---------- 기본 자리 (v3.8 3단계) ---------- */
  let home: THREE.Object3D | null = null
  /** 내 두더지: 사용자가 옮기면(stay) 스스로 돌아오지 않음. moved = 옮긴 뒤 */
  let stay = false, moved = false
  const goesHome = () => !!home && !(stay && moved)
  /** 방석 같은 앉는 가구 → 엉덩이 자리 · 앉는 방향 · 도착점(앞 0.7m) */
  function seatPlace(g: THREE.Object3D) {
    const f = g.userData.furniture as FurnitureData | undefined
    if (!f?.seat) return null
    const gp = (f.sitAt ?? g).getWorldPosition(new THREE.Vector3())
    const yaw = f.sitAt ? new THREE.Euler().setFromQuaternion(f.sitAt.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y : g.rotation.y
    const arrive = new THREE.Vector3(gp.x + Math.sin(yaw) * ARRIVE * S, FY, gp.z + Math.cos(yaw) * ARRIVE * S)
    return { f, seat: f.seat, pos: new THREE.Vector3(gp.x, 0, gp.z), yaw, arrive }
  }
  /** 앞까지 걸어가 → 방석을 보고 → 앉기 */
  function seatSteps(g: THREE.Object3D): Step[] {
    const p = seatPlace(g)!
    return [walkStep(p.arrive), turnStep(() => p.yaw + Math.PI), sitStep(p.pos, p.yaw, p.seat)]
  }
  const atHome = () => {
    if (!home || pose !== 'sit' || !seatAt) return false
    const p = seatPlace(home)
    return !!p && seatAt.pos.distanceTo(new THREE.Vector3(p.pos.x, seatAt.pos.y, p.pos.z)) < .01
  }
  /** 서 있다가 이만큼 가만히 있으면 방석으로 돌아옴 (처음 들어왔을 때는 더 빨리) */
  let homeAfter = 1.4
  const HOME_WAIT = 5

  /* ---------- 밖에서 부르는 것 ---------- */
  function walkTo(p: THREE.Vector3, o: { scratch?: boolean } = {}) {
    userAct(); moved = true
    setPlan([...standUp(), walkStep(p), ...(o.scratch && !reduce ? [clipStep('mole_ground_scratch')] : [])])
  }

  function interact(g: THREE.Object3D): boolean {
    const f = g.userData.furniture as FurnitureData | undefined
    if (!f) return false
    if (!f.noWalk || f.seat) moved = g !== home   // 방석을 다시 누르면 기본 자리로 돌아온 것
    const gp = (f.sitAt ?? g).getWorldPosition(new THREE.Vector3())
    if (f.seat) {
      if (pose === 'sit' && seatAt && seatAt.pos.distanceTo(new THREE.Vector3(gp.x, seatAt.pos.y, gp.z)) < .01) return true
      setPlan([...standUp(), ...seatSteps(g)])
      return true
    }
    if (f.noWalk) return true
    // 가구 앞(방 가운데 쪽) 선 자리
    const to = new THREE.Vector3(-gp.x, 0, 1 - gp.z); to.normalize()
    const stand = new THREE.Vector3(gp.x, 0, gp.z).addScaledVector(to, f.stand ?? 1.4)
    if (f.act === 'drink') {
      setPlan([...standUp(), walkStep(stand), turnStep(() => Math.atan2(gp.x - object.position.x, gp.z - object.position.z)), waitStep(.35), turnStep(camYaw), drinkStep()])
      return true
    }
    setPlan([...standUp(), walkStep(stand)])
    return false
  }

  function react(kind: Reaction) {
    if (kind === 'drink') {
      // 앉아 있으면 앉은 채로 마심
      setPlan(pose === 'sit' ? [drinkStep()] : [turnStep(camYaw), drinkStep()])
      return
    }
    const name = kind === 'greet' ? 'mole_greet' : kind === 'look' ? 'mole_look_around' : 'mole_ground_scratch'
    // 기본 자리에 앉아 있었다면: 일어나 방석 앞으로 나와 카메라를 보고 동작 → 다시 앉기
    if (atHome()) {
      userAct()
      const p = seatPlace(home!)!
      setPlan([...standUp(), walkStep(p.arrive), turnStep(camYaw), clipStep(name), ...seatSteps(home!)])
      return
    }
    setPlan([...standUp(), turnStep(camYaw), clipStep(name)])
  }

  function callStep(fn: () => void): Step {
    return { begin: fn, tick: () => true }
  }
  function waitFor(cond: () => boolean, max: number): Step {
    let t = 0
    return { begin() { t = 0 }, tick(dt) { t += dt; return cond() || t >= max } }
  }
  const yawTo = (p: THREE.Vector3) => Math.atan2(p.x - object.position.x, p.z - object.position.z)

  /* ---------- 지상: 굴 들어가기·나오기 (ground_move_spec 3·4·5) ---------- */
  const BURROW_FRONT = 1.75            // 굴 중심 → 도착·착지점 (m)
  const BURROW_DROP = .01 + .033       // 굴 중심 높이 = 도착점 지면 높이 - 0.01 - 0.033
  const STEP_LEN = WALK_BASE * STRIDE * .25   // 한 걸음(6프레임 = 동작 0.25초)에 나아가는 거리 (m). 보폭 배율(STRIDE)을 반영 (merge 2026-11-13)
  let burrowing = false, hidden = false
  const groundY = (x: number, z: number) => (opts.groundAt ? opts.groundAt(x, z) : FY)
  const towardOf = (o?: BurrowOpts) => { const d = (o?.toward ?? new THREE.Vector3(0, 0, 1)).clone().setY(0); return d.lengthSq() > 1e-6 ? d.normalize() : d.set(0, 0, 1) }

  /**
   * 굴 앞 도착점까지 마지막 몇 걸음: 걸음 수(6프레임 단위)를 정하고 속도를 맞춰서 mole_walk 의 4·10·16·22프레임(발이 모이는 때)에 정확히 멈춤.
   * 이미 걷는 중이면 걷기를 끊지 않고 이어 받고, 서 있으면 4프레임(0.125초)부터 시작. 멈추면 0.1초 크로스페이드로 idle
   */
  function approachStep(target: THREE.Vector3): Step {
    const from = new THREE.Vector3(); let D = 0, E = 0, e = 0
    let walk: THREE.AnimationAction | null = null
    return {
      begin() {
        from.copy(object.position); D = Math.hypot(target.x - from.x, target.z - from.z); e = 0
        if (D < .01 * S) { E = 0; return }
        walk = act('mole_walk')
        if (current !== walk || !walk.isRunning()) play('mole_walk', { from: .125, rate: WALK_RATE, fade: .1 })
        else walk.timeScale = WALK_RATE
        const phase = ((walk.time % 1) + 1) % 1
        const r0 = (((.125 - phase) % .25) + .25) % .25                  // 다음 "발 모임" 프레임까지
        const m = Math.max(r0 < .02 ? 1 : 0, Math.round((D / (STEP_LEN * 4 * S) - r0) / .25))
        E = r0 + m * .25   // 걸을 동작 시간 (초). 이동은 e / E 비율로 해서 속도가 D / (E × 0.324m) 배로 맞춰짐 (보통 ±3% 안)
      },
      tick(dt) {
        if (E <= 0) { object.position.x = target.x; object.position.z = target.z; return true }
        e += dt * WALK_RATE
        const u = Math.min(1, e / E)
        object.position.x = from.x + (target.x - from.x) * u
        object.position.z = from.z + (target.z - from.z) * u
        const want = Math.atan2(target.x - from.x, target.z - from.z)
        object.rotation.y = yawOf() + wrap(want - yawOf()) * Math.min(1, dt * 12)
        if (u < 1) return false
        play('mole_idle', { fade: .1 })
        return true
      },
      cancel() { play('mole_idle', { fade: .1 }) },
    }
  }

  /** 굴 중심에 두고 mole_burrow_enter / exit (뼈대가 굴 기준으로 움직임). after = 끝났을 때 */
  function burrowClipStep(name: 'mole_burrow_enter' | 'mole_burrow_exit', center: THREE.Vector3, yaw: number, front: THREE.Vector3, after: () => void): Step {
    let t = 0, end = 0
    return {
      hold: true,
      begin() {
        burrowing = true; hidden = false; object.visible = true
        object.position.set(center.x, groundY(front.x, front.z) - BURROW_DROP * S, center.z)
        object.rotation.set(0, yaw, 0)
        t = 0; end = clip(name).duration
        play(name, { once: true, fade: 0 })
      },
      tick(dt) { t += dt; if (t < end) return false; after(); return true },
    }
  }

  function enterBurrow(center: THREE.Vector3, o: BurrowOpts = {}) {
    userAct()
    const dir = towardOf(o)
    const front = new THREE.Vector3(center.x + dir.x * BURROW_FRONT * S, FY, center.z + dir.z * BURROW_FRONT * S)
    const yawB = Math.atan2(dir.x, dir.z)   // 굴 기준 회전 (탐색 화면은 0)
    const hide = () => { hidden = true; burrowing = true; object.visible = false; play('mole_idle', { fade: 0 }) }
    if (o.instant || reduce) { setPlan([callStep(() => { pose = 'stand'; seatAt = null; hide(); o.done?.() })]); return }
    const steps: Step[] = [...standUp()]
    const d = Math.hypot(front.x - object.position.x, front.z - object.position.z)
    // 멀면 평소 걷기(장애물 피하기)로 가까이 간 뒤 마지막 걸음만 맞춰 멈춤. 가까우면 먼저 그쪽으로 돌고 걷기
    if (d > .6 * S) steps.push(walkStep(front, { until: .45 * S, keep: true }))
    else if (d > .05 * S) steps.push(turnStep(() => yawTo(front)))
    steps.push(approachStep(front))
    // 엉덩이가 카메라를 향하게: 굴을 바라보도록 돌기 (120° 넘으면 두 번에 나눠, turnStep)
    steps.push(turnStep(() => Math.atan2(center.x - front.x, center.z - front.z)))
    if (o.skipClip) steps.push(callStep(hide))
    else steps.push(burrowClipStep('mole_burrow_enter', center, yawB, front, hide))
    steps.push(callStep(() => o.done?.()))
    setPlan(steps)
  }

  function exitBurrow(center: THREE.Vector3, o: BurrowOpts = {}) {
    userAct()
    const dir = towardOf(o)
    const front = new THREE.Vector3(center.x + dir.x * BURROW_FRONT * S, FY, center.z + dir.z * BURROW_FRONT * S)
    const yawB = Math.atan2(dir.x, dir.z)
    // 착지: 굴 앞 1.75m, 카메라를 봄. 뼈대 위치가 같아서 idle 로 바로 (페이드 없이) 이어짐
    const land = () => {
      burrowing = false; hidden = false; object.visible = true; pose = 'stand'; seatAt = null
      object.position.set(front.x, groundY(front.x, front.z) - .01 * S, front.z)
      object.rotation.set(0, yawB, 0)
      play('mole_idle', { fade: 0 })
    }
    if (o.instant || o.skipClip || reduce) { if (cur?.hold) cur = null; setPlan([callStep(() => { land(); o.done?.() })]); return }
    if (cur?.hold) cur = null   // 굴 속에 숨어 있던 상태(이전 들어가기)에서 바로 이어서
    setPlan([burrowClipStep('mole_burrow_exit', center, yawB, front, land), callStep(() => o.done?.())])
  }

  function greetWith(other: MoleActor) {
    const op = other.object.position
    // 상대에서 나 쪽으로 1.5m (방 단위 ×scale), 카메라 쪽으로 조금 치우치게
    const dir = new THREE.Vector3(object.position.x - op.x, 0, object.position.z - op.z)
    if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1)
    dir.normalize().add(new THREE.Vector3(0, 0, .35)).normalize()
    const spot = new THREE.Vector3(op.x, 0, op.z).addScaledVector(dir, 1.5 * S)
    setPlan([
      ...standUp(),
      walkStep(spot),
      callStep(() => other.faceTowards(object.position)),
      turnStep(() => yawTo(op)),
      waitFor(() => other.isIdle(), 1.5),
      callStep(() => other.greet(.25)),
      clipStep('mole_greet'),
    ])
  }

  function drive(x: number, z: number) {
    driveDir.set(x, z)
    if (driveDir.lengthSq() > 0) { driveDir.normalize(); userAct(); moved = true }
  }

  /** 지상: 근처 아무 데나 (clamp 안쪽) */
  function wanderPoint() {
    const a = Math.random() * Math.PI * 2, r = W!.radius * (.35 + .65 * Math.random())
    const p = new THREE.Vector3(W!.center.x + Math.cos(a) * r, FY, W!.center.z + Math.sin(a) * r)
    return opts.clamp ? opts.clamp(p) : p
  }

  function update(dt: number) {
    dt = Math.min(dt, .05)
    // 방향키로 직접 조종
    if (driveDir.lengthSq() > 0) {
      if (cur?.hold) { /* 앉기·일어나기가 끝나길 기다림 */ }
      else if (pose === 'sit') { if (!cur) setPlan(standUp()) }
      else {
        if (cur) { cur.cancel?.(); cur = null }
        plan = []
        if (!driving) { driving = true; play('mole_walk', { from: .125, rate: WALK_RATE, fade: .12 }) }
        const want = Math.atan2(driveDir.x, driveDir.y), diff = wrap(want - yawOf())
        object.rotation.y = yawOf() + diff * Math.min(1, dt * 9)
        const go = Math.abs(diff) > 1.2 ? 0 : speed * dt
        object.position.x += driveDir.x * go; object.position.z += driveDir.y * go
        opts.clamp?.(object.position)
      }
    } else if (driving) { driving = false; play('mole_idle', { fade: .12 }) }

    if (!driving) {
      if (!cur && plan.length) { cur = plan.shift()!; cur.begin() }
      if (cur && cur.tick(dt)) cur = null
      // 서서 한참 가만히 있으면 두리번 (지상은 돌아다니기와 번갈아)
      if (!cur && !plan.length && pose === 'stand' && !hidden) {
        idleFor += dt
        userFor = Math.max(0, userFor - dt)
        if (goesHome() && idleFor > homeAfter) { idleFor = 0; homeAfter = HOME_WAIT; plan = seatSteps(home!) }
        else if (W && userFor <= 0 && idleFor > wanderAfter) {
          idleFor = 0; wanderAfter = W.rest[0] + Math.random() * (W.rest[1] - W.rest[0])
          if (Math.random() < .3 && !reduce) { cur = clipStep('mole_look_around'); cur.begin() }
          else { plan = [walkStep(wanderPoint())] }
        } else if (!W && idleFor > lookAfter && !reduce) { idleFor = 0; lookAfter = lookMin + Math.random() * (lookMax - lookMin); cur = clipStep('mole_look_around'); cur.begin() }
      } else idleFor = 0
    }
    // 지상: 발을 땅에 붙임 (ground_move_spec 2번. 탐색 화면 가까운 땅은 평평해서 몸 기울기는 생략)
    if (opts.groundAt && pose === 'stand' && !burrowing) object.position.y = opts.groundAt(object.position.x, object.position.z) - .01 * S
    mixer.update(dt)
    dress?.update(dt, activeClip(), driving || (current === act('mole_walk')))
  }

  /** 손 소품 숨김 규칙에 쓰는 지금 동작 이름 (커피는 상체만 겹쳐 재생하므로 따로 봄) */
  const HIDE = ['mole_drink', 'mole_greet', 'mole_butt_wiggle', 'mole_burrow_enter']
  function activeClip() {
    for (const n of HIDE) {
      if (!clips.has(n)) continue
      const a = mixer.existingAction(clips.get(n)!)
      if (a && a.isRunning() && a.getEffectiveWeight() > .01) return n
    }
    return current?.getClip().name.replace('#lower', '') ?? 'mole_idle'
  }

  return {
    object, update, walkTo, drive, interact, react, greetWith, enterBurrow, exitBurrow,
    isHidden: () => hidden,
    faceTowards(p) { const q = p.clone(); setPlan([...standUp(), turnStep(() => yawTo(q))]) },
    greet(delay) { setPlan([...standUp(), waitStep(delay), clipStep('mole_greet')]) },
    hop(phase) {
      const name = phase === 'down' ? 'mole_hop_down' : 'mole_hop_up'
      const dur = clip(name).duration
      let t = 0
      idleFor = 0
      setPlan([{
        hold: true,
        begin() { t = 0; play(name, { once: true, fade: 0 }) },
        tick(dt) {
          t += dt
          if (t < dur) return false
          if (phase === 'up') play('mole_idle', { fade: 0 })
          return true
        },
      }])
      if (cur?.hold) { cur = null } // 앞 점프가 끝나기 전에 불려도 바로 바꿈
      return dur
    },
    setHome(g, o) { home = g; stay = !!o?.stay; moved = false },
    sitHome() { if (home && !atHome()) { userAct(); moved = false; homeAfter = HOME_WAIT; setPlan([...standUp(), ...seatSteps(home)]) } },
    sitHomeNow() {
      if (!home) return
      const p = seatPlace(home)
      if (!p) return
      cur = null; plan = []
      object.position.set(p.pos.x, p.seat.h * S, p.pos.z); object.rotation.y = p.yaw
      play(SIT[p.seat.kind].idle, { fade: 0 })
      pose = 'sit'; seatAt = { pos: p.pos.clone(), yaw: p.yaw, seat: p.seat }
    },
    isSeated: () => pose === 'sit',
    isIdle: () => !cur && !plan.length,
    // 서서 방석으로 돌아올 차례를 기다리는 중에는 쉬는 게 아님 (저사양에서 그리기를 멈추면 돌아오지 못함)
    isResting: () => !cur && !plan.length && !driving && driveDir.lengthSq() === 0 && !(goesHome() && pose === 'stand'),
    isGreeting: () => current === act('mole_greet') && current.isRunning(),
    headTop(out) { return out.set(object.position.x, object.position.y + 1.2 * S, object.position.z) },
    crown(out) {
      if (!headSocket) return out.set(object.position.x, object.position.y + 1.06 * object.scale.y, object.position.z)
      headSocket.getWorldPosition(out)
      out.y += CROWN_ABOVE_SOCKET * object.scale.y
      return out
    },
    setWorn(ids) { dress?.setWorn(ids) },
    dispose() { dress?.dispose(); mixer.stopAllAction(); mixer.uncacheRoot(model); simpleMats.forEach((m) => m.dispose()) },
  }
}
