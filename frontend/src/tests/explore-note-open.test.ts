/**
 * 탐색(마을 탐험)과 남의 땅굴(방문자 뷰)에 들어오면 방노트가 펼친 채로 보인다 (2026-12-11 팀 요청, KAN-127, 명세 05 탐색 3 · 방문자 뷰 5)
 * 전에는 접힌 채 시작해 "방노트" 버튼만 보였다. ?panel=closed 면 접힌 채로 (마을지도와 같음)
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement as h, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from './memoryRouter'

vi.mock('../three/HoleFieldCanvas', () => ({ default: () => null }))
vi.mock('../components/RoomView', () => ({ default: () => null }))
beforeAll(() => { window.history.replaceState(null, '', '/?api=fast') }) // 목 서버 지연 없이
afterEach(cleanup)
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); sessionStorage.setItem('digul.api.knobs', 'fast'); sessionStorage.setItem('digul.auth', 'member'); vi.resetModules() }) // 로그인한 계정 (내 들판을 찾으려면 GET /me)

function mount(node: ReactNode, url: string, params: Record<string, string> = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(h(QueryClientProvider, { client: qc }, h(MemoryRouter, { initialEntries: [url], params }, node)))
}

describe('탐색 방노트 처음 상태', () => {
  it('들어오면 방노트가 펼쳐져 있고 "접기"로 접힌다', async () => {
    // /burrow/explore 라우트 (마을 탐험이 기본. 안내 바 상태는 라우트가 넘김, KAN-140)
    const ExploreDesigns = (await import('../screens/burrow/explore-designs/ExploreDesigns')).default
    const { container } = mount(h(ExploreDesigns), '/burrow/explore')
    const fold = await screen.findByRole('button', { name: /접기/ }, { timeout: 8000 })
    expect(container.querySelector('aside[aria-label="방노트"]')).not.toBeNull()
    expect(screen.queryByRole('button', { name: '방노트 이웃 목록' })).toBeNull()
    fireEvent.click(fold)
    expect(await screen.findByRole('button', { name: '방노트 이웃 목록' })).toBeTruthy()
    expect(container.querySelector('aside[aria-label="방노트"]')).toBeNull()
  }, 15000)
  it('?panel=closed 면 접힌 채 "방노트 | 이웃 목록" 버튼만 (KAN-147)', async () => {
    const ExploreDesigns = (await import('../screens/burrow/explore-designs/ExploreDesigns')).default
    const { container } = mount(h(ExploreDesigns), '/burrow/explore?panel=closed')
    expect(await screen.findByRole('button', { name: '방노트 이웃 목록' }, { timeout: 8000 })).toBeTruthy()
    expect(container.querySelector('aside[aria-label="방노트"]')).toBeNull()
  }, 15000)
})

describe('방문자 뷰 방노트 처음 상태', () => {
  it('남의 땅굴에 들어오면 방노트가 펼쳐져 있고 "접기"로 접힌다', async () => {
    const VisitBurrow = (await import('../screens/burrow/VisitBurrow')).default
    const { container } = mount(h(VisitBurrow), '/burrow/yerin', { userId: 'yerin' })
    const fold = await screen.findByRole('button', { name: /접기/ }, { timeout: 8000 })
    expect(container.querySelector('aside[aria-label="방노트"]')).not.toBeNull()
    expect(screen.queryByRole('button', { name: '방노트' })).toBeNull()
    fireEvent.click(fold)
    expect(await screen.findByRole('button', { name: '방노트' })).toBeTruthy()
    expect(container.querySelector('aside[aria-label="방노트"]')).toBeNull()
  }, 15000)
  it('?panel=closed 면 접힌 채 "방노트" 버튼만', async () => {
    const VisitBurrow = (await import('../screens/burrow/VisitBurrow')).default
    const { container } = mount(h(VisitBurrow), '/burrow/yerin?panel=closed', { userId: 'yerin' })
    expect(await screen.findByRole('button', { name: '방노트' }, { timeout: 8000 })).toBeTruthy()
    expect(container.querySelector('aside[aria-label="방노트"]')).toBeNull()
  }, 15000)
})
