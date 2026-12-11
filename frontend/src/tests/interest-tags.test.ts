/**
 * 관심사 태그 (2026-11-18 확정본 대분류 12 · 소분류 90 → v3.9 2026-11-29 소분류 199, KAN-77 → 발라드 더해 200, KAN-144) → docs/interest-tags-2026-11-18.md
 * - 사용자가 준 목록(아래 USER_LIST: 2026-11-27 회의 뒤 목록 = 3D interest_v3_9_server_changes.csv = 명세 00 공통 5 표)과
 *   data/interestTags.ts 가 이름·순서·개수까지 같은지
 * - id 는 영어 소문자(백엔드 enum 후보) · 겹치지 않음 · 모든 소분류가 대분류에 속함
 * - 대분류마다 빠지면 안 되는 것: 3D 가구 연결 · 이펙트 색·입자·글리프 · 질문 · 땅굴 무드 이름 · 블록 색 · 목 인원수
 * - 예전 관심사 v2(65개) → 새 id 옮기기 · 목 데이터가 모두 새 이름을 씀
 */
import { isMeetupCategory } from '../data/meetupCategory'
import { describe, expect, it } from 'vitest'
import { LEGACY_CATEGORIES, LEGACY_SUBS, MAX_PICK, RENAMED_V38, TAG_TREE } from '../data/interestTags'
import { CATEGORY_3D, SUB_PROP } from '../data/interest3d'
import { INTEREST_CATS, INTEREST_SUBS, categoriesOf, migrateInterests, migrateSubId, subOf } from '../data/interests'
import { CATEGORIES, MEETUPS, USERS, categoryOf } from '../data/mock'
import { FX_COLORS, FX_STYLE } from '../data/interestFx'
import { MOOD_NAMES } from '../data/myBurrow'
import { BLOCK_COLORS, planRoom } from '../data/roomPlan'
import { QUESTIONS, questionOf } from '../data/questions'
import { DEFAULT_WALLPAPER, wallpaperForCategory } from '../data/wallpapers'
import { GUEST_ROOMS } from '../data/guestRooms'
import { BIG_INTERESTS, getPosts } from '../data/boardStore'
import { getMeetupState } from '../data/meetupStore'
import { GLYPH_NAMES } from '../three/interestFx/icons'
import legacyRaw from './fixtures/interest_catalog_v2.json' // 3D 핸드오프 v3 docs/interest_catalog.json 사본 (frontend/ 밖을 읽지 않게)
import { wordsOfSub } from '../data/interestWords'

/** 캠핑/글램핑의 두 단어 모델 (v3.9 데이터에서 읽음) */
const CAMP = wordsOfSub('camping')!.words.map((w) => w.node)

/** v3.9 목록 (2026-11-27 사용자 확정, 3D 핸드오프 v3.9 interest_v3_9_server_changes.csv 순서). 발라드는 KAN-144(2026-12-11)에서 K-POP 다음에 더함 */
const USER_LIST = `
🍽️ 음식·음료 (22) │ 맛집탐방, 카페, 디저트, 커피, 소주, 맥주, 와인, 위스키, 전통주, 다이어트, 샐러드, 비건, 요리/레시피, 베이킹, 차, 다도, 한식, 중식, 일식, 양식, 아시안, 편의점/간식
🏃 스포츠 (26) │ 헬스, 필라테스, 요가, 러닝, 마라톤, 클라이밍, 축구, 야구, 농구, 배구, 골프, 탁구, 테니스, 배드민턴, 당구, 포켓볼, 볼링, 스키, 스노보드, 썰매, 격투기, 무술, 수상레저, 피겨스케이팅, 스케이트보드/인라인, 수영
🎬 문화생활 (18) │ 영화, 드라마, 예능, 애니메이션, 콘서트, 페스티벌, 미술관, 전시, 연극, 뮤지컬, OTT/정주행, 마술, 다큐, 코미디, 코인노래방, 쇼핑, 집콕/휴식, 사주/타로
🎮 게임 (17) │ FPS, PC게임, 모바일게임, 보드게임, 방탈출/추리, 닌텐도, 플레이스테이션, VR, 오락실, 큐브, 퍼즐/두뇌, 바둑, 장기, 체스, 인형뽑기, 다트, 카드게임
🎵 음악·댄스 (22) │ K-POP, 발라드, 팝송/해외음악, J-POP, OST, 힙합, 락, 재즈, 클래식, 댄스, 무용, 보컬, 기타, 베이스, 일렉, 드럼, 피아노, 건반, 관현악기, 작곡/미디, DJ, 국악
🏕️ 아웃도어 (13) │ 국내여행, 해외여행, 당일치기, 등산/트레킹, 캠핑/글램핑, 자전거, 바이크, 드라이브, 낚시, 천체관측, 피크닉, 산책, 탐조
📚 외국어·자기계발 (13) │ 영어, 일본어, 중국어, 스페인어, 독일어, 프랑스어, 러시아어, 베트남어, 코딩/개발, 자격증, 명상, 금융/투자/재테크, 봉사
📖 책·글 (13) │ 독서모임, 소설, 시, 에세이, 웹툰/만화, 웹소설, 시사/경제, 역사, 철학, 인문, 글쓰기/필사, 블로그, 토론
📷 사진·영상 (12) │ 스마트폰촬영, V-log, 영상제작/편집, 포토샵, DSLR, 필름카메라, 토이카메라, 액션캠, 드론, 출사/인화, 아카이빙, 유튜브/스트리밍
🎨 미술·수공예 (16) │ 드로잉, 회화, 자수, 뜨개, 패브릭, 캔들/디퓨저/석고, 가죽, 도예, 목공, 캘리그라피, 꽃꽂이, 금속공예, 유리공예, 네일아트, 종이접기, 메이크업
🧸 덕질·수집 (15) │ 굿즈, 포토카드, 키링, 인형, 다꾸, 문구, 피규어, 프라모델, 레고, LP, 음반, 스니커즈, 광물/화석/표본, 공룡, 철도모형
🐾 반려동물·식물 (13) │ 강아지, 고양이, 햄스터, 기니피그, 토끼, 물고기, 새, 곤충, 파충류, 테라리움, 반려식물/식집사, 가드닝/분재, 그외동물
`
const PARSED = USER_LIST.trim().split('\n').map((line) => {
  const [head, tail] = line.split('│').map((x) => x.trim())
  const m = /^(\S+)\s+(.+?)\s+\((\d+)\)$/.exec(head)!
  return { emoji: m[1], name: m[2], n: +m[3], subs: tail.split(',').map((x) => x.trim()) }
})

const catIds = INTEREST_CATS.map((c) => c.id)

describe('확정본 목록 그대로 (사용자 문구 · 개수 · 순서)', () => {
  it('대분류 12 · 소분류 200 · 최대 10개', () => {
    expect(PARSED).toHaveLength(12)
    expect(PARSED.reduce((n, c) => n + c.n, 0)).toBe(200)
    expect(PARSED.map((c) => c.n)).toEqual([22, 26, 18, 17, 22, 13, 13, 13, 12, 16, 15, 13])
    expect(INTEREST_CATS).toHaveLength(12)
    expect(INTEREST_SUBS).toHaveLength(200)
    expect(MAX_PICK).toBe(10)
    for (const c of INTEREST_CATS) expect(c.max_pick).toBe(10)
  })
  it('대분류 이름 · 이모지 · 순서가 사용자 목록과 같음', () => {
    expect(INTEREST_CATS.map((c) => c.name_ko)).toEqual(PARSED.map((c) => c.name))
    expect(INTEREST_CATS.map((c) => c.emoji)).toEqual(PARSED.map((c) => c.emoji))
    expect(INTEREST_CATS.map((c) => c.order)).toEqual(INTEREST_CATS.map((_, i) => i + 1))
  })
  it('소분류 이름 · 순서 · 개수가 사용자 목록과 같음 (대분류마다)', () => {
    PARSED.forEach((p, i) => {
      const subs = INTEREST_SUBS.filter((s) => s.category === INTEREST_CATS[i].id).map((s) => s.name_ko)
      expect(subs, p.name).toEqual(p.subs)
      expect(subs.length, p.name).toBe(p.n)
    })
  })
  it('화면용 CATEGORIES(이모지·칩 색·인원수)도 같은 12 · 200', () => {
    expect(CATEGORIES.map((c) => c.name)).toEqual(PARSED.map((c) => c.name))
    expect(CATEGORIES.flatMap((c) => c.tags)).toHaveLength(200)
  })
})

describe('id (백엔드 enum 후보)', () => {
  it('영어 소문자 · 숫자 · 밑줄만', () => {
    for (const id of [...catIds, ...INTEREST_SUBS.map((s) => s.id)]) expect(id, id).toMatch(/^[a-z][a-z0-9_]*$/)
  })
  it('대분류 id · 소분류 id · 소분류 이름이 겹치지 않음 (subOf 가 id 와 이름 둘 다로 찾음)', () => {
    expect(new Set(catIds).size).toBe(12)
    expect(new Set(INTEREST_SUBS.map((s) => s.id)).size).toBe(200)
    expect(new Set(INTEREST_SUBS.map((s) => s.name_ko)).size).toBe(200)
    for (const s of INTEREST_SUBS) {
      expect(subOf(s.id)).toBe(s)
      expect(subOf(s.name_ko)).toBe(s)
    }
  })
  it('모든 소분류는 있는 대분류에 속하고, 대분류마다 소분류가 하나 이상', () => {
    for (const s of INTEREST_SUBS) expect(catIds, s.id).toContain(s.category)
    for (const c of TAG_TREE) expect(c.subs.length, c.id).toBeGreaterThan(0)
  })
})

describe('대분류마다 빠짐없이 (새 대분류를 더하면 여기서 알려 줌)', () => {
  it('3D 가구 연결 · 이펙트 색 · 입자 · 글리프 · 땅굴 무드 이름 · 블록 색', () => {
    for (const id of catIds) {
      expect(CATEGORY_3D[id], `${id} 3D`).toBeDefined()
      expect(FX_COLORS[id], `${id} 색`).toMatch(/^#[0-9A-F]{6}$/i)
      expect(FX_STYLE[id], `${id} 입자`).toBeTruthy()
      expect(GLYPH_NAMES, `${id} 글리프`).toContain(id)
      expect(MOOD_NAMES[id], `${id} 무드`).toBeTruthy()
      expect(BLOCK_COLORS[id], `${id} 블록 색`).toBeTruthy()
    }
    // 예전 대분류 id 만 남은 표가 없음
    for (const m of [CATEGORY_3D, FX_COLORS, FX_STYLE, MOOD_NAMES, BLOCK_COLORS]) expect(Object.keys(m).sort()).toEqual([...catIds].sort())
  })
  it('대분류마다 관심사 질문이 있음 · 질문 id 가 겹치지 않음', () => {
    for (const id of catIds) expect(QUESTIONS.filter((q) => q.category === id).length, id).toBeGreaterThanOrEqual(2)
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length)
  })
  it('예전 질문 id(내 답변에 저장된 값)도 찾아짐', () => {
    for (const id of ['music-1', 'photo-1', 'nature-1', 'pet-1', 'game-1', 'craft-1', 'book-1', 'outdoor-1', 'tea_coffee-1', 'movie-2', 'outdoor-2', 'science-2']) {
      expect(questionOf(id), id).toBeDefined()
    }
  })
  it('입자 모양 12개가 서로 다름', () => {
    expect(new Set(Object.values(FX_STYLE)).size).toBe(12)
  })
})

describe('3D 가구 · 소품 연결 (data/interest3d.ts)', () => {
  it('대분류마다 3D 세트(kit, 벽지 · 블록 색)가 있음. 대분류 가구 · 소분류 소품 표는 v3.8 에서 비움(모델은 data/interestWords.ts)', () => {
    for (const c of INTEREST_CATS) {
      expect(c.kit, c.id).toBeTruthy()
      expect(c.furniture, c.id).toEqual([])
    }
    expect(Object.keys(SUB_PROP)).toEqual([])
    for (const s of INTEREST_SUBS) expect(s.prop, s.id).toBeNull()
  })
  it('소분류 하나를 고르면 모델 하나가 놓임 (v3.8). 두 대분류를 같이 골라도 그대로', () => {
    const p = planRoom(['러닝', '캠핑/글램핑'])
    expect(p.items).toHaveLength(2)
    expect(p.items.map((it) => it.sub).sort()).toEqual(['camping', 'running'])
    expect(p.categories).toEqual(['sports', 'outdoor'])
    expect(p.items.map((it) => it.category).sort()).toEqual(['outdoor', 'sports'])
  })
  it('"/"로 묶인 소분류는 첫 단어의 모델 (캠핑/글램핑 → 캠핑 = 텐트), 고른 단어가 있으면 그 단어. v3.9 에서 나뉜 카페 · 커피는 따로', () => {
    expect(planRoom(['캠핑/글램핑']).items[0].row.node).toBe(CAMP[0])
    expect(planRoom(['캠핑/글램핑'], { camping: '글램핑' }).items[0].row.node).toBe(CAMP[1])
    expect(planRoom(['카페']).items[0].row.node).toBe('espresso_machine')
    expect(planRoom(['커피']).items[0].row.node).toBe('drip_kettle')
  })
  it('반려동물 소분류는 용품 + 짝 동물 두 개가 같은 시각에 놓임', () => {
    const p = planRoom(['강아지'])
    expect(p.items.map((it) => it.row.type).sort()).toEqual(['pet', 'sub_prop'])
    expect(new Set(p.items.map((it) => it.start)).size).toBe(1)
  })
  it('벽지는 대분류의 3D 세트로 (반려동물·식물 = 숲, 음식·음료 = 체크, 스포츠 = 기본)', () => {
    expect(wallpaperForCategory('pet_plant')).toBe(wallpaperForCategory('nature'))
    expect(wallpaperForCategory('food')).toBe(wallpaperForCategory('tea_coffee'))
    expect(wallpaperForCategory('food')).not.toBe(DEFAULT_WALLPAPER)
    expect(wallpaperForCategory('sports')).toBe(DEFAULT_WALLPAPER)
  })
})

describe('예전 관심사 v2 → 확정본 옮기기 (저장소에 남은 값)', () => {
  const legacy = (legacyRaw as unknown as { type: string; id: string; name_ko: string }[]).filter((r) => r.type === 'sub')
  it('예전 세부 관심사 65개를 모두 적음 (id · 이름이 예전 카탈로그와 같음)', () => {
    expect(LEGACY_SUBS).toHaveLength(65)
    expect(LEGACY_SUBS.map(([id, name]) => [id, name]).sort()).toEqual(legacy.map((r) => [r.id, r.name_ko]).sort())
  })
  it('옮길 곳은 모두 있는 소분류 (없으면 null = 버림)', () => {
    for (const [, , next] of LEGACY_SUBS) if (next) expect(subOf(next), next).toBeDefined()
    for (const next of Object.values(LEGACY_CATEGORIES)) if (next) expect(catIds).toContain(next)
  })
  it('예전 이름 · id 를 섞어도 새 이름으로, 순서 유지 · 합쳐지면 한 번 · 버린 것은 뺌', () => {
    // v3.9: 다도 · 차가 나뉘어 따로, 운석수집은 광물/화석/표본으로 (KAN-77 LEGACY_SUBS)
    expect(migrateInterests(['캠핑', '레트로게임', 'tea_ceremony', '홍차', '운석수집', '고양이', 7, '모르는 것'])).toEqual(['캠핑/글램핑', '플레이스테이션', '다도', '차', '광물/화석/표본', '고양이'])
    expect(migrateInterests(['fossils', '운석수집', '고양이'])).toEqual(['광물/화석/표본', '고양이']) // 합쳐지면 한 번
    expect(migrateInterests(['ham_radio', '고양이'])).toEqual(['고양이']) // 버린 것(옮길 곳 없음)은 뺌
    expect(migrateSubId('camping')).toBe('camping')
    expect(migrateSubId('시티팝')).toBe('jpop_ost')
    expect(migrateSubId('ham_radio')).toBeNull()
  })
  it('v3.8 이름(v3.9 에서 이름만 바뀐 49개)도 지금 이름으로 옮김 (코드 그대로), 숨긴 기타언어는 버림', () => {
    expect(RENAMED_V38).toHaveLength(49)
    for (const [old, code] of RENAMED_V38) {
      expect(subOf(old), old).toBeUndefined() // 지금 이름과 겹치지 않음
      expect(migrateSubId(old), old).toBe(code)
      expect(subOf(code), code).toBeDefined()
    }
    expect(migrateInterests(['카페/커피', '콘솔게임', '기타언어', '액세서리/기타', '고양이'])).toEqual(['카페', '플레이스테이션', '금속공예', '고양이'])
  })
  it('새 이름 목록은 그대로', () => {
    const now = USERS.me.interests
    expect(migrateInterests(now)).toEqual(now)
  })
})

describe('목 데이터가 모두 확정본 이름을 씀', () => {
  const known = (x: string) => !!subOf(x)
  it('사람(USERS) · 견본 방 관심사는 모두 소분류 이름', () => {
    for (const u of Object.values(USERS)) for (const i of u.interests) expect(known(i), `${u.id}: ${i}`).toBe(true)
    for (const r of GUEST_ROOMS) for (const i of r.interests) expect(known(i), `${r.id}: ${i}`).toBe(true)
  })
  it('모임 카테고리는 모임 전용 6개(관심사 아님)', () => {
    for (const m of [...MEETUPS, ...getMeetupState().list]) {
      expect(isMeetupCategory(m.category), `${m.id}: ${m.category}`).toBe(true)
      expect(m, m.id).not.toHaveProperty('tags') // 모임 관심사 태그 없음 (명세 07)
    }
  })
  it('게시글 관심사 태그는 대분류 이름 12개 중에서', () => {
    expect(BIG_INTERESTS).toEqual(PARSED.map((c) => c.name))
    for (const p of getPosts()) for (const t of p.interests) expect(BIG_INTERESTS, `${p.id}: ${t}`).toContain(t)
  })
  it('예린 데모: 나와 3개 겹침 · 가장 드문 관심사 차 · 고양이', () => {
    const shared = USERS.yerin.interests.filter((i) => USERS.me.interests.includes(i))
    expect(shared).toEqual(['캠핑/글램핑', '드로잉', '플레이스테이션'])
    expect(USERS.yerin.interests).toContain('고양이')
    const counts = USERS.yerin.interests.map((i) => CATEGORIES.flatMap((c) => c.tags).find((t) => t.name === i)!.count)
    expect(Math.min(...counts)).toBe(190)
    expect(categoryOf('차')?.id).toBe('food')
  })
  it('내 땅굴 · 랜딩 땅굴은 예전과 같은 3D 세트(가구가 그대로)', () => {
    expect(categoriesOf(USERS.me.interests).map((c) => INTEREST_CATS.find((x) => x.id === c)!.kit))
      .toEqual(['outdoor', 'game', 'book', 'music', 'craft', 'photo', 'movie', 'tea_coffee'])
  })
})
