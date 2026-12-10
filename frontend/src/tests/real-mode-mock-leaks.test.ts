/**
 * KAN-123: 실제 모드에서 목 데이터가 화면에 나오던 곳 (모임 "오늘" 고정 · 내 두더지 모습 남음 · 시연 손잡이 · 게시판 대분류 id 짐작)
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetModules() })

const realMode = () => { vi.resetModules(); vi.stubEnv('NEXT_PUBLIC_API_MODE', 'real'); vi.stubEnv('NEXT_PUBLIC_API_MOCK_AREAS', ''); vi.stubEnv('NEXT_PUBLIC_LABS', '0') }

describe('모임 "오늘" (실제 모드)', () => {
  it('페이지를 연 날로 고정되지 않고 자정을 넘기면 다음 날 · D-day 도 따라감', async () => {
    realMode()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-10T23:59:00+09:00'))
    const S = await import('../data/meetupStore')
    expect(S.today()).toBe('2026-12-10')
    expect(S.ddayOf('2026-12-11')).toBe('D-1')
    vi.setSystemTime(new Date('2026-12-11T00:01:00+09:00'))
    expect(S.today()).toBe('2026-12-11')
    expect(S.ddayOf('2026-12-11')).toBe('D-DAY')
    expect(S.nowMs()).toBe(Date.parse('2026-12-11T00:01:00+09:00'))
  })
})

describe('내 두더지 모습', () => {
  it('로그아웃 정리(resetMyWorn) 뒤에는 앞 계정의 모습이 남지 않고 구독하던 화면에 알림', async () => {
    const store = new Map<string, string>()
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
    const M = await import('../data/moleItems')
    M.setMyWorn(['hat_crown'])
    expect(M.getMyWorn()).toEqual(['hat_crown'])
    expect(store.get('digul.myWorn')).toBe('["hat_crown"]')
    M.resetMyWorn()
    expect(store.has('digul.myWorn')).toBe(false)
    expect(M.getMyWorn()).toEqual(M.DEFAULT_WORN)
  })
})

describe('시연 손잡이 (?demo= · ?as= · ?empty= · ?mockguests=)', () => {
  it('운영(실제 모드 · 실험실 꺼짐)에서는 듣지 않음', async () => {
    realMode()
    const { demoParamsOn } = await import('../lib/testParam')
    expect(demoParamsOn()).toBe(false)
  })
  it('목 모드나 실험실 빌드에서는 들음', async () => {
    vi.resetModules(); vi.stubEnv('NEXT_PUBLIC_API_MODE', 'mock'); vi.stubEnv('NEXT_PUBLIC_LABS', '0')
    expect((await import('../lib/testParam')).demoParamsOn()).toBe(true)
    vi.resetModules(); vi.stubEnv('NEXT_PUBLIC_API_MODE', 'real'); vi.stubEnv('NEXT_PUBLIC_LABS', '1')
    expect((await import('../lib/testParam')).demoParamsOn()).toBe(true)
  })
})

describe('게시판 대분류 id (실제 모드)', () => {
  it('받은 적 없는 이름은 앱 표 순서로 짐작하지 않음 → 서버 목록으로 채운 id 를 씀', async () => {
    realMode()
    const C = await import('../api/community/mappers')
    expect(C.interestCategoryIdOf('아웃도어')).toBeUndefined()
    C.rememberInterestCategories([{ id: 42, name: '아웃도어' }])
    expect(C.interestCategoryIdOf('아웃도어')).toBe(42)
  })
})
