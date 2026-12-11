/**
 * 탐색 화면 조작 정리 (KAN-140, 예진 2026-12-11, 명세 05 탐색 7)
 * 1. 위쪽 "마을 탐험 · 마을지도" 토글 = 아래 "내 땅굴 · 탐색"과 같은 모양 (SegmentToggle, RoomModeToggle.module.css 의 bar · seg · on)
 * 2. 아래 안내 바: 오른쪽 끝 × ("안내 닫기"). 보기마다 처음 3번 들어올 때만 저절로 보이고, × 를 누르면 그 뒤로는 안 보임 (localStorage)
 * 3. 오른쪽 아래 동그란 [?] ("조작 안내 보기"): 누르면 안내 바가 다시 보임
 * 4. 마을지도 확대 = 마을 탐험과 같은 세로 알약 (+ · 단계 점 · −). "전체"는 알약의 멀리 단계로, 순서는 알약 → 나 → ?
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { createElement as h, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import fs from 'node:fs'
import path from 'node:path'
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
afterEach(() => { cleanup(); vi.restoreAllMocks() })
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); sessionStorage.setItem('digul.api.knobs', 'fast'); sessionStorage.setItem('digul.auth', 'member'); vi.resetModules() })

function mount(node: ReactNode, url: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(h(QueryClientProvider, { client: qc }, h(MemoryRouter, { initialEntries: [url] }, node)))
}
const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8')

describe('안내 바 보이기 규칙 (useExploreHint)', () => {
  it('보기마다 처음 3번 들어올 때만 저절로 보이고 4번째부터는 숨김', async () => {
    const { useExploreHint, HINT_AUTO_VISITS } = await import('../screens/burrow/ExploreControls')
    expect(HINT_AUTO_VISITS).toBe(3)
    const opens: boolean[] = []
    for (let i = 0; i < 4; i++) {
      const r = renderHook(() => useExploreHint('a'))
      opens.push(r.result.current.open)
      r.unmount()
    }
    expect(opens).toEqual([true, true, true, false])
    expect(JSON.parse(localStorage.getItem('digul.exploreHint.a')!)).toEqual({ seen: 4, closed: false })
    // 다른 보기는 따로 셈
    expect(renderHook(() => useExploreHint('b')).result.current.open).toBe(true)
  })

  it('× 로 닫으면 기억해서 다음 방문에도 숨김, [?] 로는 다시 보임', async () => {
    const { useExploreHint } = await import('../screens/burrow/ExploreControls')
    const r = renderHook(() => useExploreHint('b'))
    expect(r.result.current.open).toBe(true)
    act(() => r.result.current.close())
    expect(r.result.current.open).toBe(false)
    expect(JSON.parse(localStorage.getItem('digul.exploreHint.b')!).closed).toBe(true)
    act(() => r.result.current.show())
    expect(r.result.current.open).toBe(true)
    r.unmount()
    const again = renderHook(() => useExploreHint('b'))
    expect(again.result.current.open).toBe(false)
    act(() => again.result.current.show())
    expect(again.result.current.open).toBe(true)
  })

  it('같은 화면에서 다시 그려져도(보기 왕복) 한 번만 셈', async () => {
    const { useExploreHint } = await import('../screens/burrow/ExploreControls')
    const r = renderHook(({ v }) => useExploreHint(v), { initialProps: { v: 'a' } })
    r.rerender({ v: 'b' }); r.rerender({ v: 'a' }); r.rerender({ v: 'b' })
    expect(JSON.parse(localStorage.getItem('digul.exploreHint.a')!).seen).toBe(1)
    expect(JSON.parse(localStorage.getItem('digul.exploreHint.b')!).seen).toBe(1)
  })

  it('localStorage 가 막혀도 에러 없이 보이고 × 로 닫힘', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    const { useExploreHint } = await import('../screens/burrow/ExploreControls')
    const r = renderHook(() => useExploreHint('a'))
    expect(r.result.current.open).toBe(true)
    act(() => r.result.current.close())
    expect(r.result.current.open).toBe(false)
  })
})

describe('마을 탐험 화면', () => {
  it('위 토글은 아래 "내 땅굴 · 탐색"과 같은 모양, 안내 바 × · [?]', async () => {
    const ExploreDesigns = (await import('../screens/burrow/explore-designs/ExploreDesigns')).default
    const { container } = mount(h(ExploreDesigns), '/burrow/explore')
    const views = await screen.findByRole('navigation', { name: '탐색 보기 방식' }, { timeout: 8000 })
    const mode = await screen.findByRole('navigation', { name: '땅굴 보기 방식' })
    // 같은 바탕 · 칸 클래스
    const barClass = (el: Element) => el.className.split(' ')[0]
    expect(barClass(views)).toBe(barClass(mode))
    const on = screen.getByRole('button', { name: '마을 탐험' })
    expect(on.getAttribute('aria-pressed')).toBe('true')
    const activeLink = mode.querySelector('a[aria-current="page"]')!
    expect(on.className).toBe(activeLink.className)
    expect(screen.getByRole('button', { name: '마을지도' }).className).toBe(mode.querySelector('a:not([aria-current])')!.className)

    // 처음 방문: 안내 바가 보이고 × 로 닫힘
    expect(await screen.findByText(/옆 구멍으로/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '안내 닫기' }))
    expect(screen.queryByText(/옆 구멍으로/)).toBeNull()
    // [?] 로 다시
    fireEvent.click(screen.getByRole('button', { name: '조작 안내 보기' }))
    expect(screen.getByText(/옆 구멍으로/)).toBeTruthy()
    expect(container.querySelector('[role="note"][aria-label="조작 안내"]')).not.toBeNull()
  }, 15000)

  it('네 번째 방문에는 안내 바가 저절로 뜨지 않음', async () => {
    localStorage.setItem('digul.exploreHint.a', JSON.stringify({ seen: 3, closed: false }))
    const ExploreDesigns = (await import('../screens/burrow/explore-designs/ExploreDesigns')).default
    mount(h(ExploreDesigns), '/burrow/explore')
    await screen.findByRole('button', { name: '조작 안내 보기' }, { timeout: 8000 })
    expect(screen.queryByText(/옆 구멍으로/)).toBeNull()
  }, 15000)
})

describe('마을지도 화면', () => {
  it('알약(+ · 가까이/중간/멀리 · −) → 나 → ? 순서, "전체" 버튼 없음, 안내 바 ×', async () => {
    const ExploreDesigns = (await import('../screens/burrow/explore-designs/ExploreDesigns')).default
    const { container } = mount(h(ExploreDesigns), '/burrow/explore?design=b')
    const pill = await screen.findByRole('group', { name: '지도 보기 거리' }, { timeout: 8000 })
    const names = Array.from(pill.querySelectorAll('button')).map((b) => b.getAttribute('aria-label'))
    expect(names).toEqual(['가까이 보기 (+ 키)', '가까이 보기', '중간 보기', '멀리 (전체) 보기', '멀리 보기 (− 키)'])
    // 처음은 중간 단계
    expect(screen.getByRole('button', { name: '중간 보기' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.queryByRole('button', { name: '켜진 구역 전체 보기' })).toBeNull()
    expect(screen.queryByText('전체')).toBeNull()
    // 세로 줄: 알약 → 나 → ?
    const column = pill.parentElement!
    const kids = Array.from(column.children)
    expect(kids[0]).toBe(pill)
    expect(kids[1].getAttribute('aria-label')).toBe('내 두더지 보기')
    expect(kids[2].getAttribute('aria-label')).toBe('조작 안내 보기')
    // 마을 탐험과 같은 알약 모양 (같은 CSS)
    expect(read('screens/burrow/explore-designs/ExploreMap.tsx')).toContain("from '../ExploreControls'")

    expect(await screen.findByText(/옆 땅굴로/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '안내 닫기' }))
    expect(screen.queryByText(/옆 땅굴로/)).toBeNull()
    expect(JSON.parse(localStorage.getItem('digul.exploreHint.b')!).closed).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: '조작 안내 보기' }))
    expect(screen.getByText(/옆 땅굴로/)).toBeTruthy()
    expect(container.querySelector('[role="note"]')!.closest('[data-ui]')).not.toBeNull() // 안내 바 위를 눌러도 지도가 끌리지 않음
  }, 15000)

  it('필터 바는 위 토글 아래로 띄움, 휠 · +/− · 0 키는 그대로', () => {
    const css = read('screens/burrow/explore-designs/map.module.css')
    const toggle = read('screens/burrow/explore-designs/designs.module.css')
    const top = Number(/\.viewToggle \{[^}]*top: (\d+)px/.exec(toggle)![1])
    const filterTop = Number(/\.filters \{[^}]*top: (\d+)px/.exec(css)![1])
    expect(filterTop).toBeGreaterThanOrEqual(top + 42 + 8) // 토글 높이 42 + 8px 넘게 띄움
    const map = read('screens/burrow/explore-designs/ExploreMap.tsx')
    expect(map).toMatch(/e\.key === '\+'[^\n]*animateCam\(zoomBy\(1\.35\), 220\)/)
    expect(map).toMatch(/e\.key === '-'[^\n]*animateCam\(zoomBy\(1 \/ 1\.35\), 220\)/)
    expect(map).toMatch(/e\.key === '0'[^\n]*goLevel\('far'\)/)
    expect(map).toContain('Math.exp(-e.deltaY * 0.0016)')
  })
})
