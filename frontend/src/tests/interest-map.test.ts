/**
 * 관심사 id ↔ 앱 코드 잇기 (api/onboarding/interestMap.ts, docs/backend/api-v1/00-01-03-04-onboarding-burrow.md "관심사 · 질문 잇기")
 *
 * 명세 00 공통 5 의 표(대분류 12 · 세부 관심사 200, v3.9 KAN-77 + 발라드 KAN-144)를 읽어, 이름마다 앱 코드(data/interestTags.ts TAG_TREE)가 있는지 본다.
 * 서버는 이 표의 이름을 interest_category.name · interest.name 으로 주므로, 여기서 다 이어지면 실제 서버 목록도 이어진다.
 * 실패하면 메시지에 못 이은 이름이 나온다 → 앱 표(TAG_TREE)나 명세 중 하나를 고치고 백엔드와 맞출 것
 */
import { describe, expect, it } from 'vitest'
import { TAG_TREE } from '../data/interestTags'
import { categoryCodeOfName, interestCodeOfName, interestIdsOf, toInterestCatalog, withCurrentNames } from '../api/onboarding/interestMap'
import { tagName } from '../api/common/mappers'
import { subOf, toSubIds } from '../data/interests'
import { planRoom } from '../data/roomPlan'
import { toAppId } from '../api/common/ids'
import { categoryCodeOfSeed, categorySeedId, interestCodeOfSeed, interestSeedId } from '../api/mock/seedIds'
import { TEAM_DOCS } from './teamDocs'

const FS = 'node:fs'
const fs = (await import(/* @vite-ignore */ FS)) as { readFileSync(p: string, enc: string): string }
const SPEC = `${TEAM_DOCS}/spec/00-common.md`

/** "| 🍽️ 음식·음료 (22) | 맛집탐방, 카페, … |" → { cat, count, subs } */
function specTable() {
  const text = fs.readFileSync(SPEC, 'utf8')
  const sec = text.slice(text.indexOf('## 5. 관심사 태그'), text.indexOf('## 6.'))
  return sec.split('\n').flatMap((line) => {
    const m = /^\|\s*(.+?)\s*\((\d+)\)\s*\|\s*(.+?)\s*\|\s*$/.exec(line)
    if (!m) return []
    const cat = m[1].replace(/^[^\p{L}\p{N}]+/u, '').trim() // 앞의 이모지 떼기
    return [{ cat, count: Number(m[2]), subs: m[3].split(',').map((x) => x.trim()) }]
  })
}

describe('명세 00 공통 5 관심사 표 → 앱 코드', () => {
  const rows = specTable()
  it('표를 읽음: 대분류 12 · 세부 200, 괄호 개수와 같음', () => {
    expect(rows).toHaveLength(12)
    for (const r of rows) expect(r.subs, r.cat).toHaveLength(r.count)
    expect(rows.reduce((n, r) => n + r.subs.length, 0)).toBe(200)
  })
  it('모든 대분류 · 세부 관심사가 앱 코드로 이어짐 (못 이은 것 없음)', () => {
    const missing: string[] = []
    for (const r of rows) {
      const cat = categoryCodeOfName(r.cat)
      if (!cat) missing.push(`대분류 ${r.cat}`)
      for (const sub of r.subs) {
        const code = interestCodeOfName(sub)
        const def = TAG_TREE.find((c) => c.id === cat)
        if (!code) missing.push(`${r.cat} / ${sub}`)
        else if (!def?.subs.some(([id]) => id === code)) missing.push(`${r.cat} / ${sub} (다른 대분류의 코드 ${code})`)
      }
    }
    expect(missing, `앱 코드로 못 이은 관심사:\n${missing.join('\n')}`).toEqual([])
  })
  it('반대로 앱 표에만 있는 관심사도 없음 (앱 200 = 명세 200)', () => {
    const specNames = new Set(rows.flatMap((r) => r.subs))
    const extra = TAG_TREE.flatMap((c) => c.subs.map(([, n]) => n)).filter((n) => !specNames.has(n))
    expect(extra).toEqual([])
  })
  it('앱 표(TAG_TREE)의 순서가 명세 표 순서와 같음 (서버는 대분류 · display_order 순, KAN-78 마이그레이션 4번)', () => {
    expect(TAG_TREE.map((c) => c.id)).toEqual(rows.map((r) => categoryCodeOfName(r.cat)))
    expect(TAG_TREE.flatMap((c) => c.subs.map(([code]) => code))).toEqual(rows.flatMap((r) => r.subs.map((n) => interestCodeOfName(n))))
  })
  it('목 서버 id = DB id: 대분류 1 ~ 12 표 순서, 세부 1 ~ 90 처음 값 · 91 ~ 200 v3.9 에서 넣은 순서, 되돌리기도 됨', () => {
    expect(categorySeedId('food')).toBe(1)
    expect(categorySeedId('sports')).toBe(2)
    expect(categoryCodeOfSeed(12)).toBe(categoryCodeOfName(rows[11].cat))
    // 처음 값 90개는 이름이 바뀌어도 id 그대로 (KAN-78 1번): 헬스 = 예전 헬스/필라테스/요가 8, 러닝 = 9
    expect(interestSeedId('restaurant_tour')).toBe(1)
    expect(interestSeedId(interestCodeOfName('헬스')!)).toBe(8)
    expect(interestSeedId(interestCodeOfName('러닝')!)).toBe(9)
    expect(interestCodeOfSeed(90)).toBe(interestCodeOfName('반려식물/식집사'))
    // 숨긴 기타언어(55 = 외국어·자기계발의 5번째)는 되돌리지 않음 (KAN-78 2번)
    expect(interestSeedId('other_language')).toBe(55)
    expect(interestCodeOfSeed(55)).toBeNull()
    // 새 110개: 마이그레이션 3번이 넣는 순서 (디저트 91 … 그외동물 200)
    expect(interestSeedId(interestCodeOfName('디저트')!)).toBe(91)
    expect(interestSeedId(interestCodeOfName('그외동물')!)).toBe(200)
    // 발라드 201: KAN-144 마이그레이션이 더함
    expect(interestSeedId('ballad')).toBe(201)
    expect(interestCodeOfSeed(202)).toBeNull()
    // 표의 200개가 모두 1 ~ 201 의 서로 다른 id 이고 되돌아옴
    const ids = rows.flatMap((r) => r.subs).map((n) => interestSeedId(interestCodeOfName(n)!))
    expect(new Set(ids).size).toBe(200)
    for (const id of ids) {
      expect(id).toBeGreaterThanOrEqual(1)
      expect(id).toBeLessThanOrEqual(201)
      expect(interestSeedId(interestCodeOfSeed(id)!)).toBe(id)
    }
  })
  it('이름 비교는 공백을 무시함 ("음식 · 음료" = "음식·음료")', () => {
    expect(categoryCodeOfName('음식 · 음료')).toBe('food')
    expect(interestCodeOfName(' 카페 ')).toBe('cafe_coffee')
    expect(interestCodeOfName('없는 관심사')).toBeNull()
  })
})

describe('받은 목록 → 앱 모양 · 요청 id', () => {
  // 실제 서버처럼 DB 숫자 id. 세부 관심사는 코드로 이으므로 id 가 처음 값 순서와 달라도 됨 (일부러 다르게)
  const dto = { items: [
    { id: 1, name: '음악·댄스', interests: [{ id: 46, code: 'kpop', name: 'K-POP', userCount: 128 }, { id: 48, code: 'compose_dj', name: '작곡/미디', userCount: 4 }] },
    { id: 3, name: '스포츠', interests: [{ id: 12, code: 'running', name: '러닝', userCount: 57 }, { id: 99, code: 'not_shipped_yet', name: '새로 생긴 관심사', userCount: 0 }] },
  ] }
  const cat = toInterestCatalog(dto)
  it('대분류 · 관심사가 앱 코드 · 이모지 · 색으로, 칩 숫자는 userCount', () => {
    expect(cat.categories.map((c) => c.id)).toEqual(['music_dance', 'sports'])
    expect(cat.categories[0].emoji).toBe('🎵')
    expect(cat.categories[0].tags[0]).toEqual({ id: 'kpop', name: 'K-POP', count: 128 })
  })
  it('표에 없는 관심사는 코드 없이 보이고 unmapped 에 남음', () => {
    expect(cat.categories[1].tags[1].id).toBe('interest-99')
    expect(cat.unmapped).toEqual(['스포츠 / 새로 생긴 관심사'])
  })
  it('앱 이름 목록 → 서버 id (고른 순서 그대로), 대분류 id → 코드', () => {
    expect(interestIdsOf(['러닝', 'K-POP'], cat)).toEqual([12, 46])
    expect(() => interestIdsOf(['없는 관심사'], cat)).toThrow()
    expect(cat.categoryCodeOfId.get(toAppId(3))).toBe('sports')
  })
})

describe('관리자가 이름을 고친 관심사 (KAN-99)', () => {
  // 서버 이름이 앱의 표(TAG_TREE)와 달라도 코드가 같으면 같은 관심사다
  const dto = { items: [
    { id: 3, name: '스포츠', interests: [{ id: 12, code: 'running', name: '달리기 모임', userCount: 57 }, { id: 13, code: 'marathon', name: '마라톤', userCount: 3 }] },
  ] }
  const cat = toInterestCatalog(dto)
  it('칩은 서버 이름으로 보이고 코드는 그대로', () => {
    expect(cat.categories[0].tags[0]).toEqual({ id: 'running', name: '달리기 모임', count: 57 })
    expect(cat.unmapped).toEqual([])
  })
  it('고친 이름으로도 같은 관심사를 찾아 가구 · 대분류가 그대로', () => {
    expect(subOf('달리기 모임')?.id).toBe('running')
    expect(toSubIds(['달리기 모임', '마라톤'])).toEqual(['running', 'marathon'])
    expect(planRoom(['달리기 모임']).items.length).toBe(planRoom(['러닝']).items.length)
    expect(planRoom(['달리기 모임']).items.length).toBeGreaterThan(0)
  })
  it('저장은 서버 id 로: 고친 이름이든 옛 이름이든 같은 id', () => {
    expect(interestIdsOf(['달리기 모임'], cat)).toEqual([12])
    expect(interestIdsOf(['러닝'], cat)).toEqual([12])
  })
  it('관심사 태그의 이름도 익힌다 (다른 사람의 땅굴 · 겹치는 관심사)', () => {
    expect(tagName({ code: 'camping', name: '캠핑 가자' })).toBe('캠핑 가자')
    expect(subOf('캠핑 가자')?.id).toBe('camping')
    // 앱에 없는 코드는 익히지 않는다 (가구 없이 이름만 보인다)
    expect(tagName({ code: 'not_shipped_yet', name: '새 관심사' })).toBe('새 관심사')
    expect(subOf('새 관심사')).toBeUndefined()
  })
})

describe('서버의 관심사 코드 (KAN-99 마이그레이션) = 앱의 코드', () => {
  // 마이그레이션이 그때 있던 관심사에 채운 (이름, 코드)가 앱의 표와 같아야 가구가 그대로 이어진다
  const sql = fs.readFileSync(`${TEAM_DOCS}/../backend/src/main/resources/db/migration/V20261208_1741__add_interest_code.sql`, 'utf8')
  const seeded = [...sql.matchAll(/^\s*\('([^']+)', '([a-z0-9_]+)'\)[,;]$/gm)].map((m) => [m[2], m[1]])
  it('그때 있던 199개가 모두 앱의 코드 · 이름과 같고, 숨긴 기타언어만 더 있음 (발라드는 KAN-144에서 더함)', () => {
    const app = TAG_TREE.flatMap((c) => c.subs.map(([code, name]) => [code, name])).filter(([code]) => code !== 'ballad')
    expect(app.length).toBe(199)
    expect(seeded.filter(([code]) => code !== 'other_language').sort()).toEqual([...app].sort())
    expect(seeded.filter(([code]) => code === 'other_language')).toEqual([['other_language', '기타언어']])
  })
})

describe('발라드 (KAN-144 마이그레이션) = 앱의 코드 · 이름 · 자리', () => {
  const sql = fs.readFileSync(`${TEAM_DOCS}/../backend/src/main/resources/db/migration/V20261211_1840__add_interest_ballad.sql`, 'utf8')
  it("마이그레이션의 코드 · 이름이 앱과 같고, 앱에서도 K-POP 바로 다음", () => {
    expect(sql).toContain("'ballad', '발라드'")
    expect(sql).toContain("code = 'kpop'")
    const music = TAG_TREE.find((c) => c.id === 'music_dance')!
    expect(music.subs.slice(0, 3).map(([code]) => code)).toEqual(['kpop', 'ballad', 'pop_song'])
    expect(interestCodeOfName('발라드')).toBe('ballad')
  })
})

describe('이름이 다른 관심사로 옮겨 갔을 때 (KAN-99 리뷰)', () => {
  it('앱에 없는 코드는 이름이 앱의 관심사와 같아도 잇지 않는다', () => {
    // 관리자가 running 의 이름을 바꾸고, 앱에 가구가 없는 새 코드에 "러닝"을 줬다
    const cat = toInterestCatalog({ items: [{ id: 3, name: '스포츠', interests: [
      { id: 12, code: 'running', name: '달리기', userCount: 5 }, { id: 300, code: 'not_shipped_yet', name: '러닝', userCount: 0 },
    ] }] })
    expect(cat.categories[0].tags.map((t) => t.id)).toEqual(['running', 'interest-300'])
    expect(cat.idOfCode.get('running')).toBe(12)
    expect(cat.unmapped).toEqual(['스포츠 / 러닝'])
    // "러닝"은 더는 러닝화의 관심사가 아니다 (가구 없이 이름만 보인다)
    expect(subOf('러닝')).toBeUndefined()
    expect(subOf('달리기')?.id).toBe('running')
    expect(interestIdsOf(['러닝', '달리기'], cat)).toEqual([300, 12])
    // 관심사 태그로 받아도 같다
    expect(tagName({ code: 'not_shipped_yet', name: '러닝' })).toBe('러닝')
    expect(subOf('러닝')).toBeUndefined()
  })
  it('전부터 골라 둔 관심사는 이름이 다른 관심사로 옮겨 가도 원래 id 로 저장한다', () => {
    // 화면을 열 때는 running(12)이 "러닝"이었다. 그 뒤 running → "달리기", coffee → "러닝"
    const saved = { 러닝: 12, 카페: 2 }
    const cat = toInterestCatalog({ items: [
      { id: 1, name: '음식·음료', interests: [{ id: 2, code: 'cafe_coffee', name: '카페', userCount: 1 }, { id: 4, code: 'coffee', name: '러닝', userCount: 1 }] },
      { id: 3, name: '스포츠', interests: [{ id: 12, code: 'running', name: '달리기', userCount: 5 }] },
    ] })
    expect(interestIdsOf(['러닝', '카페'], cat, saved)).toEqual([12, 2])
    // 저장돼 있던 것이 아니면 지금 목록의 관심사다
    expect(interestIdsOf(['러닝'], cat)).toEqual([4])
    expect(interestIdsOf(['러닝'], cat, {})).toEqual([4])
  })
  it('서버 이름이 처음 값으로 돌아오면 다시 잇는다', () => {
    toInterestCatalog({ items: [
      { id: 1, name: '음식·음료', interests: [{ id: 4, code: 'coffee', name: '커피', userCount: 1 }] },
      { id: 3, name: '스포츠', interests: [{ id: 12, code: 'running', name: '러닝', userCount: 5 }] },
    ] })
    expect(subOf('러닝')?.id).toBe('running')
    expect(subOf('커피')?.id).toBe('coffee')
  })
})

describe('옛 이름으로 들고 있던 선택 (KAN-99 리뷰 2)', () => {
  const cat = toInterestCatalog({ items: [
    { id: 1, name: '음식·음료', interests: [{ id: 2, code: 'cafe_coffee', name: '카페', userCount: 1 }, { id: 7, code: 'dessert', name: 'constructor 모임', userCount: 1 }] },
    { id: 3, name: '스포츠', interests: [{ id: 12, code: 'running', name: '달리기', userCount: 5 }, { id: 13, code: 'marathon', name: 'toString', userCount: 0 }, { id: 14, code: 'hiking', name: 'constructor', userCount: 0 }] },
  ] })
  it('고르기 화면을 열기 전에 지금 이름으로 맞춰, 같은 관심사를 두 번 고르지 않게 한다', () => {
    // 화면을 열 때 running(12)은 "러닝"이었다
    const r = withCurrentNames(['러닝', '카페'], { 러닝: 12, 카페: 2 }, cat)
    expect(r.interests).toEqual(['달리기', '카페'])
    expect({ ...r.savedInterestIds }).toEqual({ 달리기: 12, 카페: 2 })
    // 고르기 화면에서 "달리기"는 이미 고른 것으로 보이고, 저장하면 id 가 겹치지 않는다
    expect(interestIdsOf(r.interests, cat, r.savedInterestIds)).toEqual([12, 2])
    // 옛 이름과 새 이름이 함께 들어와 있어도 하나로 합친다
    expect(withCurrentNames(['러닝', '달리기'], { 러닝: 12 }, cat).interests).toEqual(['달리기'])
  })
  it('이름이 constructor · toString 같은 글자여도 물려받은 값을 id 로 읽지 않는다', () => {
    expect(interestIdsOf(['constructor', 'toString', '카페'], cat, { 카페: 2 })).toEqual([14, 13, 2])
    expect(interestIdsOf(['constructor'], cat, {})).toEqual([14])
    const r = withCurrentNames(['constructor', 'toString'], {}, cat)
    expect(r.interests).toEqual(['constructor', 'toString'])
    expect(Object.keys(r.savedInterestIds)).toEqual([])
  })
})

describe('뒷정리', () => {
  it('앱의 이름으로 되돌린다 (다른 테스트 파일과 저장소를 함께 쓰지 않지만 이 파일 안의 순서에 기대지 않게)', () => {
    for (const c of TAG_TREE) for (const [code, name] of c.subs) tagName({ code, name })
    expect(subOf('러닝')?.id).toBe('running')
  })
})
