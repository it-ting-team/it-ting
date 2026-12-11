/**
 * 이웃 필터를 화면에서 (KAN-147, 목 서버): 마을지도 위 필터 바와 이웃 목록 탭의 필터가 같은 값,
 * 마을 탐험 ↔ 마을지도를 오가도 유지(이 탭의 sessionStorage), 마을지도에는 작은 지도가 없음
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { createElement as h, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from './memoryRouter'

vi.mock('../three/HoleFieldCanvas', () => ({ default: () => null }))
vi.mock('../components/RoomView', () => ({ default: () => null }))
beforeAll(() => {
  window.history.replaceState(null, '', '/?api=fast') // 목 서버 지연 없이
  // 마을지도가 창 크기를 지켜봄 (jsdom 에는 없음)
  if (!('ResizeObserver' in window)) {
    (window as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  }
})
afterEach(cleanup)
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); sessionStorage.setItem('digul.api.knobs', 'fast'); sessionStorage.setItem('digul.auth', 'member'); vi.resetModules() })

function mount(node: ReactNode, url: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(h(QueryClientProvider, { client: qc }, h(MemoryRouter, { initialEntries: [url] }, node)))
}
const chip = (group: HTMLElement, name: RegExp) => within(group).getByRole('button', { name })

describe('마을지도: 위 필터 바 = 이웃 목록 필터', () => {
  it('한쪽에서 바꾸면 다른 쪽과 지도 강조가 같이 바뀜, 작은 지도는 없음', async () => {
    const ExploreDesigns = (await import('../screens/burrow/explore-designs/ExploreDesigns')).default
    const { container } = mount(h(ExploreDesigns), '/burrow/explore?design=b&tab=neighbors')
    const bar = await screen.findByRole('group', { name: '강조해서 보기' }, { timeout: 8000 })
    const list = screen.getByRole('group', { name: '이웃 거르기' })
    expect(chip(bar, /^모두$/).getAttribute('aria-pressed')).toBe('true')
    expect(chip(list, /^모두$/).getAttribute('aria-pressed')).toBe('true')
    // 같은 숫자
    expect(chip(bar, /^단골/).textContent).toBe(chip(list, /^단골/).textContent)
    expect(chip(bar, /^겹치는 관심사/).textContent).toBe(chip(list, /^겹치는 관심사/).textContent)

    fireEvent.click(chip(bar, /^겹치는 관심사/))
    expect(chip(list, /^겹치는 관심사/).getAttribute('aria-pressed')).toBe('true')
    expect(container.querySelector('[data-filter="shared"]')).not.toBeNull()

    fireEvent.click(chip(list, /^모두$/))
    expect(chip(bar, /^모두$/).getAttribute('aria-pressed')).toBe('true')
    expect(container.querySelector('[data-filter="all"]')).not.toBeNull()

    expect(screen.queryByRole('region', { name: /미니맵/ })).toBeNull()
    expect(screen.queryByRole('button', { name: '마을 지도 펼치기' })).toBeNull()
  }, 15000)
})

describe('보기를 바꿔도 필터 유지', () => {
  it('마을지도에서 고른 필터가 마을 탐험의 이웃 목록에도 (같은 탭 안)', async () => {
    const ExploreDesigns = (await import('../screens/burrow/explore-designs/ExploreDesigns')).default
    const first = mount(h(ExploreDesigns), '/burrow/explore?design=b')
    const bar = await screen.findByRole('group', { name: '강조해서 보기' }, { timeout: 8000 })
    fireEvent.click(chip(bar, /^단골/))
    first.unmount()

    mount(h(ExploreDesigns), '/burrow/explore?design=a&tab=neighbors')
    const list = await screen.findByRole('group', { name: '이웃 거르기' }, { timeout: 8000 })
    expect(chip(list, /^단골/).getAttribute('aria-pressed')).toBe('true')
    // 마을 탐험에는 위 필터 바가 없음 (목록만 거름)
    expect(screen.queryByRole('group', { name: '강조해서 보기' })).toBeNull()
  }, 15000)
})
