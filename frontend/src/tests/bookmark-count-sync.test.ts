/**
 * 저장 · 좋아요 취소가 성공하면 먼저 ±1 한 수를 서버가 준 bookmarkCount · likeCount 로 맞추는지 (PR #123 Codex 리뷰 P1).
 * 글을 불러온 뒤 다른 사람이 저장했으면, 서버는 최신 수를 주는데 화면은 옛 수 + 1 에 머물렀다
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createElement as h, type ReactNode } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { communityApi } from '../api/community/api'
import { communityKeys, useBookmark, useUnlikeFromList } from '../api/community/queries'

afterEach(() => { vi.restoreAllMocks() })

describe('useBookmark 성공', () => {
  it('상세 · 목록 캐시의 저장 수를 서버 응답으로 맞춤', async () => {
    vi.spyOn(communityApi, 'setBookmark').mockResolvedValue({ isBookmarked: true, bookmarkCount: 5 })
    const qc = new QueryClient({ defaultOptions: { mutations: { retry: false }, queries: { retry: false } } })
    const listKey = [...communityKeys.lists, { page: 1 }]
    qc.setQueryData(communityKeys.detail('p1'), { id: 'p1', bookmarked: false, saves: 2 })
    qc.setQueryData(listKey, { items: [{ id: 'p1', bookmarked: false, saves: 2 }, { id: 'p2', bookmarked: false, saves: 7 }] })
    const wrapper = ({ children }: { children: ReactNode }) => h(QueryClientProvider, { client: qc }, children)
    const { result } = renderHook(() => useBookmark(), { wrapper })

    act(() => { result.current('p1', true) })

    await waitFor(() => expect(qc.getQueryData<{ saves: number }>(communityKeys.detail('p1'))?.saves).toBe(5))
    expect(qc.getQueryData(communityKeys.detail('p1'))).toMatchObject({ bookmarked: true, saves: 5 })
    expect(qc.getQueryData(listKey)).toEqual({ items: [{ id: 'p1', bookmarked: true, saves: 5 }, { id: 'p2', bookmarked: false, saves: 7 }] })
  })
})

describe('useUnlikeFromList 성공', () => {
  it('상세 · 목록 캐시의 좋아요 수를 서버 응답으로 맞춤', async () => {
    vi.spyOn(communityApi, 'setLike').mockResolvedValue({ isLiked: false, likeCount: 4 })
    const qc = new QueryClient({ defaultOptions: { mutations: { retry: false }, queries: { retry: false } } })
    const listKey = [...communityKeys.lists, { page: 1 }]
    qc.setQueryData(communityKeys.detail('p1'), { id: 'p1', liked: true, likes: 2 })
    qc.setQueryData(listKey, { items: [{ id: 'p1', likes: 2 }] })
    const wrapper = ({ children }: { children: ReactNode }) => h(QueryClientProvider, { client: qc }, children)
    const { result } = renderHook(() => useUnlikeFromList(), { wrapper })

    act(() => { result.current('p1') })

    await waitFor(() => expect(qc.getQueryData<{ likes: number }>(communityKeys.detail('p1'))?.likes).toBe(4))
    expect(qc.getQueryData(communityKeys.detail('p1'))).toMatchObject({ liked: false, likes: 4 })
    expect(qc.getQueryData(listKey)).toEqual({ items: [{ id: 'p1', likes: 4 }] })
  })
})
