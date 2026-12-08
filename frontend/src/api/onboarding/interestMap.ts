/**
 * 관심사 id(서버 숫자) ↔ 앱 관심사 코드(cafe_coffee …) 잇기 — 이 파일 한 곳.
 *
 * 왜 필요한가: 서버(명세 00 공통 5)는 대분류 12 · 세부 199 를 숫자 id 로 준다. 앱은 가구 · 아이콘 · 3D · 무드 · 이펙트를
 * 뜻 있는 코드(data/interestTags.ts TAG_TREE 의 id)로 고른다. 숫자 id 는 DB 가 정하는 값이라 앱이 미리 알 수 없다.
 *
 * 잇는 법 (KAN-99 부터): 세부 관심사는 **코드로** 잇는다. 서버가 관심사마다 바뀌지 않는 code(interest.code = TAG_TREE 의 id)를 준다.
 * 관리자가 이름을 고쳐도 코드는 그대로라 가구 · 무드가 변하지 않는다. 화면에는 서버가 준 이름을 보여 준다.
 * - 받은 이름은 data/interests 의 learnInterest 로 그 코드의 이름으로 익혀 둔다 → 앱 안에서 이름으로 찾아도(subOf) 같은 관심사
 * - 코드가 앱에 없는 관심사(가구를 아직 배포하지 않은 것)는 화면에는 칩으로 보이고 고를 수도 있지만 가구 · 무드는 없다
 * - 대분류는 코드가 없어(관리자가 이름을 고치지 않는다) 지금처럼 **이름으로** 잇는다. 이름은 공백만 무시하고 비교한다
 * - 서버 id 는 GET /interest-categories 를 받은 뒤에야 안다 → toInterestCatalog 가 받은 목록으로 id ↔ 코드 표를 만든다
 * - 검사: src/tests/interest-map.test.ts
 */
import { learnInterest, subOf } from '../../data/interests'
import { TAG_TREE } from '../../data/interestTags'
import type { Category, Tag } from '../../data/types'
import { toAppId } from '../common/ids'
import { categoryCodeOfSeed } from '../mock/seedIds'
import type { Id, ItemsDto } from '../common/types'
import type { InterestCategoryDto } from './types'

/** 비교용 이름 (공백 · 유니코드 모양 차이 무시) */
export const normName = (s: string) => s.normalize('NFC').replace(/\s+/g, '')

const CAT_BY_NAME = new Map(TAG_TREE.map((c) => [normName(c.name), c]))
const SUB_BY_NAME = new Map(TAG_TREE.flatMap((c) => c.subs.map(([code, name]) => [normName(name), { code, name, cat: c.id }] as const)))
const CAT_BY_CODE = new Map(TAG_TREE.map((c) => [c.id, c]))
const SUB_CODES = new Set(TAG_TREE.flatMap((c) => c.subs.map(([code]) => code)))

/** 대분류 이름 → 앱 대분류 코드 (없으면 null) */
export const categoryCodeOfName = (name: string): string | null => CAT_BY_NAME.get(normName(name))?.id ?? null
/** 세부 관심사 이름 → 앱 관심사 코드 (없으면 null) */
export const interestCodeOfName = (name: string): string | null => SUB_BY_NAME.get(normName(name))?.code ?? null
/**
 * 서버 관심사 → 앱 관심사 코드. 서버가 code 를 줬으면 그 코드만 본다: 앱에 있으면 그 코드, 없으면 null (이름이 앱의 다른 관심사와 같아도 잇지 않는다).
 * code 가 아예 없는 옛 응답만 이름으로 찾는다
 */
export const interestCodeOf = (i: { code?: string | null; name: string }): string | null =>
  (i.code ? (SUB_CODES.has(i.code) ? i.code : null) : interestCodeOfName(i.name))

/** 받은 관심사 목록 (앱 모양) */
export interface InterestCatalog {
  /**
   * 화면이 바로 쓰는 대분류 목록 (data/types Category 모양 — 예전 data/mock CATEGORIES 자리).
   * id = 앱 대분류 코드(없으면 서버 id 글자), tags[].id = 앱 관심사 코드(없으면 서버 id 글자), tags[].count = userCount
   */
  categories: Category[]
  /** 서버 id → 지금 이름 (옛 이름으로 들고 있던 선택을 지금 이름으로 바꾸는 데 씀) */
  nameOfId: Map<Id, string>
  /** 관심사 이름(서버가 준 이름) → 서버 id (요청 본문 interestIds) */
  idOfCode: Map<string, Id>
  idOfName: Map<string, Id>
  /** 서버 대분류 id(앱 id 글자) → 앱 대분류 코드 (질문의 interestCategoryId 를 잇는 데 씀) */
  categoryCodeOfId: Map<string, string>
  /** 이름이 앱 표에 없어 코드를 못 찾은 것 ("대분류 / 관심사") */
  unmapped: string[]
}

/** GET /interest-categories → 앱 모양 + id ↔ 코드 표 */
export function toInterestCatalog(dto: ItemsDto<InterestCategoryDto>): InterestCatalog {
  const idOfName = new Map<string, Id>()
  const idOfCode = new Map<string, Id>()
  const nameOfId = new Map<Id, string>()
  const categoryCodeOfId = new Map<string, string>()
  const unmapped: string[] = []
  const categories: Category[] = dto.items.map((c) => {
    const appCatId = toAppId(c.id)
    const code = categoryCodeOfName(c.name)
    const def = code ? CAT_BY_CODE.get(code) : undefined
    if (code) categoryCodeOfId.set(appCatId, code)
    else unmapped.push(c.name)
    const tags: Tag[] = c.interests.map((i) => {
      const subCode = interestCodeOf(i)
      // 화면 이름은 서버 이름 그대로 (관리자가 고친 이름). 그 이름을 코드의 관심사로 익혀 둔다 (앱에 없는 코드면 그 이름을 끊는다)
      learnInterest(i.code ?? subCode, i.name)
      if (!subCode) unmapped.push(`${c.name} / ${i.name}`)
      idOfName.set(i.name, i.id)
      nameOfId.set(i.id, i.name)
      if (subCode) idOfCode.set(subCode, i.id)
      return { id: subCode ?? `interest-${toAppId(i.id)}`, name: i.name, count: i.userCount }
    })
    return { id: code ?? `category-${appCatId}`, name: def?.name ?? c.name, emoji: def?.emoji ?? '•', tone: def?.tone ?? 'sand', tags }
  })
  return { categories, idOfName, idOfCode, nameOfId, categoryCodeOfId, unmapped }
}

/**
 * 관심사 이름 목록 → 요청 본문 interestIds (고른 순서 그대로).
 * - saved: 이미 저장돼 있던 관심사의 (이름 → 서버 id). 화면을 연 뒤 관리자가 이름을 고치고 그 이름을 다른 관심사에 줬어도,
 *   전부터 골라 둔 관심사는 원래 id 로 보낸다 (이름으로 다시 찾으면 다른 관심사가 저장된다)
 * - 그 밖에는 받은 목록의 이름으로 찾고, 이름이 목록과 다르면(저장해 둔 옛 이름) 그 이름의 코드로 찾는다
 * - 목록에 없는 이름이 있으면 던진다 (서버에 없는 관심사를 조용히 빼면 대표 관심사가 바뀔 수 있어서)
 */
export function interestIdsOf(names: string[], catalog: InterestCatalog, saved?: Readonly<Record<string, Id>>): Id[] {
  return names.map((n) => {
    const code = subOf(n)?.id
    // saved 는 자기 속성만 본다 (이름이 constructor · toString 같은 글자여도 물려받은 값을 읽지 않는다)
    const id = (saved && Object.hasOwn(saved, n) ? saved[n] : undefined) ?? catalog.idOfName.get(n) ?? (code ? catalog.idOfCode.get(code) : undefined)
    if (id == null) throw new Error(`관심사 목록에 없는 관심사: ${n}`)
    return id
  })
}

/**
 * 고른 관심사의 이름을 지금 목록의 이름으로 맞춘다 (같은 관심사, 순서 그대로).
 * 화면을 연 뒤 관리자가 이름을 고쳤으면 초안은 옛 이름을, 목록은 새 이름을 들고 있다. 그대로 고르기 화면을 열면
 * 이미 고른 관심사가 안 고른 것으로 보여 같은 관심사를 두 번 고르게 된다. 고르기 화면을 열기 전에 이 함수로 맞춘다.
 * 목록에서 사라진 관심사는 이름과 id 를 그대로 둔다
 */
export function withCurrentNames(names: string[], saved: Readonly<Record<string, Id>> | undefined, catalog: InterestCatalog): { interests: string[]; savedInterestIds: Record<string, Id> } {
  const interests: string[] = []
  const entries: [string, Id][] = []
  for (const n of names) {
    const id = saved && Object.hasOwn(saved, n) ? saved[n] : undefined
    const name = id == null ? n : catalog.nameOfId.get(id) ?? n
    if (interests.includes(name)) continue
    interests.push(name)
    if (id != null) entries.push([name, id])
  }
  // 이름이 __proto__ 여도 자기 속성으로 담는다
  const savedInterestIds = Object.create(null) as Record<string, Id>
  for (const [name, id] of entries) savedInterestIds[name] = id
  return { interests, savedInterestIds }
}

/**
 * 서버 대분류 id → 앱 대분류 코드. 받은 목록(이름으로 이은 표)이 먼저이고,
 * 목록을 아직 못 받았으면 처음 값의 순서(명세 dev 9ea6698: id 순 = 00 공통 5 표 순서)로 찾아 봄
 */
export function categoryCodeOfId(id: Id | null, catalog?: InterestCatalog | null): string | null {
  if (id == null) return null
  return catalog?.categoryCodeOfId.get(toAppId(id)) ?? categoryCodeOfSeed(id)
}
