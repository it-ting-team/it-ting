/**
 * 관심사 소품 v3.9 단어 데이터 (data/interestWords.ts ← interest_words_v3_9.json, 3D 핸드오프 v3.9 HANDOFF_v3_9.md, KAN-77)
 * - 단어 226개 + 대체 소품 7개 node 가 대분류 glb 12개의 루트 노드 이름과 빠짐 · 남음 없이 일치
 * - 소분류 200개가 앱 TAG_TREE 와 이름 · 순서 · 코드(sub.code = TAG_TREE id)까지 같음
 * - 고르기 24 · 고정 175, 단어 이름 = "/" 쪼갠 이름 (v3.8 의 예외 2건은 v3.9 에서 없어짐)
 */
import { describe, expect, it } from 'vitest'
import wordsRaw from '../data/interest_words_v3_9.json'
import slotsNew from '../data/slots.json'
import { TAG_TREE } from '../data/interestTags'
import { JSON_TO_APP_CATEGORY, SUB_WORDS, WORD_MAX_PICK, WORD_MODEL_FILES, defaultWord, isPickable, wordModelFile, wordsOfSub } from '../data/interestWords'
import { MAX_PICK } from '../data/interestTags'

interface RawW { word: string; node: string; size: string; pet: string | null }
const raw = wordsRaw as unknown as { categories: { id: string; subs: { tag: string; code: string; words: RawW[]; fallback?: { node: string; size: string } }[] }[] }
const ALL_WORDS = SUB_WORDS.flatMap((s) => s.words)
const FALLBACKS = SUB_WORDS.flatMap((s) => (s.fallback ? [s.fallback] : []))

/** glb 첫 장면의 루트 노드 이름 (JSON 청크만 읽음. Draco 해독 안 함) */
async function rootNames(file: string): Promise<string[]> {
  const spec = 'node:fs' // @types/node 가 없어서 문자열로 불러 타입 검사를 피함
  const fs = (await import(/* @vite-ignore */ spec)) as { readFileSync: (path: string) => Uint8Array }
  const buf = fs.readFileSync(`src/assets/models/room/${file}`) // vitest 는 app/ 에서 실행
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  const len = dv.getUint32(12, true)
  const json = JSON.parse(new TextDecoder().decode(buf.subarray(20, 20 + len))) as { scene?: number; scenes: { nodes: number[] }[]; nodes: { name?: string }[] }
  return json.scenes[json.scene ?? 0].nodes.map((i) => json.nodes[i].name ?? '')
}

describe('관심사 v3.9 단어 데이터', () => {
  it('최대 선택은 10개(앱과 같음)', () => {
    expect(WORD_MAX_PICK).toBe(MAX_PICK)
  })

  it('대분류 12개, 소분류 200개(KAN-144 발라드 더함), 단어 227개, 대체 소품 7개', () => {
    expect(raw.categories).toHaveLength(12)
    expect(SUB_WORDS).toHaveLength(200)
    expect(ALL_WORDS).toHaveLength(227)
    expect(FALLBACKS).toHaveLength(7)
  })

  it('JSON 소분류 200개가 앱 TAG_TREE 와 이름 · 순서 · 코드까지 같음 (대분류 id 는 5개만 다르고 표로 바꿈)', () => {
    for (const cat of TAG_TREE) {
      const jc = raw.categories.find((c) => (JSON_TO_APP_CATEGORY[c.id] ?? c.id) === cat.id)
      expect(jc, `${cat.id} 대분류가 JSON 에 있음`).toBeTruthy()
      expect(jc!.subs.map((s) => s.tag)).toEqual(cat.subs.map(([, n]) => n))
      expect(jc!.subs.map((s) => s.code), `${cat.id} 코드`).toEqual(cat.subs.map(([id]) => id))
    }
    expect(Object.keys(JSON_TO_APP_CATEGORY).sort()).toEqual(['craft', 'fandom', 'music', 'photo', 'self_dev'])
    for (const appId of Object.values(JSON_TO_APP_CATEGORY)) expect(TAG_TREE.some((c) => c.id === appId)).toBe(true)
  })

  it('고르기 24 · 고정 176, 단어 이름은 "/" 쪼갠 이름 그대로 (예외 없음)', () => {
    expect(SUB_WORDS.filter((s) => s.pickable)).toHaveLength(24)
    expect(SUB_WORDS.filter((s) => !s.pickable)).toHaveLength(176)
    expect(SUB_WORDS.filter((s) => s.words.map((w) => w.word).join('/') !== s.tag).map((s) => s.tag)).toEqual([])
    expect(SUB_WORDS.filter((s) => s.tag.includes('/'))).toHaveLength(24)
    const acc = SUB_WORDS.find((s) => s.tag === '금속공예')!
    expect(isPickable(acc.subId)).toBe(false)
    expect(defaultWord(acc.subId)?.word).toBe('금속공예')
  })

  it('"기타"는 음악·댄스의 악기 하나(통기타 모델). 기타언어는 v3.9 에서 숨겨 없음', () => {
    const g = SUB_WORDS.find((s) => s.tag === '기타')!
    expect(g.jsonCategoryId).toBe('music')
    expect(g.words.map((w) => [w.word, w.node])).toEqual([['기타', 'guitar']])
    expect(SUB_WORDS.find((s) => s.tag === '기타언어')).toBeUndefined()
    expect(wordsOfSub('other_language')).toBeUndefined()
  })

  it('단어 node 226개 · 대체 소품 node 7개는 모두 서로 다르고, 반려동물 단어 8개는 동물 노드(pet)가 있음', () => {
    expect(new Set([...ALL_WORDS, ...FALLBACKS].map((w) => w.node)).size).toBe(233)
    expect(ALL_WORDS.filter((w) => w.pet).map((w) => w.word)).toEqual(['강아지', '고양이', '햄스터', '기니피그', '토끼', '새', '곤충', '파충류'])
    for (const f of FALLBACKS) { expect(f.size).toBe('작은'); expect(f.pet).toBeNull() }
  })

  it('크기 구성 작은 190 · 큰 32 · 벽 5 (대체 소품 빼고)', () => {
    const n = (k: string) => ALL_WORDS.filter((w) => w.size === k).length
    expect([n('작은'), n('큰'), n('벽')]).toEqual([190, 32, 5])
  })

  it('처음 값은 첫 단어', () => {
    for (const s of SUB_WORDS) expect(defaultWord(s.subId)).toBe(s.words[0])
  })

  it('대분류 glb 12개: 루트 노드 이름 = 그 대분류 단어 node (+ 동물 pet 노드 + 대체 소품 node), 빠짐 · 남음 없음', async () => {
    expect(WORD_MODEL_FILES).toHaveLength(12)
    for (const jc of raw.categories) {
      expect(wordModelFile(jc.id)).toBe(`interest_${jc.id}_v3_9_draco_webp.glb`)
      const expected = jc.subs.flatMap((s) => [...s.words.flatMap((w) => (w.pet ? [w.node, w.pet] : [w.node])), ...(s.fallback ? [s.fallback.node] : [])])
      const roots = await rootNames(wordModelFile(jc.id))
      // 같은 노드를 두 관심사가 함께 쓰는 것은 발라드 = 피아노의 대체 소품(피아노 오르골) 하나뿐 (KAN-144)
      const shared = expected.filter((node, i) => expected.indexOf(node) !== i)
      expect(shared, `${jc.id} 함께 쓰는 노드`).toEqual(jc.id === 'music' ? ['piano_music_box'] : [])
      expect([...roots].sort(), `${jc.id} 루트 노드`).toEqual([...new Set(expected)].sort())
    }
  })
})

describe('slots.json (v3.9 슬롯 59개)', () => {
  const rows = slotsNew as unknown as { name: string; slot_type: string; kind: string; drop_by_height?: unknown[] }[]
  it('59개: 바닥 공용 18 + 벽 공용 4 + 선반 12 + 동물 8 + 용품 8 + 앞 구석 2 + 우체통 1 + 작은 소품 바닥 3 · 원탁 위 2 · 원탁 가운데 1', () => {
    expect(rows).toHaveLength(59)
    expect(new Set(rows.map((r) => r.name)).size).toBe(59)
    const n = (t: string, k: string) => rows.filter((r) => r.slot_type === t && r.kind === k).length
    expect(n('shared_big', 'floor')).toBe(18)
    expect(n('shared_big', 'wall')).toBe(4)
    expect(n('prop', 'shelf')).toBe(12)
    expect(n('pet', 'pet_floor')).toBe(8)
    expect(n('prop', 'pet_floor')).toBe(8)
    expect(n('prop', 'table_center')).toBe(1)
    expect(n('fixed', 'fixed_floor')).toBe(1)
  })
  it('바닥 공용 자리 18칸에는 모두 drop_by_height 가 있음', () => {
    const floor = rows.filter((r) => r.slot_type === 'shared_big' && r.kind === 'floor')
    expect(floor.every((r) => (r.drop_by_height?.length ?? 0) > 0)).toBe(true)
  })
})
