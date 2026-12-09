/**
 * 사진을 안 올린 내 프로필 (KAN-120, 테스트 서버 제보 2026-12-09): 내 정보 카드 · 내 정보 수정의 64px 프로필이
 * 빈 베이지 동그라미(Avatar empty = 탈퇴한 사람 표시)로 나왔다. 방노트(RoomNote)처럼 베이지 원 + 두더지(Avatar circle)로.
 * 사진이 있으면 사진. 내 정보 수정의 질문 말풍선 옆 작은 동그라미(묻는 쪽 표시, Figma 932:8438)는 프로필이 아니라 그대로.
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { createElement as h } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from './memoryRouter'

// 3D 방은 jsdom 에서 못 그리니 빈 것으로
vi.mock('../components/RoomView', () => ({ default: () => null }))
afterEach(cleanup)
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); sessionStorage.setItem('digul.api.knobs', 'fast'); vi.resetModules() })

/** 패널 맨 위 프로필 자리(.profile 의 첫 칸) */
async function profileOf(url: string, panel: '내 정보' | '내 정보 수정', photo?: string) {
  if (photo) (await import('../data/myBurrow')).setMyPhoto({ id: 'p1', url: photo })
  const MyBurrow = (await import('../screens/burrow/MyBurrow')).default
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const { container } = render(h(QueryClientProvider, { client: qc }, h(MemoryRouter, { initialEntries: [url] }, h(MyBurrow))))
  const aside = await waitFor(() => {
    const a = container.querySelector(`aside[aria-label="${panel}"]`)
    if (!a) throw new Error('패널 없음')
    return a
  }, { timeout: 4000 })
  return aside.querySelector('[class*="profile"]')!.firstElementChild as HTMLElement
}

const moleIn = (el: HTMLElement) => el.querySelector('img')?.getAttribute('src') ?? ''

describe('사진을 안 올린 내 프로필 = 베이지 원 + 두더지', () => {
  it('내 정보 카드', async () => {
    const ava = await profileOf('/burrow', '내 정보')
    expect(moleIn(ava)).toMatch(/mole-face/)
  })
  it('내 정보 수정', async () => {
    const ava = await profileOf('/burrow?mode=edit', '내 정보 수정')
    expect(moleIn(ava)).toMatch(/mole-face/)
  })
  it('사진이 있으면 두 곳 모두 사진', async () => {
    expect((await profileOf('/burrow', '내 정보', 'blob:photo-1')).getAttribute('src')).toBe('blob:photo-1')
    cleanup()
    expect((await profileOf('/burrow?mode=edit', '내 정보 수정', 'blob:photo-1')).getAttribute('src')).toBe('blob:photo-1')
  })
})
