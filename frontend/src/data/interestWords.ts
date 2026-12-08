/**
 * 관심사 소품 단어 데이터 층 (3D 전달 v3.9 interest_words_v3_9.json, 2026-11-29 · KAN-77). v3.8(11-18)에서 소분류 90 → 199
 * 3D 쪽 근거: it-ting3D docs/v3_9/HANDOFF_v3_9.md (전달 zip digul_3d_handoff_interest_v3_9_20261129.zip 의 docs/)
 *
 * 소분류("요리/레시피")를 "/"로 쪼갠 단어("요리", "레시피")마다 모델(node) 1개. 방에는 첫 단어를 놓고(명세 00 공통 5, 사용자는 고르지 않음),
 * 자리가 없으면 같은 소분류의 다음 단어 → 그래도 없으면 대체 소품(fallback, 7개 소분류만). 단어가 둘 이상인 소분류는 24개.
 * 이름은 data/interestTags.ts 와 같고, 다른 것은 대분류 영어 id 5개뿐이라 아래 표로 앱 id 로 바꿈(앱 id 는 백엔드 enum 이라 그대로).
 * JSON 의 sub.code 는 앱 소분류 id 와 같음 (tests/interest-words.test.ts)
 */
import wordsRaw from './interest_words_v3_9.json'
import { TAG_TREE } from './interestTags'

/** 핸드오프 JSON 의 대분류 id → 앱 interestTags.ts id (이름이 같은 7개는 그대로) */
export const JSON_TO_APP_CATEGORY: Readonly<Record<string, string>> = {
  music: 'music_dance',
  self_dev: 'language_selfdev',
  photo: 'photo_video',
  craft: 'art_craft',
  fandom: 'fandom_collect',
}
export const appCategoryOf = (jsonId: string) => JSON_TO_APP_CATEGORY[jsonId] ?? jsonId

export type WordSize = '작은' | '큰' | '벽'
export interface WordDef {
  /** "/"로 쪼갠 단어 (예: 카페) */
  word: string
  /** glb 안 노드 이름 (대분류 glb 의 루트 노드) */
  node: string
  /** 반려동물 단어면 동물 노드 이름(pet_dog …). 아니면 null. node 는 이때 동물 용품 */
  pet: string | null
  /** 모델 한글 이름 (예: 에스프레소 머신) */
  name: string
  size: WordSize
  status: '기존' | '새로' | '되살림'
}
export interface SubWords {
  /** 앱 소분류 id (interestTags.ts) */
  subId: string
  /** 소분류 이름 (= 화면에 보이는 관심사 값) */
  tag: string
  /** 앱 대분류 id */
  categoryId: string
  /** 핸드오프 JSON 의 대분류 id (glb 파일 이름에 씀) */
  jsonCategoryId: string
  /** 쪼갠 단어와 모델. 첫 단어가 처음 값 */
  words: WordDef[]
  /** 둘 이상이면 단어 중 하나 고르기(true), 하나면 고정(false). 화면에서는 고르지 않고 실험실 · 시험만 씀 */
  pickable: boolean
  /**
   * 대체 소품 (v3.9 "안 C"): 큰 모델 자리가 하나도 없을 때 작은 자리에 놓는 작은 소품. 미술관 · 오락실 · 피아노 · 천체관측 · 인문 · DSLR · 회화 7개만.
   * 고르는 단어가 아니라 words 에 없음. word 는 소분류 이름, size 는 늘 '작은'
   */
  fallback: WordDef | null
}

interface RawWord { word: string; node: string; pet: string | null; name: string; size: string; status: string }
interface RawFallback { node: string; name: string; size: string; status: string }
interface RawJson { max_pick: number; categories: { id: string; name: string; subs: { tag: string; code: string; words: RawWord[]; fallback?: RawFallback }[] }[] }
const raw = wordsRaw as unknown as RawJson

/** 소분류 199개 (TAG_TREE 순서). JSON 과 이름이 안 맞으면 그 소분류는 빠짐 → tests/interest-words.test.ts 가 잡음 */
export const SUB_WORDS: readonly SubWords[] = TAG_TREE.flatMap((cat) => {
  const jc = raw.categories.find((c) => appCategoryOf(c.id) === cat.id)
  if (!jc) return []
  return cat.subs.flatMap(([subId, name]): SubWords[] => {
    const js = jc.subs.find((s) => s.tag === name)
    if (!js) return []
    const words = js.words as WordDef[]
    const fallback = js.fallback ? { ...js.fallback, word: name, pet: null } as WordDef : null
    return [{ subId, tag: name, categoryId: cat.id, jsonCategoryId: jc.id, words, pickable: words.length > 1, fallback }]
  })
})

const BY_SUB = new Map(SUB_WORDS.map((s) => [s.subId, s]))
export const wordsOfSub = (subId: string): SubWords | undefined => BY_SUB.get(subId)
/** 단어 중 하나 고르는 소분류인가 (아니면 고정) */
export const isPickable = (subId: string) => BY_SUB.get(subId)?.pickable ?? false
/** 처음 값 = 첫 단어 */
export const defaultWord = (subId: string): WordDef | undefined => BY_SUB.get(subId)?.words[0]

/** 대분류 glb 파일 이름 (assets/models/room/ 안). jsonCategoryId = 핸드오프 JSON 의 id */
export const wordModelFile = (jsonCategoryId: string) => `interest_${jsonCategoryId}_v3_9_draco_webp.glb`
export const WORD_MODEL_FILES: readonly string[] = raw.categories.map((c) => wordModelFile(c.id))
export const WORD_MAX_PICK = raw.max_pick
