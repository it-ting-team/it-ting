/**
 * 탐색 오른쪽 패널 인덱스 탭 · 단골 버튼 · 이웃 목록 · 작은 지도 정리 (KAN-147, 예진 2026-12-11)
 * - 카드 왼쪽 세로 탭 [방노트] · [이웃 목록]: tablist(vertical) / tab · aria-selected · ↑↓ · Home · End
 * - 접힌 버튼 하나 "방노트 | 이웃 목록", 펼치면 늘 방노트 탭. 접힌 채 땅굴을 누르면(show) 방노트 탭으로 펼침, 펼쳐 있으면 탭 그대로
 * - 방노트 탭 단골 버튼: 남의 땅굴만, ☆ 단골 ↔ 동그라미 ★, 토스트, 실패하면 되돌림
 * - 이웃 목록: 필터 숫자 · 거르기 · [이동] = 그 자리 + 방노트 탭. 필터는 보기를 바꿔도(다시 그려도) 유지
 * - 작은 지도 펼치기 = 마을지도로 보기, 지도 팝업 없음, 마을지도에는 작은 지도 없음
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement as h, Fragment } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import fs from 'node:fs'
import path from 'node:path'
import type { Resident } from '../data/field'

const api = vi.hoisted(() => ({
  regularBurrows: vi.fn(() => new Promise(() => {})), // 다시 받기는 끝나지 않게 (캐시에 넣은 값을 그대로 봄)
  addRegular: vi.fn(async () => ({ isRegular: true })),
  removeRegular: vi.fn(async () => ({ isRegular: false })),
  userBurrow: vi.fn(() => new Promise(() => {})),
}))
vi.mock('../api/explore/api', () => ({ exploreApi: api }))

import { ExploreNote, useExploreNotePanel, type NoteTab } from '../screens/burrow/ExploreNote'
import { resetNeighborFilter } from '../screens/burrow/neighborFilter'
import { exploreKeys, useRemoveRegular, useVisitActions, type BurrowVM, type RegularVM } from '../api/explore'
import { errorToastStore } from '../api/queryClient'

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8')

const user = (id: string, nickname: string) => ({
  id, nickname, affiliation: 'SSAFY 15기 · 서울 · 2층', campus: '서울', gen: 15, floor: 2,
  intro: '안녕하세요', interests: ['K-POP', '드라마'], qna: [],
})
const me: Resident = { seat: 1, mine: true, user: user('me', '나두더지'), burrowId: '11' }
const yerin: Resident = { seat: 7, shared: ['드라마'], user: user('u7', '유예린'), burrowId: '17' }
const minho: Resident = { seat: 3, shared: [], user: user('u3', '김민호'), burrowId: '13' }
const residents = [me, yerin, minho]

let qc: QueryClient
let toasts: (string | null)[]
let gone: number[]
beforeEach(() => {
  sessionStorage.clear()
  resetNeighborFilter()
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  // 처음 단골: 김민호
  qc.setQueryData<RegularVM[]>(exploreKeys.regulars, [{ burrowId: '13', owner: minho.user, since: 1 }])
  toasts = []
  gone = []
  api.addRegular.mockClear(); api.removeRegular.mockClear()
  api.addRegular.mockImplementation(async () => ({ isRegular: true }))
})
afterEach(cleanup)

function Harness({ here, open = true, tab = 'note' as NoteTab, seat }: { here: Resident; open?: boolean; tab?: NoteTab; seat?: number }) {
  const note = useExploreNotePanel(open, tab)
  return h(Fragment, null,
    h('button', { type: 'button', onClick: () => note.show() }, '땅굴 누름'),
    h(ExploreNote, {
      panel: note, here, onEnter: () => {}, onToast: (m: string | null) => toasts.push(m),
      neighbors: { residents, label: '서울-2층', seat: seat ?? here.seat, onGo: (n: number) => gone.push(n) },
    }))
}
const mount = (p: Parameters<typeof Harness>[0]) => render(h(QueryClientProvider, { client: qc }, h(Harness, p)))
const tab = (name: string) => screen.getByRole('tab', { name })
const regularIds = () => (qc.getQueryData<RegularVM[]>(exploreKeys.regulars) ?? []).map((r) => r.owner.id)

describe('1 인덱스 탭', () => {
  it('세로 tablist 안에 방노트 · 이웃 목록, 처음은 방노트', () => {
    mount({ here: yerin })
    const list = screen.getByRole('tablist')
    expect(list.getAttribute('aria-orientation')).toBe('vertical')
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['방노트', '이웃 목록'])
    expect(tab('방노트').getAttribute('aria-selected')).toBe('true')
    expect(tab('이웃 목록').getAttribute('aria-selected')).toBe('false')
    expect(tab('방노트').tabIndex).toBe(0)
    expect(tab('이웃 목록').tabIndex).toBe(-1)
    // 탭 패널은 고른 탭 이름으로 읽힘
    expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(tab('방노트').id)
  })

  it('이웃 목록 탭을 누르면 제목이 "서울-2층 이웃", 패널 내용이 목록', () => {
    mount({ here: yerin })
    fireEvent.click(tab('이웃 목록'))
    expect(tab('이웃 목록').getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('서울-2층 이웃')
    expect(screen.getByRole('list', { name: '이웃 땅굴 목록' })).toBeTruthy()
    // "접기 ›"는 그대로
    expect(screen.getByRole('button', { name: /접기/ })).toBeTruthy()
  })

  it('↑↓ · Home · End 로 옮기면 바로 그 탭이 열리고 초점도 옮겨 감', () => {
    mount({ here: yerin })
    tab('방노트').focus()
    fireEvent.keyDown(tab('방노트'), { key: 'ArrowDown' })
    expect(tab('이웃 목록').getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(tab('이웃 목록'))
    fireEvent.keyDown(tab('이웃 목록'), { key: 'ArrowDown' }) // 끝에서 처음으로
    expect(tab('방노트').getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(tab('방노트'), { key: 'ArrowUp' })
    expect(tab('이웃 목록').getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(tab('이웃 목록'), { key: 'Home' })
    expect(tab('방노트').getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(tab('방노트'), { key: 'End' })
    expect(tab('이웃 목록').getAttribute('aria-selected')).toBe('true')
  })

  it('탭 안의 ↑↓는 들판 이동 단축키로 가지 않음 (lib/a11y shortcutAllowed)', async () => {
    const { shortcutAllowed } = await import('../lib/a11y')
    mount({ here: yerin })
    const e = new KeyboardEvent('keydown', { key: 'ArrowDown' })
    Object.defineProperty(e, 'target', { value: tab('방노트') })
    expect(shortcutAllowed(e)).toBe(false)
  })
})

describe('2 접힌 버튼', () => {
  it('버튼 하나에 "방노트 | 이웃 목록", 이웃 목록 탭에서 접었다 펼쳐도 방노트 탭', () => {
    mount({ here: yerin, tab: 'neighbors' })
    fireEvent.click(screen.getByRole('button', { name: /접기/ }))
    expect(screen.queryByRole('tablist')).toBeNull()
    const btn = screen.getByRole('button', { name: '방노트 이웃 목록' })
    expect(btn.getAttribute('aria-expanded')).toBe('false')
    expect(btn.className).toMatch(/reopen/) // KAN-134 자리 · 모양 그대로
    expect(btn.textContent?.replace(/\s+/g, ' ')).toBe('방노트 이웃 목록')
    expect(btn.querySelector('i[aria-hidden]')).not.toBeNull() // 가운데 얇은 구분선
    fireEvent.click(btn)
    expect(tab('방노트').getAttribute('aria-selected')).toBe('true')
  })

  it('접힌 채 땅굴을 누르면 방노트 탭으로 펼치고, 펼쳐 있으면 보던 탭 그대로', () => {
    mount({ here: yerin, open: false, tab: 'neighbors' })
    act(() => screen.getByRole('button', { name: '땅굴 누름' }).click())
    expect(tab('방노트').getAttribute('aria-selected')).toBe('true')
    fireEvent.click(tab('이웃 목록'))
    act(() => screen.getByRole('button', { name: '땅굴 누름' }).click())
    expect(tab('이웃 목록').getAttribute('aria-selected')).toBe('true')
  })
})

describe('3 방노트 탭 단골 버튼', () => {
  it('남의 땅굴: 자기소개 제목 줄 안에 "☆ 단골", 누르면 ★ + 토스트, 다시 누르면 ☆ + 토스트', async () => {
    mount({ here: yerin })
    const off = screen.getByRole('button', { name: '단골 땅굴에 추가' })
    expect(off.getAttribute('aria-pressed')).toBe('false')
    expect(off.textContent).toBe('☆단골')
    // 자기소개 제목과 같은 줄 (RoomNoteBody introAction)
    expect(off.parentElement?.textContent).toContain('자기소개')
    fireEvent.click(off)
    const on = await screen.findByRole('button', { name: '단골 땅굴에서 빼기' })
    expect(on.getAttribute('aria-pressed')).toBe('true')
    expect(on.querySelector('svg path')).not.toBeNull() // 동그라미 안 채운 별
    expect(toasts).toEqual(['단골 땅굴에 추가됐어요'])
    expect(api.addRegular).toHaveBeenCalledWith(17)
    // 단골 목록 캐시가 바로 바뀜 → 지도 별 · 필터 숫자 · 왼쪽 위 단골 땅굴 목록이 같이
    expect(regularIds()).toEqual(['u7', 'u3'])
    await waitFor(() => expect(api.addRegular).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByRole('button', { name: '단골 땅굴에서 빼기' })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: '단골 땅굴에서 빼기' }))
    expect(await screen.findByRole('button', { name: '단골 땅굴에 추가' })).toBeTruthy()
    expect(toasts).toEqual(['단골 땅굴에 추가됐어요', '단골 땅굴에서 뺐어요'])
    await waitFor(() => expect(api.removeRegular).toHaveBeenCalledWith(17))
    expect(regularIds()).toEqual(['u3'])
  })

  it('실패하면 되돌리고 토스트를 닫은 뒤 "단골을 바꾸지 못했어요"', async () => {
    api.addRegular.mockImplementation(async () => { throw new Error('boom') })
    mount({ here: yerin })
    fireEvent.click(screen.getByRole('button', { name: '단골 땅굴에 추가' }))
    await waitFor(() => expect(toasts).toEqual(['단골 땅굴에 추가됐어요', null]))
    expect(screen.getByRole('button', { name: '단골 땅굴에 추가' }).getAttribute('aria-pressed')).toBe('false')
    expect(regularIds()).toEqual(['u3'])
    expect(errorToastStore.get().toast?.title).toBe('단골을 바꾸지 못했어요')
  })

  it('담는 중에 탭을 오가 버튼이 새로 그려져도 응답 전에는 빼기를 보내지 않음 (PR #170 Codex 리뷰)', async () => {
    let done!: () => void
    api.addRegular.mockImplementation(() => new Promise((r) => { done = () => r({ isRegular: true }) }))
    mount({ here: yerin })
    fireEvent.click(screen.getByRole('button', { name: '단골 땅굴에 추가' }))
    expect(await screen.findByRole('button', { name: '단골 땅굴에서 빼기' })).toBeTruthy()
    // 이웃 목록 탭 → 방노트 탭: 단골 버튼이 언마운트됐다 다시 그려짐
    fireEvent.click(tab('이웃 목록'))
    fireEvent.click(tab('방노트'))
    fireEvent.click(screen.getByRole('button', { name: '단골 땅굴에서 빼기' }))
    expect(api.removeRegular).not.toHaveBeenCalled()
    expect(toasts).toEqual(['단골 땅굴에 추가됐어요']) // 보내지 않은 요청의 토스트도 없음
    // 응답이 오면 다시 누를 수 있음
    await act(async () => { done() })
    await waitFor(() => expect(regularIds()).toEqual(['u7', 'u3']))
    fireEvent.click(screen.getByRole('button', { name: '단골 땅굴에서 빼기' }))
    await waitFor(() => expect(api.removeRegular).toHaveBeenCalledWith(17))
  })

  it('담는 중에는 단골 땅굴 목록의 해제 · 방문자 뷰의 단골 버튼도 같은 땅굴엔 보내지 않음 (PR #170 Codex 재리뷰)', async () => {
    let done!: () => void
    api.addRegular.mockImplementation(() => new Promise((r) => { done = () => r({ isRegular: true }) }))
    const sent: boolean[] = []
    function Others() {
      const remove = useRemoveRegular()
      const visit = useVisitActions({ burrowId: '17', owner: yerin.user } as unknown as Pick<BurrowVM, 'burrowId' | 'owner'>)
      return h(Fragment, null,
        h('button', { type: 'button', onClick: () => sent.push(remove({ burrowId: '17', owner: yerin.user, since: 1 } as RegularVM)) }, '목록에서 해제'),
        h('button', { type: 'button', onClick: () => sent.push(visit.setRegular(false)) }, '방문자 뷰 단골'),
        h('button', { type: 'button', onClick: () => sent.push(remove({ burrowId: '13', owner: minho.user, since: 1 })) }, '다른 땅굴 해제'))
    }
    render(h(QueryClientProvider, { client: qc }, h(Fragment, null, h(Harness, { here: yerin }), h(Others))))
    fireEvent.click(screen.getByRole('button', { name: '단골 땅굴에 추가' }))
    await screen.findByRole('button', { name: '단골 땅굴에서 빼기' })
    fireEvent.click(screen.getByRole('button', { name: '목록에서 해제' }))
    fireEvent.click(screen.getByRole('button', { name: '방문자 뷰 단골' }))
    fireEvent.click(screen.getByRole('button', { name: '다른 땅굴 해제' })) // 다른 땅굴은 막지 않음
    expect(sent).toEqual([false, false, true])
    await waitFor(() => expect(api.removeRegular).toHaveBeenCalledTimes(1))
    expect(api.removeRegular).toHaveBeenCalledWith(13)
    expect(regularIds()).toEqual(['u7']) // 유예린은 그대로 단골 (해제가 앞지르지 않음)
    await act(async () => { done() })
    // 응답 뒤에는 다시 해제할 수 있음
    await waitFor(() => { fireEvent.click(screen.getByRole('button', { name: '목록에서 해제' })); expect(sent.at(-1)).toBe(true) })
    await waitFor(() => expect(api.removeRegular).toHaveBeenCalledWith(17))
  })

  it('이미 단골이면 ★로 시작, 내 땅굴 · 빈 들판엔 버튼 없음', () => {
    const { unmount } = mount({ here: minho })
    expect(screen.getByRole('button', { name: '단골 땅굴에서 빼기' }).getAttribute('aria-pressed')).toBe('true')
    unmount()
    mount({ here: me })
    expect(screen.queryByRole('button', { name: /단골 땅굴/ })).toBeNull()
  })
})

describe('4 이웃 목록 탭', () => {
  it('필터 숫자 · 단골로 거르기 · 내 땅굴은 목록에 없음 · 지금 자리 강조', () => {
    mount({ here: yerin, tab: 'neighbors' })
    const list = screen.getByRole('list', { name: '이웃 땅굴 목록' })
    const rows = () => [...list.querySelectorAll('li')].map((li) => li.querySelector('button')?.textContent)
    expect(rows()).toEqual(['김민호 (단골)', '유예린']) // 자리 순, 단골은 별(읽기: "단골")
    expect(list.querySelector('li[aria-current="location"]')?.textContent).toContain('유예린')
    expect(list.textContent).toContain('7번 자리 · 같은 관심사 1개')
    const chips = screen.getByRole('group', { name: '이웃 거르기' })
    expect([...chips.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['모두', '단골1', '겹치는 관심사1'])
    fireEvent.click(screen.getByRole('button', { name: '단골1' }))
    expect(screen.getByRole('button', { name: '단골1' }).getAttribute('aria-pressed')).toBe('true')
    expect(rows()).toEqual(['김민호 (단골)'])
  })

  it('[이동] · 이름 = 그 자리로 + 방노트 탭', () => {
    mount({ here: yerin, tab: 'neighbors' })
    fireEvent.click(screen.getByRole('button', { name: '김민호님 땅굴로 이동' }))
    expect(gone).toEqual([3])
    expect(tab('방노트').getAttribute('aria-selected')).toBe('true')
    fireEvent.click(tab('이웃 목록'))
    fireEvent.click(screen.getByRole('button', { name: '유예린' }))
    expect(gone).toEqual([3, 7])
    expect(tab('방노트').getAttribute('aria-selected')).toBe('true')
  })

  it('필터는 다시 그려도(보기를 바꿔도) 유지', () => {
    const { unmount } = mount({ here: yerin, tab: 'neighbors' })
    fireEvent.click(screen.getByRole('button', { name: '겹치는 관심사1' }))
    unmount()
    mount({ here: yerin, tab: 'neighbors' })
    expect(screen.getByRole('button', { name: '겹치는 관심사1' }).getAttribute('aria-pressed')).toBe('true')
    expect(sessionStorage.getItem('digul.neighborFilter')).toBe('shared')
  })

  it('단골을 담으면 필터 숫자도 바로 바뀜', async () => {
    mount({ here: yerin })
    fireEvent.click(screen.getByRole('button', { name: '단골 땅굴에 추가' }))
    fireEvent.click(tab('이웃 목록'))
    expect(await screen.findByRole('button', { name: '단골2' })).toBeTruthy()
  })
})

describe('5 화면 연결 · 작은 지도', () => {
  const explore = read('screens/burrow/ExploreBurrow.tsx')
  const map = read('screens/burrow/explore-designs/ExploreMap.tsx')
  const mini = read('screens/burrow/Minimap.tsx')

  it('두 보기 모두 같은 탭 패널 (ExploreNote + useExploreNotePanel), 토스트 연결', () => {
    expect(explore).toMatch(/useExploreNotePanel\(params\.get\('panel'\) !== 'closed'/)
    expect(map).toMatch(/useExploreNotePanel\(base\.params\.get\('panel'\) !== 'closed'/)
    expect(explore).toMatch(/<ExploreNote panel=\{note\}[^>]*onToast=\{setToast\}/)
    expect(map).toMatch(/<ExploreNote panel=\{note\}[^>]*onToast=\{base\.setToast\}/)
  })

  it('마을지도 위 필터 바는 이웃 목록과 같은 필터 값', () => {
    expect(map).toContain('const [filter, setFilter] = useNeighborFilter()')
    expect(map).not.toMatch(/useState<Filter>/)
  })

  it('작은 지도 펼치기 = 마을지도로 보기, 지도 팝업 · ?map=big 없음', () => {
    expect(explore).toContain("onExpand={() => view.pick('b')}")
    expect(mini).toContain('aria-label="마을지도로 보기" title="마을지도로 보기"')
    expect(mini).not.toMatch(/VillageModal|map=big|크게 보기|<Modal\b/)
    expect(read('screens/ScreenIndex.tsx')).not.toContain('map=big')
    expect(read('screens/burrow/Minimap.module.css')).not.toMatch(/\.bigGrid|\.bigLegend|\.modal\b/)
  })

  it('마을지도에는 작은 지도가 없음', () => {
    expect(map).not.toMatch(/<Minimap\b/)
  })

  it('단골 별 노랑은 토큰 (기존 #f6c443)', () => {
    expect(read('styles/tokens.css')).toContain('--regular-star: #f6c443;')
    for (const f of ['screens/burrow/Minimap.tsx', 'screens/burrow/Minimap.module.css', 'screens/burrow/explore-designs/map.module.css', 'screens/burrow/ExploreNote.module.css']) {
      expect(read(f)).not.toMatch(/#f6c443|#e9b021|#f2b92c/i)
    }
    expect(read('screens/burrow/ExploreNote.module.css')).toMatch(/\.tab \{[^}]*writing-mode: vertical-rl; text-orientation: upright;/)
  })

  it('이웃 목록의 단골 별은 노란 채운 별 (글자 ☆ 아님, 토큰 색)', () => {
    mount({ here: yerin, tab: 'neighbors' })
    const btn = screen.getByText('김민호').closest('button')!
    const star = btn.querySelector('svg')
    expect(star).not.toBeNull()
    expect(Number(star!.getAttribute('width'))).toBeGreaterThanOrEqual(14)
    expect(star!.querySelector('path')!.getAttribute('class')).toMatch(/starFill/)
    expect(btn.textContent).not.toContain('☆')
    expect(read('screens/burrow/ExploreNote.module.css')).toMatch(/\.starFill \{ fill: var\(--regular-star\);/)
  })

  it('단골 버튼을 눌러도 자기소개 박스엔 테두리 없음: 박스 테두리는 글 쓰는 칸 초점에만, 버튼은 :focus-visible 링', () => {
    const css = read('screens/burrow/Burrow.module.css')
    expect(css).not.toMatch(/\.introBox:focus-within/)
    expect(css).toContain('.introBox:has(.introText:focus)')
    expect(read('screens/burrow/ExploreNote.module.css')).toMatch(/\.regOff:focus-visible, \.regOn:focus-visible \{ outline/)
  })

  it('조작 안내 바가 보이면 토스트는 그 위로 (두 보기 모두)', async () => {
    const { toastBottom } = await import('../screens/burrow/ExploreControls')
    const hint = (open: boolean) => ({ open }) as Parameters<typeof toastBottom>[0]
    expect(toastBottom(hint(true))).toBe(132)
    expect(toastBottom(hint(false))).toBeUndefined()
    expect(explore).toContain("<Toast open={!!toast} onClose={() => setToast(null)} title={toast ?? ''} bottom={toastBottom(hint)} />")
    expect(map).toContain('<ExploreOverlays base={base} hint={hint} />')
    expect(read('screens/burrow/explore-designs/common.tsx')).toContain('bottom={hint && toastBottom(hint)}')
    const { Toast } = await import('../components/Feedback')
    const { unmount } = render(h(Toast, { open: true, title: '단골 땅굴에 추가됐어요', onClose: () => {}, bottom: 132 }))
    expect((screen.getByRole('status') as HTMLElement).style.bottom).toBe('132px')
    unmount()
    render(h(Toast, { open: true, title: '기본 자리', onClose: () => {} }))
    expect((screen.getByRole('status') as HTMLElement).style.bottom).toBe('')
  })
})
