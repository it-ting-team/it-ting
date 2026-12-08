/**
 * 방 배치 규칙 v3.8 + v3.9 (data/roomPlanV38.ts, 3D 핸드오프 v3.8 PLACEMENT_v3_8.md 2 · 3 · 4 · 5번, v3.9 HANDOFF_v3_9.md 3번, KAN-77)
 * 소분류 10 · 15개 무작위 조합(시드 고정): 놓지 못한 경우 0 · 같은 칸 중복 없음 · max_m 준수 · 동물 짝 함께
 * v3.9: 큰 것 먼저 · 대체 소품 · 원탁 가운데 음식 칸 · 동물 8쌍. 3D 최악 조합(docs/v3_9/worst_case_v3_9.json)과 같은 자리
 */
import { describe, expect, it } from 'vitest'
import { SUB_WORDS, wordsOfSub } from '../data/interestWords'
import { BIG_SIZES, SLOTS_V38, TABLE_CENTER_SLOT, dropByHeight, fits, isHeavySub, placeWords, scaleOfSlot, wordOrder, type Placed } from '../data/roomPlanV38'

function rng(seed: number) {
  let a = seed || 1
  return () => { a ^= a << 13; a >>>= 0; a ^= a >> 17; a ^= a << 5; a >>>= 0; return a / 4294967296 }
}
const ALL = SUB_WORDS.map((s) => s.subId)
const pickN = (r: () => number, from: readonly string[], n: number) => {
  const pool = [...from]; const out: string[] = []
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0])
  return out
}
const sid = (tag: string) => SUB_WORDS.find((s) => s.tag === tag)!.subId
const slot = (n: string) => SLOTS_V38.find((s) => s.name === n)!
/** 음식이 아닌 작은 소품 소분류 (음식은 원탁 가운데 → 바닥 → 선반 순서라 따로) */
const SMALLS = SUB_WORDS.filter((x) => x.words[0].size === '작은' && !x.words[0].pet && x.jsonCategoryId !== 'food').map((x) => x.subId)
const FOODS = SUB_WORDS.filter((x) => x.jsonCategoryId === 'food' && x.words[0].size === '작은' && x.words[0].node !== 'bathroom_scale').map((x) => x.subId)
/** 모델 노드 → 칸 (동물은 동물 노드 → 동물 칸도) */
const where = (placed: Placed[]) => Object.fromEntries(placed.flatMap((p) => [[p.word.node, p.slot.name], ...(p.petSlot && p.word.pet ? [[p.word.pet, p.petSlot.name]] : [])]))

describe('배치 규칙 v3.8', () => {
  it('큰 · 벽 모델 크기표 29개는 단어 node 와 같고, 동물 용품 8개는 표에 없음', () => {
    const big = SUB_WORDS.flatMap((s) => s.words).filter((w) => w.size !== '작은')
    expect(big).toHaveLength(37)
    const pets = big.filter((w) => w.pet)
    expect(pets).toHaveLength(8)
    for (const w of big.filter((x) => !x.pet)) expect(BIG_SIZES[w.node], w.node).toBeTruthy()
    for (const w of pets) expect(BIG_SIZES[w.node]).toBeUndefined()
    expect(Object.keys(BIG_SIZES)).toHaveLength(29)
  })

  it('소분류 하나 = 모델 하나, 고른 단어가 먼저 · 안 고르면 첫 단어', () => {
    const s = sid('캠핑/글램핑')
    expect(placeWords([s]).placed[0].word.word).toBe('캠핑')
    expect(placeWords([s], { [s]: '글램핑' }).placed[0].word.word).toBe('글램핑')
    expect(wordOrder(s, '글램핑').map((w) => w.word)).toEqual(['글램핑', '캠핑'])
  })

  it('작은 소품 배정 순서(원탁 위 칸 안 씀, 음식 아님): 선반, 선반, 바닥, 선반, 바닥, 선반, 바닥, 바닥, 선반, 바닥 (칸은 종류별 정해진 순서)', () => {
    const smalls = SMALLS.slice(0, 10)
    const r = placeWords(smalls)
    expect(r.unplaced).toEqual([])
    expect(r.placed.map((p) => p.slot.name)).toEqual([
      'prop_slot_01', 'prop_slot_02', 'prop_slot_20', 'prop_slot_03', 'prop_slot_21',
      'prop_slot_04', 'prop_slot_22', 'prop_slot_13', 'prop_slot_05', 'prop_slot_14',
    ])
    expect(r.placed.map((p) => p.kind)).toEqual(['shelf', 'shelf', 'floor_prop', 'shelf', 'floor_prop', 'shelf', 'floor_prop', 'floor_prop', 'shelf', 'floor_prop'])
    // 바닥 칸 20 · 21 · 22 는 1.8배, 13 은 1.4배, 14 는 1.6배 (KAN-75) · 선반 1배, 바닥 새 칸 먼지 0.6
    expect(r.placed.map((p) => p.scale)).toEqual([1, 1, 1.8, 1, 1.8, 1, 1.8, 1.4, 1, 1.6])
    // 새 칸(20~22)과 선반은 제자리 등장, 되살린 13 · 14 는 원래 낙하(HANDOFF v3.8.1: ry · drop 유지)
    for (const p of r.placed) expect(p.drop.mode, p.slot.name).toBe(/_(13|14)$/.test(p.slot.name) ? 'fall' : 'pop')
    expect(r.placed.filter((p) => p.slot.name.match(/_(20|21|22)$/)).every((p) => p.drop.dust === 0.6)).toBe(true)
  })

  it('음식이 아닌 작은 소품은 17개(선반 12 + 바닥 5)까지, 원탁 위 칸(23·24) · 원탁 가운데(28)는 한 번도 안 씀, 바닥은 20 → 21 → 22 → 13 → 14 순서 (바닥이 차면 빈 선반으로)', () => {
    const smalls = SMALLS.slice(0, 20)
    const r = placeWords(smalls)
    expect(r.placed).toHaveLength(17)
    expect(r.unplaced).toHaveLength(3)
    expect(new Set(r.placed.map((p) => p.slot.name)).size).toBe(17)
    expect(r.placed.some((p) => p.kind === 'table_top' || p.kind === 'table_center' || /_(23|24|28)$/.test(p.slot.name))).toBe(false)
    expect(r.placed.filter((p) => p.kind === 'floor_prop').map((p) => p.slot.name)).toEqual(['prop_slot_20', 'prop_slot_21', 'prop_slot_22', 'prop_slot_13', 'prop_slot_14'])
    for (const p of r.placed.filter((x) => x.kind === 'floor_prop')) expect(p.scale, p.slot.name).toBe({ prop_slot_13: 1.4, prop_slot_14: 1.6 }[p.slot.name] ?? 1.8)
    // 바닥 5칸이 차는 6번째 바닥 차례(작은 소품 11번째 이후)는 선반으로 감
    const eleven = placeWords(smalls.slice(0, 11))
    expect(eleven.placed[10].kind).toBe('shelf')
  })

  it('slots.json 에는 원탁 위 칸 23 · 24 가 그대로 있음(지우지 않음, 앱에서만 안 씀)', () => {
    for (const n of ['prop_slot_23', 'prop_slot_24']) { expect(slot(n).kind).toBe('table_top'); expect(slot(n).pos_three[1]).toBeCloseTo(0.39) }
    for (const n of ['prop_slot_20', 'prop_slot_21', 'prop_slot_22']) expect(slot(n).max_m).toEqual({ w: 0.55, d: 0.55, h: 0.63 })
  })

  it('KAN-75: 바닥 소품 칸의 상자(max_m)는 선반 칸 상자 × 배율 이상 (작은 소품 행의 크기 = 이 상자 → 두더지가 피해 걷는 발자리가 키운 모델보다 작지 않게)', () => {
    const cell = slot('prop_slot_01').max_m
    expect(cell).toEqual({ w: 0.3, d: 0.28, h: 0.35 })
    for (const n of ['prop_slot_13', 'prop_slot_14', 'prop_slot_20', 'prop_slot_21', 'prop_slot_22']) {
      const s = slot(n), k = scaleOfSlot(s)
      for (const a of ['w', 'd', 'h'] as const) expect(s.max_m[a] + 1e-9, `${n} ${a}`).toBeGreaterThanOrEqual(cell[a] * k)
    }
  })

  it('큰 모델 · 벽 · 동물 짝은 v3.8 그대로 (작은 소품이 섞여도 같은 자리)', () => {
    const big = sid('요리/레시피'), small = SMALLS[0]
    expect(placeWords([big]).placed[0].slot.name).toBe(placeWords([small, big]).placed[1].slot.name)
    expect(placeWords([sid('강아지')]).placed[0].petSlot!.name).toBe(placeWords([small, sid('강아지')]).placed[1].petSlot!.name)
  })

  it('큰 → 회전 없이 max_m 안에 드는 빈칸 중 바닥 면적이 가장 작은 칸', () => {
    const s = sid('요리/레시피') // 요리 = 주방 조리대(큰)
    const p = placeWords([s]).placed[0]
    const m = BIG_SIZES[p.word.node]
    expect(p.kind).toBe('floor')
    expect(fits(m, p.slot)).toBe(true)
    const a = (x: { max_m: { w: number; d: number } }) => x.max_m.w * x.max_m.d
    const cands = SLOTS_V38.filter((x) => x.slot_type === 'shared_big' && x.kind === 'floor' && fits(m, x))
    expect(a(p.slot)).toBe(Math.min(...cands.map(a)))
  })

  it('벽 → 벽 공용 04 · 18 · 20 · 24', () => {
    const wallSubs = SUB_WORDS.filter((x) => x.words[0].size === '벽')
    expect(wallSubs.length).toBeGreaterThan(0)
    for (const w of wallSubs) {
      const p = placeWords([w.subId]).placed[0]
      expect(['furniture_slot_04', 'furniture_slot_18', 'furniture_slot_20', 'furniture_slot_24']).toContain(p.slot.name)
      expect(p.drop.mode).toBe('pop')
    }
  })

  it('동물 짝: 동물 자리 + 짝 용품 자리가 함께, v3.9 에서 8종 모두 자기 짝 (햄스터 · 토끼 · 기니피그 더함)', () => {
    const dog = placeWords([sid('강아지')]).placed[0]
    expect(dog.kind).toBe('pet')
    expect(dog.petSlot!.name).toBe('pet_slot_02')
    expect(dog.slot.name).toBe('prop_slot_16')
    expect(dog.petSlot!.pair_slot).toBe(dog.slot.name)
    const PAIRS: Record<string, [string, string]> = {
      고양이: ['pet_slot_01', 'prop_slot_15'], 강아지: ['pet_slot_02', 'prop_slot_16'], 새: ['pet_slot_03', 'prop_slot_17'], 파충류: ['pet_slot_04', 'prop_slot_18'],
      곤충: ['pet_slot_05', 'prop_slot_19'], 햄스터: ['pet_slot_06', 'prop_slot_25'], 토끼: ['pet_slot_07', 'prop_slot_26'], 기니피그: ['pet_slot_08', 'prop_slot_27'],
    }
    for (const [tag, [pet, prop]] of Object.entries(PAIRS)) {
      const p = placeWords([sid(tag)]).placed[0]
      expect([p.petSlot!.name, p.slot.name], tag).toEqual([pet, prop])
      expect(p.petSlot!.occupant, tag).toBe(p.word.pet)
    }
    // 8종을 한꺼번에 골라도 모두 자기 짝 (순서를 뒤집어도)
    const all = Object.keys(PAIRS).map(sid)
    for (const list of [all, [...all].reverse()]) {
      const r = placeWords(list)
      expect(r.placed).toHaveLength(8)
      for (const p of r.placed) expect([p.petSlot!.name, p.slot.name]).toEqual(PAIRS[wordsOfSub(p.sub)!.tag])
    }
  })

  it('낙하: 바닥 공용은 모델 키 이상인 첫 max_h 줄, 줄이 모자라면 제자리 등장', () => {
    const s01 = slot('furniture_slot_01')
    expect(dropByHeight(s01, 0.4)).toMatchObject({ mode: 'fall', H: 1.2, S: 0.9 })
    expect(dropByHeight(s01, 0.5)).toMatchObject({ mode: 'fall', H: 1.2, S: 0.9 })
    expect(dropByHeight(s01, 0.51).mode).toBe('pop')
    expect(dropByHeight(s01, 9).mode).toBe('pop')
    const noRows = slot('prop_slot_01')
    expect(dropByHeight(noRows, 0.3)).toBe(noRows.drop)
  })

  it.each([[10, 3000], [15, 1000]])('소분류 %i개 무작위 조합 %i번: 놓지 못한 경우 0, 칸 중복 없음, max_m 준수, 동물 짝 함께', (n, times) => {
    const r = rng(20261121 + n)
    for (let i = 0; i < times; i++) {
      const subs = pickN(r, ALL, n)
      // 단어를 무작위로 고른 경우도 섞음
      const choice: Record<string, string> = {}
      for (const s of subs) { const ws = wordsOfSub(s)!.words; if (ws.length > 1 && r() < 0.5) choice[s] = ws[Math.floor(r() * ws.length)].word }
      const res = placeWords(subs, choice)
      expect(res.unplaced, subs.join()).toEqual([])
      expect(res.placed).toHaveLength(n)
      const names = res.placed.flatMap((p) => [p.slot.name, ...(p.petSlot ? [p.petSlot.name] : [])])
      expect(new Set(names).size, subs.join()).toBe(names.length)
      for (const p of res.placed) {
        if (p.kind === 'floor' || p.kind === 'wall') expect(fits(BIG_SIZES[p.word.node], p.slot), p.word.node + p.slot.name).toBe(true)
        if (p.kind === 'pet') { expect(p.petSlot).toBeTruthy(); expect(p.petSlot!.pair_slot).toBe(p.slot.name) }
        if (p.kind === 'shelf') expect(p.slot.kind).toBe('shelf')
        if (p.kind === 'table_center') expect(wordsOfSub(p.sub)!.jsonCategoryId).toBe('food')
        if (p.fallback) expect(p.word.node).toBe(wordsOfSub(p.sub)!.fallback!.node)
      }
    }
  })

  it.each([10, 15])('큰 모델 소분류만 %i개(가장 힘든 경우)도 전부 놓임 (대체 소품 포함)', (n) => {
    const bigSubs = SUB_WORDS.filter((x) => x.words.every((w) => w.size !== '작은')).map((x) => x.subId)
    const r = rng(7 + n)
    for (let i = 0; i < 500; i++) {
      const res = placeWords(pickN(r, bigSubs, n))
      expect(res.unplaced).toEqual([])
    }
  })
})

describe('배치 규칙 v3.9 (KAN-77)', () => {
  it('큰 것 먼저: 작은 모델이 없는 소분류 22개(동물 8 포함)를 고른 순서와 상관없이 먼저 놓음', () => {
    const heavy = SUB_WORDS.filter((s) => isHeavySub(s.subId))
    expect(heavy).toHaveLength(22)
    expect(heavy.filter((s) => s.words[0].pet)).toHaveLength(8)
    for (const s of heavy) expect(s.fallback, s.tag).toBeNull()
    // 고른 순서대로 놓으면 대체 소품이 있는 소분류(미술관 · 오락실 · 천체관측 · 피아노)가 큰 자리를 먼저 가져가 기타가 못 놓이던 조합
    // (큰 것 먼저를 끄고 찾은 가장 작은 조합). 큰 것 먼저면 모두 놓이고, 큰 것만 있는 소분류는 모두 큰 자리
    const tags = ['미술관', '영화', '오락실', '천체관측', '일렉', '베이스', '피아노', '기타']
    const r = placeWords(tags.map(sid))
    expect(r.unplaced).toEqual([])
    expect(r.placed.map((p) => wordsOfSub(p.sub)!.tag)).toEqual(tags) // 결과 순서는 고른 순서 그대로
    for (const p of r.placed.filter((x) => isHeavySub(x.sub))) expect(['floor', 'wall'], wordsOfSub(p.sub)!.tag).toContain(p.kind)
    expect(r.placed.filter((p) => p.fallback).length).toBeGreaterThan(0)
  })

  it('3D 최악 조합과 같은 자리 (worst_case_v3_9.json: 동물 4 · 8 + 큰 것만 6 · 7)', () => {
    const W10 = ['강아지', '고양이', '햄스터', '기니피그', '헬스', '필라테스', '인형뽑기', '인형', '영화', '독서모임']
    const W15 = ['강아지', '고양이', '햄스터', '기니피그', '토끼', '새', '곤충', '파충류', '헬스', '필라테스', '인형뽑기', '인형', '영화', '독서모임', '베이스']
    expect(where(placeWords(W10.map(sid)).placed)).toEqual({
      dog_house: 'prop_slot_16', pet_dog: 'pet_slot_02', cat_bed: 'prop_slot_15', pet_cat: 'pet_slot_01', hamster_cage: 'prop_slot_25', pet_hamster: 'pet_slot_06',
      guinea_pig_house: 'prop_slot_27', pet_guinea_pig: 'pet_slot_08', dumbbell_tower: 'furniture_slot_14', gym_ball: 'furniture_slot_15',
      claw_machine: 'furniture_slot_05', teddy_bear: 'furniture_slot_02', projector: 'furniture_slot_17', reading_lamp: 'furniture_slot_06',
    })
    expect(where(placeWords(W15.map(sid)).placed)).toEqual({
      dog_house: 'prop_slot_16', pet_dog: 'pet_slot_02', cat_bed: 'prop_slot_15', pet_cat: 'pet_slot_01', hamster_cage: 'prop_slot_25', pet_hamster: 'pet_slot_06',
      guinea_pig_house: 'prop_slot_27', pet_guinea_pig: 'pet_slot_08', rabbit_hutch: 'prop_slot_26', pet_rabbit: 'pet_slot_07', parrot_perch: 'prop_slot_17',
      pet_parrot: 'pet_slot_03', ant_farm_case: 'prop_slot_19', pet_ant: 'pet_slot_05', lizard_tank: 'prop_slot_18', pet_lizard: 'pet_slot_04',
      dumbbell_tower: 'furniture_slot_14', gym_ball: 'furniture_slot_15', claw_machine: 'furniture_slot_05', teddy_bear: 'furniture_slot_02',
      projector: 'furniture_slot_17', reading_lamp: 'furniture_slot_06', bass_guitar: 'furniture_slot_10',
    })
  })

  it('대체 소품: 큰 모델을 놓을 자리가 없으면 그 소분류의 작은 대체 소품을 작은 자리에 (7개 소분류)', () => {
    const fb = SUB_WORDS.filter((s) => s.fallback)
    expect(fb.map((s) => s.tag)).toEqual(['미술관', '오락실', '피아노', '천체관측', '인문', 'DSLR', '회화'])
    for (const s of fb) { expect(s.fallback!.size, s.tag).toBe('작은'); expect(s.words.every((w) => w.size !== '작은'), s.tag).toBe(true) }
    // 자리가 있으면 큰 모델 그대로
    for (const s of fb) expect(placeWords([s.subId]).placed[0].fallback, s.tag).toBeUndefined()
    // 대체 소품 소분류 7개 + 3D 최악 15개: 큰 자리가 모자란 4개가 대체 소품, 못 놓는 것 0
    const W15 = ['강아지', '고양이', '햄스터', '기니피그', '토끼', '새', '곤충', '파충류', '헬스', '필라테스', '인형뽑기', '인형', '영화', '독서모임', '베이스']
    const r = placeWords([...fb.map((s) => s.subId), ...W15.map(sid)])
    expect(r.unplaced).toEqual([])
    const used = r.placed.filter((p) => p.fallback)
    expect(used.map((p) => wordsOfSub(p.sub)!.tag)).toEqual(['천체관측', '인문', 'DSLR', '회화'])
    for (const p of used) {
      expect(p.word.node).toBe(wordsOfSub(p.sub)!.fallback!.node)
      expect(['shelf', 'floor_prop']).toContain(p.kind)
    }
  })

  it('음식: 처음 하나는 원탁 가운데(prop_slot_28, 1.5배, 제자리 등장), 그다음은 바닥 20 → 21 → 22 → 13 → 14 → 선반', () => {
    expect(TABLE_CENTER_SLOT?.name).toBe('prop_slot_28')
    expect(TABLE_CENTER_SLOT?.hide_when_used).toEqual(['round_table_teapot', 'round_table_cup_01', 'round_table_cup_02'])
    const one = placeWords([FOODS[0]]).placed[0]
    expect([one.slot.name, one.kind, one.scale, one.drop.mode]).toEqual(['prop_slot_28', 'table_center', 1.5, 'pop'])
    const r = placeWords(FOODS.slice(0, 8))
    expect(r.placed.map((p) => p.slot.name)).toEqual(['prop_slot_28', 'prop_slot_20', 'prop_slot_21', 'prop_slot_22', 'prop_slot_13', 'prop_slot_14', 'prop_slot_01', 'prop_slot_02'])
    // 음식이 아닌 작은 소품은 원탁 가운데에 안 감 (위 17개 시험)
  })

  it('음식: 체중계(다이어트)는 원탁 가운데에 안 놓음 (exclude_nodes) → 바닥, 다른 음식이 원탁 가운데를 씀', () => {
    expect(TABLE_CENTER_SLOT?.exclude_nodes).toEqual(['bathroom_scale'])
    const diet = sid('다이어트')
    expect(placeWords([diet]).placed[0].slot.name).toBe('prop_slot_20')
    expect(placeWords([diet, FOODS[0]]).placed.map((p) => p.slot.name)).toEqual(['prop_slot_20', 'prop_slot_28'])
  })

  it('음식도 작은 소품 순서 번호를 셈 (KAN-77 정한 것 13): 음식 → 원탁, 다음 작은 소품은 2번째 차례(선반), 3번째 차례(바닥)', () => {
    const r = placeWords([FOODS[0], SMALLS[0], SMALLS[1]])
    expect(r.placed.map((p) => p.slot.name)).toEqual(['prop_slot_28', 'prop_slot_01', 'prop_slot_20'])
  })

  it('작은 소품은 음식 포함 18칸(선반 12 + 바닥 5 + 원탁 가운데 1)까지', () => {
    const r = placeWords([...FOODS.slice(0, 1), ...SMALLS.slice(0, 19)])
    expect(r.placed).toHaveLength(18)
    expect(new Set(r.placed.map((p) => p.slot.name)).size).toBe(18)
  })
})
