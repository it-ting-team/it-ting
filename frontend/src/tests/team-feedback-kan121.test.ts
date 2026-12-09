/**
 * 팀 피드백 (2026-12-09 밤, KAN-121)
 * 1 방노트 버튼 오른쪽 두더지 아이콘 뺌 (내 땅굴 · 남의 땅굴 · 탐색)
 * 2 온보딩 자기소개 · 땅굴 미리보기의 2D 두더지 → 기본 프로필 두더지(Avatar circle = mole-face)
 * 5 게시판 "내 활동" 위 두더지 안내 박스 뺌
 * 6 화면 제목 = 나무 팻말(PageSign: 나무 판 그림 + 글자)
 * (4 땅굴 이펙트 고정값은 room-effects-fixed · interest-fx 테스트, 3 숨쉬기는 engine-rest-fps 테스트)
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement as h, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from './memoryRouter'

vi.mock('../components/RoomView', () => ({ default: () => null }))
afterEach(cleanup)
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); sessionStorage.setItem('digul.api.knobs', 'fast'); vi.resetModules() })

function mount(node: ReactNode, url = '/', params: Record<string, string> = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(h(QueryClientProvider, { client: qc }, h(MemoryRouter, { initialEntries: [url], params }, node)))
}

describe('1 방노트 버튼에 두더지 아이콘 없음', () => {
  it('내 땅굴: 접으면 생기는 "방노트" 버튼에 그림이 없다', async () => {
    const MyBurrow = (await import('../screens/burrow/MyBurrow')).default
    mount(h(MyBurrow), '/burrow')
    fireEvent.click(await screen.findByRole('button', { name: /접기/ }, { timeout: 4000 }))
    const btn = await screen.findByRole('button', { name: '방노트' })
    expect(btn.querySelector('img, [role="img"], span[aria-hidden]')).toBeNull()
  })
  it('남의 땅굴 · 탐색 (NotePanel 접힘)', async () => {
    const { NotePanel } = await import('../screens/burrow/RoomNote')
    const panel = { open: false, toggle: () => {}, foldBtn: { current: null }, openBtn: { current: null } } as never
    mount(h(NotePanel, { panel, title: '방노트', children: null }))
    const btn = screen.getByRole('button', { name: '방노트' })
    expect(btn.querySelector('img, [role="img"], span[aria-hidden]')).toBeNull()
  })
})

describe('2 온보딩 미리보기 카드의 두더지 = 기본 프로필 두더지', () => {
  for (const step of ['intro', 'preview']) {
    it(`/onboarding/${step}`, async () => {
      const Onboarding = (await import('../screens/onboarding/Onboarding')).default
      const { container } = mount(h(Onboarding), `/onboarding/${step}?demo`, { step })
      const top = await waitFor(() => {
        const el = container.querySelector('[class*="profileTop"]')
        if (!el) throw new Error('카드 없음')
        return el
      }, { timeout: 4000 })
      const face = top.firstElementChild!
      expect(face.querySelector('img')?.getAttribute('src')).toMatch(/mole-face/)
      expect(container.querySelector('[aria-label="두더지 미리 보기"]')).toBeNull()
    })
  }
})

describe('5 · 6 게시판', () => {
  it('두더지 안내 박스가 없고, 제목은 나무 팻말', async () => {
    const { BoardList } = await import('../screens/board/Board')
    const { container } = mount(h(BoardList), '/board')
    await screen.findByRole('region', { name: '내 활동' }, { timeout: 4000 })
    expect(screen.queryByRole('region', { name: '커뮤니티 이용 안내' })).toBeNull()
    expect(container.textContent).not.toContain('모임에서 있었던 일')
    const title = screen.getByRole('heading', { level: 1, name: '게시판' })
    expect(title.className).toContain('page-sign')
    expect(title.querySelector('img')?.getAttribute('src')).toMatch(/wood-sign/)
  })
})

describe('6 나무 팻말', () => {
  it('PageSign: h1 안에 나무 판 그림(화면 읽기에서 뺌) + 글자', async () => {
    const PageSign = (await import('../components/PageSign')).default
    render(h(PageSign, { className: 'x', children: '채팅' }))
    const title = screen.getByRole('heading', { level: 1, name: '채팅' })
    expect(title.className).toBe('page-sign x')
    const img = title.querySelector('img')!
    expect(img.getAttribute('src')).toMatch(/wood-sign/)
    expect(img.getAttribute('alt')).toBe('')
  })
  it('알림 제목도 나무 팻말', async () => {
    const Notifications = (await import('../screens/notifications/Notifications')).default
    mount(h(Notifications), '/notifications')
    const title = await screen.findByRole('heading', { level: 1, name: '알림' })
    expect(title.className).toContain('page-sign')
  })
})
