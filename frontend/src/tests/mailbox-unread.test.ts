/**
 * 내 땅굴 우체통 (KAN-122, 명세 04 내 땅굴 8 · 05 방문자 뷰 6)
 * - 안 읽은 새 방명록 알림(GUESTBOOK_ENTRY_CREATED)이 있을 때만 켜짐. 글이 있어도 다 읽었으면 꺼짐
 * - 방명록을 열면 그 알림들을 읽음으로. 열려 있는 동안은 연 순간 모습 그대로, 닫으면 꺼짐(깃발 내리는 모션은 RoomView → setMailbox → setNew(false))
 * - 방에 있는 동안 새 글 알림(실시간 소식 NOTIFICATION_UNREAD_CHANGED)이 오면 새로고침 없이 켜짐
 * - 열려 있는 동안 온 새 글은 바로 읽음, 켜지 않음. 읽음이 실패하면 닫은 뒤 다시 켜짐
 * - 남의 땅굴에서는 켜지 않음
 */
import { createElement, type ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// 목 서버를 지연 없이 (api/config.ts 가 주소의 ?api= 를 읽음). 모듈을 불러오기 전에 둠
window.history.replaceState(null, '', '/?api=fast&rt=quiet')
const { useMailboxLight } = await import('../screens/burrow/useMailboxLight')
const { notificationsApi, notificationKeys, useReadGuestbookNotices } = await import('../api/notifications')
const { newSession } = await import('../api/queryClient')
const { pushMockNotification } = await import('../api/notifications/mock')
const { mockGuestbookActors } = await import('../api/explore/mock')
const { burrowKeys } = await import('../api/burrow')
const N = await import('../data/notifications')
const { startEventStream, stopEventStream } = await import('../realtime/events')

const BURROW = 'b-me'

function setup(open = false) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: qc }, children)
  const h = renderHook(({ open: o }: { open: boolean }) => useMailboxLight(o, BURROW), { wrapper, initialProps: { open } })
  const settled = () => waitFor(() => {
    const st = qc.getQueryState(notificationKeys.guestbookUnread())
    expect(st?.status).toBe('success')
    expect(st?.fetchStatus).toBe('idle')
  })
  return { qc, h, settled }
}
const unreadGuestbook = () => N.noticeStore.get().list.filter((n) => n.type === 'GUESTBOOK_ENTRY_CREATED' && n.readAt == null)

// 훅을 테스트마다 내림 (열린 채 남은 훅이 다음 테스트의 새 알림을 먼저 읽지 않게)
afterEach(() => { cleanup(); stopEventStream(); N.markAllNoticesRead() })

describe('내 땅굴 우체통: 읽음 전후', () => {
  it('안 읽은 새 방명록 알림이 있으면 켜짐 → 열면 읽음, 열려 있는 동안은 켜진 채 → 닫으면 꺼짐', async () => {
    N.markAllNoticesRead()
    pushMockNotification('GUESTBOOK_ENTRY_CREATED', { actorId: 'ha' })
    const { h, settled } = setup()
    await waitFor(() => expect(h.result.current).toBe(true))

    h.rerender({ open: true })
    await waitFor(() => expect(unreadGuestbook()).toHaveLength(0))
    await settled()
    expect(h.result.current).toBe(true) // 모달 뒤에서는 그대로

    h.rerender({ open: false })
    expect(h.result.current).toBe(false) // 닫으면 꺼짐 → 방이 보일 때 깃발이 내려감
    await settled()
    expect(h.result.current).toBe(false)
  })

  it('방명록 글이 있어도 알림을 다 읽었으면 꺼짐 (글 수가 아니라 안 읽은 알림이 기준)', async () => {
    N.markAllNoticesRead()
    const { h, settled } = setup()
    await settled()
    expect(h.result.current).toBe(false)
  })

  it('읽음은 방명록 알림만: 다른 갈래의 안 읽은 알림은 그대로', async () => {
    N.markAllNoticesRead()
    const other = pushMockNotification('POST_LIKED', { actorId: 'yerin', targetId: 'p6' })
    pushMockNotification('GUESTBOOK_ENTRY_CREATED', { actorId: 'ha' })
    const { h } = setup()
    await waitFor(() => expect(h.result.current).toBe(true))
    h.rerender({ open: true })
    await waitFor(() => expect(unreadGuestbook()).toHaveLength(0))
    if (other) expect(N.noticeStore.get().list.find((n) => n.id === other.id)?.readAt).toBeNull()
  })

  it('알림 "모두 읽음"으로도 꺼짐 (명세 04 내 땅굴 8)', async () => {
    N.markAllNoticesRead()
    pushMockNotification('GUESTBOOK_ENTRY_CREATED', { actorId: 'ha' })
    startEventStream()
    const { h } = setup()
    await waitFor(() => expect(h.result.current).toBe(true))
    await act(async () => { await notificationsApi.readAll() })
    await waitFor(() => expect(h.result.current).toBe(false))
  })

  it('읽음이 실패하면 알리지 않고, 닫은 뒤 다시 켜짐. 같은 열림 동안 되풀이해 요청하지 않음', async () => {
    N.markAllNoticesRead()
    pushMockNotification('GUESTBOOK_ENTRY_CREATED', { actorId: 'ha' })
    const read = vi.spyOn(notificationsApi, 'read').mockRejectedValue(new Error('500'))
    const { h, settled } = setup()
    await waitFor(() => expect(h.result.current).toBe(true))
    h.rerender({ open: true })
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1))
    await settled()
    expect(read).toHaveBeenCalledTimes(1)
    h.rerender({ open: false })
    await waitFor(() => expect(h.result.current).toBe(true))
  })
})

describe('내 땅굴 우체통: 실시간', () => {
  it('방에 있는 동안 새 방명록 알림이 오면 새로고침 없이 켜지고, 방명록 목록 · 글 수도 다시 받음', async () => {
    N.markAllNoticesRead()
    startEventStream()
    const { qc, h, settled } = setup()
    await settled()
    expect(h.result.current).toBe(false)
    const inv = vi.spyOn(qc, 'invalidateQueries')

    act(() => { mockGuestbookActors.write('yerin', '놀러 왔어요') })
    await waitFor(() => expect(h.result.current).toBe(true))
    await waitFor(() => {
      expect(inv).toHaveBeenCalledWith({ queryKey: burrowKeys.guestbook(BURROW) })
      expect(inv).toHaveBeenCalledWith({ queryKey: burrowKeys.mine })
    })
  })

  it('방명록이 열려 있는 동안 새 글 알림이 오면 바로 읽음, 우체통은 켜지지 않음', async () => {
    N.markAllNoticesRead()
    startEventStream()
    const { h, settled } = setup(true)
    await settled()
    act(() => { mockGuestbookActors.write('mingu', '안녕!') })
    await waitFor(() => expect(N.noticeStore.get().list[0]).toMatchObject({ type: 'GUESTBOOK_ENTRY_CREATED', actorId: 'mingu' }))
    await waitFor(() => expect(unreadGuestbook()).toHaveLength(0))
    await settled()
    expect(h.result.current).toBe(false)
    h.rerender({ open: false })
    expect(h.result.current).toBe(false)
  })
})

describe('읽음 뒤 알림 캐시 (PR #126 Codex 리뷰)', () => {
  const hookFor = () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: qc }, children)
    const h = renderHook(() => useReadGuestbookNotices(), { wrapper })
    return { qc, markRead: h.result.current }
  }

  it('P1: 늦게 끝난 읽음 응답의 오래된 안 읽은 수로 덮지 않고 서버 값을 다시 받음', async () => {
    const { qc, markRead } = hookFor()
    // 실시간 소식이 이미 0 을 줌. 읽음 응답은 입력 순서와 다르게 끝나 오래된 1 이 섞임
    qc.setQueryData(notificationKeys.unread(), { unreadCount: 0, hasUnread: false })
    vi.spyOn(notificationsApi, 'read')
      .mockResolvedValueOnce({ unreadCount: 0, hasUnread: false })
      .mockResolvedValueOnce({ unreadCount: 1, hasUnread: true })
    await act(async () => { await markRead([101, 102]) })
    expect(qc.getQueryData(notificationKeys.unread())).toEqual({ unreadCount: 0, hasUnread: false })
    expect(qc.getQueryState(notificationKeys.unread())?.isInvalidated).toBe(true)
  })

  it('P2: 응답이 오기 전에 세션이 바뀌면(로그아웃 · 다른 계정) 새 세션의 알림 캐시를 건드리지 않음', async () => {
    const { qc, markRead } = hookFor()
    qc.setQueryData(notificationKeys.unread(), { unreadCount: 3, hasUnread: true })
    let resolve!: (v: { unreadCount: number; hasUnread: boolean }) => void
    vi.spyOn(notificationsApi, 'read').mockReturnValue(new Promise((r) => { resolve = r }))
    const inv = vi.spyOn(qc, 'invalidateQueries')
    const done = markRead([201])
    newSession()
    resolve({ unreadCount: 9, hasUnread: true })
    await act(async () => { await done })
    expect(qc.getQueryData(notificationKeys.unread())).toEqual({ unreadCount: 3, hasUnread: true })
    expect(qc.getQueryState(notificationKeys.unread())?.isInvalidated).toBe(false)
    expect(inv).not.toHaveBeenCalled()
  })
})

describe('화면 연결', () => {
  const read = async (p: string) => {
    const FS = 'node:fs'
    const fs = (await import(/* @vite-ignore */ FS)) as { readFileSync(p: string, e: string): string }
    return fs.readFileSync(p, 'utf8')
  }
  it('내 땅굴은 글 수가 아니라 useMailboxLight 값을 넘김', async () => {
    const src = await read('src/screens/burrow/MyBurrow.tsx')
    expect(src).not.toMatch(/mailbox=\{b\.guestbookCount/)
    expect(src).toMatch(/const mailboxLit = useMailboxLight\(allOpen, b\.burrowId\)/)
    expect(src).toMatch(/mailbox=\{mailboxLit\} onMailbox=\{\(\) => setAllOpen\(true\)\}/)
  })
  it('남의 땅굴은 우체통을 켜지 않고(mailbox 없음 = 꺼짐), 누르면 방명록은 그대로 열림', async () => {
    const src = await read('src/screens/burrow/VisitBurrow.tsx')
    expect(src).not.toMatch(/\smailbox=\{/)
    expect(src).toMatch(/onMailbox=\{\(\) => setAllOpen\(true\)\}/)
    const rv = await read('src/components/RoomView.tsx')
    expect(rv).toMatch(/mailbox = false/)
  })
  it('값이 바뀌면 장면을 다시 만들지 않고 모션으로 바꿈 (instant 아님)', async () => {
    const rv = await read('src/components/RoomView.tsx')
    expect(rv).toMatch(/useEffect\(\(\) => \{ handle\.current\?\.setMailbox\?\.\(mailbox\) \}, \[mailbox\]\)/)
    const scene = await read('src/three/roomScene.ts')
    expect(scene).toMatch(/setMailbox\(hasNew\) \{\s*mailboxNew = hasNew\s*mailbox\?\.setNew\(hasNew\)\s*loop\.wake\(\)/)
  })
})
