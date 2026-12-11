/**
 * 읽는 글자 굵기 · 모임 찜 하트 (KAN-143, 예진 2026-12-11)
 * 1. 읽는 글자(인기 글 제목, 모임 신청 패널 문장, 채팅 목록 미리보기, 말풍선, 시스템 안내, 함께 이야기할 관심사)는
 *    tokens.css 의 --fw-body-strong(500). 시간 · 보조 글자 · placeholder 는 그대로
 * 2. 찜 하트: 찜하면 안쪽까지 채움, 안 하면 빈 하트. 바뀔 때만 짧게 커졌다 돌아오고 줄이기 설정이면 움직이지 않음. 상태는 aria-pressed
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement as h, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import fs from 'node:fs'
import path from 'node:path'
import { MemoryRouter } from './memoryRouter'
import WishHeart from '../components/WishHeart'

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8')
/** CSS 에서 선택자 한 줄(규칙)의 본문 */
const rule = (css: string, selector: string) => {
  const m = new RegExp(`^${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[ ,][^{]*\\{[^}]*\\}`, 'm').exec(css)
  return m?.[0] ?? ''
}
const STRONG = 'font-weight: var(--fw-body-strong)'

describe('읽는 글자 굵기 토큰', () => {
  it('tokens.css 에 --fw-body-strong: 500', () => {
    expect(read('styles/tokens.css')).toMatch(/--fw-body-strong:\s*500;/)
  })

  it.each([
    ['screens/board/Board.module.css', '.hot a', '이번 주 인기 글 제목'],
    ['screens/meetups/Meetups.module.css', '.seatsNote', 'N명 참여 중 · 신청하면 N번째 두더지가 돼요'],
    ['screens/meetups/Meetups.module.css', '.overlap', '나와 관심사가 겹치는 두더지'],
    ['screens/meetups/Meetups.module.css', '.actText', '신청하면 주최자가 확인한 뒤…'],
    ['screens/chat/Chat.module.css', '.convSub span', '채팅 목록 마지막 메시지 미리보기'],
    ['screens/chat/Chat.module.css', '.bubble', '말풍선'],
    ['screens/chat/Chat.module.css', '.system', '대화 요청을 수락했어요 같은 시스템 안내'],
    ['screens/chat/Chat.module.css', '.topics', '함께 이야기할 관심사'],
  ])('%s %s (%s) 는 토큰 굵기', (file, selector) => {
    expect(rule(read(file), selector)).toContain(STRONG)
  })

  it('시간 · 빈자리 같은 보조 글자는 그대로', () => {
    const chat = read('screens/chat/Chat.module.css')
    expect(rule(chat, '.convTop time')).toMatch(/color: var\(--ink-400\)/)
    expect(rule(chat, '.convTop time')).not.toContain('font-weight')
    expect(rule(chat, '.msgRow time')).toMatch(/color: var\(--ink-400\)/) // 말풍선 옆 시간: 규칙이 있고
    expect(rule(chat, '.msgRow time')).not.toContain('font-weight') // 굵기는 그대로
    expect(rule(read('screens/meetups/Meetups.module.css'), '.seatsNote span')).not.toContain('font-weight')
    // placeholder 규칙에는 토큰을 쓰지 않음
    for (const f of ['screens/chat/Chat.module.css', 'screens/meetups/Meetups.module.css', 'screens/board/Board.module.css']) {
      expect(read(f).split('\n').filter((l) => l.includes('placeholder') && l.includes('--fw-body-strong'))).toEqual([])
    }
  })
})

describe('찜 하트 (WishHeart)', () => {
  afterEach(cleanup)

  it('찜 안 함 = 빈 하트, 찜함 = 안쪽까지 채움(버튼 글자색)', () => {
    const { container, rerender } = render(h(WishHeart, { on: false }))
    const svg = () => container.querySelector('svg')!
    expect(svg().getAttribute('fill')).toBe('none')
    expect(svg().getAttribute('stroke')).toBe('currentColor')
    rerender(h(WishHeart, { on: true }))
    expect(svg().getAttribute('fill')).toBe('currentColor')
    expect(svg().getAttribute('aria-hidden')).toBe('true')
  })

  it('처음 그릴 때는 움직이지 않고, 상태가 바뀔 때마다 애니메이션을 처음부터', () => {
    const { container, rerender } = render(h(WishHeart, { on: true }))
    const svg = () => container.querySelector('svg')!
    expect(svg().getAttribute('class')).not.toMatch(/pop/)
    rerender(h(WishHeart, { on: false }))
    const first = svg()
    expect(first.getAttribute('class')).toMatch(/pop/)
    rerender(h(WishHeart, { on: true }))
    expect(svg()).not.toBe(first) // key 가 바뀌어 새로 그려짐 → 애니메이션 다시
    expect(svg().getAttribute('class')).toMatch(/pop/)
  })

  it('줄이기 설정이면 애니메이션 없음', () => {
    const css = read('components/WishHeart.module.css')
    expect(css).toMatch(/\.pop\s*\{\s*animation:\s*wishPop/)
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.pop\s*\{\s*animation:\s*none;/)
  })

  it('모임 카드의 찜 버튼도 같은 하트 + aria-pressed', async () => {
    const { default: MeetupCard } = await import('../components/MeetupCard')
    const { MEETUPS } = await import('../data/mock')
    const onToggle = vi.fn()
    const { rerender } = render(h(MemoryRouter, null, h(MeetupCard, { m: MEETUPS[0], wish: { on: false, onToggle } })))
    const btn = screen.getByRole('button', { name: '찜하기' })
    expect(btn.getAttribute('aria-pressed')).toBe('false')
    expect(btn.querySelector('svg')!.getAttribute('fill')).toBe('none')
    fireEvent.click(btn)
    expect(onToggle).toHaveBeenCalledOnce()
    rerender(h(MemoryRouter, null, h(MeetupCard, { m: MEETUPS[0], wish: { on: true, onToggle } })))
    const on = screen.getByRole('button', { name: '찜 해제' })
    expect(on.getAttribute('aria-pressed')).toBe('true')
    expect(on.querySelector('svg')!.getAttribute('fill')).toBe('currentColor')
  })
})

describe('모임 상세 찜 버튼', () => {
  beforeAll(() => { window.history.replaceState(null, '', '/?api=fast') })
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); sessionStorage.setItem('digul.api.knobs', 'fast'); sessionStorage.setItem('digul.auth', 'member'); vi.resetModules() })
  afterEach(cleanup)

  function mount(node: ReactNode, id: string) {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return render(h(QueryClientProvider, { client: qc }, h(MemoryRouter, { initialEntries: [`/meetups/${id}`], params: { id } }, node)))
  }

  it('누르면 aria-pressed true · 하트 채움, 다시 누르면 빈 하트', async () => {
    const { default: MeetupDetail } = await import('../screens/meetups/MeetupDetail')
    mount(h(MeetupDetail), 'm9')
    const btn = await screen.findByRole('button', { name: '찜하기' }, { timeout: 4000 })
    expect(btn.getAttribute('aria-pressed')).toBe('false')
    expect(btn.querySelector('svg')!.getAttribute('fill')).toBe('none')
    fireEvent.click(btn)
    await vi.waitFor(() => expect(btn.getAttribute('aria-pressed')).toBe('true'))
    expect(btn.querySelector('svg')!.getAttribute('fill')).toBe('currentColor')
    expect(btn.querySelector('svg')!.getAttribute('class')).toMatch(/pop/)
    await vi.waitFor(() => expect((btn as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(btn)
    await vi.waitFor(() => expect(btn.getAttribute('aria-pressed')).toBe('false'))
    expect(btn.querySelector('svg')!.getAttribute('fill')).toBe('none')
  })
})
