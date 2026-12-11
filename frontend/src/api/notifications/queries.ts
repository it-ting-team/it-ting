/**
 * 09 알림 — TanStack Query 훅 · 캐시 키 · 실시간 소식(SSE) 받기
 *
 * 화면이 쓰는 것
 *   useUnreadNotifications()     GNB 빨간 점 · "안 읽음 N"  (GET unread-count + SSE NOTIFICATION_UNREAD_CHANGED)
 *   useNotificationPopup()       알림 팝업                   (GET popup)
 *   useNotificationList(cat)     알림 화면, 커서 "더 보기"     (GET /me/notifications)
 *   useReadNotification()        한 줄 누름 → 읽음           (POST /notifications/{id}/read)
 *   useReadAllNotifications()    모두 읽음                   (POST /me/notifications/read-all)
 *   useNotificationRealtime()    로그인 영역에 한 번 (AppHeader): 소식 → 빨간 점 바로 바꾸기 + 열린 팝업 · 목록 다시 받기, 다시 붙으면 모두 다시 받기
 *   useNotificationCreated(fn)   새 알림 한 줄 받기 (SSE NOTIFICATION_CREATED) → 새 알림 카드 (components/NoticeCards.tsx, KAN-130)
 *   useUnreadGuestbookNotices()  내 땅굴 우체통: 안 읽은 새 방명록 알림의 id (GET /me/notifications?category=BURROW + SSE, KAN-122)
 *   useReadGuestbookNotices()    방명록을 열면 그 알림들을 읽음 (POST /notifications/{id}/read 를 하나씩)
 */
import { useEffect } from 'react'
import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query'
import { areaMode } from '../config'
import { sessionGeneration } from '../queryClient'
import { patch, useOptimistic } from '../optimistic'
import { useMockStoreSync } from '../storeSync'
import { toDtoId } from '../common/ids'
import type { CursorPageDto, Id } from '../common/types'
import { useEventStream, useRefetchOnReconnect } from '../../realtime/useEventStream'
import { useNotices } from '../../data/notifications'
import { notificationsApi } from './api'
import { NOTIFICATION_ERRORS } from './errors'
import { NO_UNREAD, toAppNoticeList, toAppNoticePopup, type AppNotice } from './mappers'
import { installMockNotificationServer } from './mock'
import {
  NOTIFICATION_CREATED, NOTIFICATION_UNREAD_CHANGED,
  type NotificationCategory, type NotificationCreatedEvent, type NotificationDto, type NotificationPopupDto,
  type NotificationUnreadChangedEvent, type NotificationUnreadDto,
} from './types'

/** 캐시 키 (첫 칸 'notifications') */
export const notificationKeys = {
  all: ['notifications'] as const,
  popup: () => ['notifications', 'popup'] as const,
  lists: () => ['notifications', 'list'] as const,
  list: (category?: NotificationCategory | null) => ['notifications', 'list', category ?? 'ALL'] as const,
  unread: () => ['notifications', 'unread-count'] as const,
  /** 안 읽은 새 방명록 알림의 id. 목록(list) 캐시와 모양이 달라 목록 낙관적 패치에 걸리지 않게 list 밖에 둠 */
  guestbookUnread: () => ['notifications', 'guestbook-unread'] as const,
}

export const NOTIFICATION_PAGE_SIZE = 20

/** 안 읽은 수 + 빨간 점. 처음 한 번 받고, 그 뒤는 SSE 소식이 값을 바꾼다 (useNotificationRealtime) */
export function useUnreadNotifications() {
  const q = useQuery({
    queryKey: notificationKeys.unread(),
    queryFn: ({ signal }) => notificationsApi.unreadCount(signal),
    staleTime: 60_000,
  })
  return { ...(q.data ?? NO_UNREAD), query: q }
}

/** 알림 팝업 (열 때마다 새로 받음) */
export function useNotificationPopup() {
  return useQuery({
    queryKey: notificationKeys.popup(),
    queryFn: ({ signal }) => notificationsApi.popup(signal),
    select: toAppNoticePopup,
    staleTime: 0,
  })
}

/** 알림 목록 (커서: "더 보기" = 다음 20개). category 를 안 주면 전체 */
export function useNotificationList(category?: NotificationCategory | null) {
  return useInfiniteQuery({
    queryKey: notificationKeys.list(category),
    queryFn: ({ pageParam, signal }) => notificationsApi.list({ category, cursor: pageParam, size: NOTIFICATION_PAGE_SIZE }, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.hasNext ? last.nextCursor : null),
    select: (d) => toAppNoticeList(d.pages),
  })
}

/* ===== 실시간 소식 ===== */
/**
 * 로그인 영역에 한 번만 부른다 (AppHeader). 명세 "실시간 소식":
 * - NOTIFICATION_UNREAD_CHANGED 의 값으로 빨간 점 · "안 읽음 N" 을 바로 바꾸고, 열려 있는 팝업 · 알림 화면은 목록을 다시 받는다
 * - 끊긴 동안의 소식은 오지 않으므로 다시 붙으면 알림 캐시를 모두 다시 받는다
 */
export function useNotificationRealtime() {
  const qc = useQueryClient()
  useEventStream<NotificationUnreadChangedEvent>(NOTIFICATION_UNREAD_CHANGED, (d) => {
    if (!d || typeof d.unreadCount !== 'number') return
    qc.setQueryData<NotificationUnreadDto>(notificationKeys.unread(), { unreadCount: d.unreadCount, hasUnread: !!d.hasUnread })
    void qc.invalidateQueries({ queryKey: notificationKeys.popup() })
    void qc.invalidateQueries({ queryKey: notificationKeys.lists() })
    void qc.invalidateQueries({ queryKey: notificationKeys.guestbookUnread() })
  })
  useRefetchOnReconnect([notificationKeys.all])
}

/**
 * 새 알림 한 줄 받기 (명세 09 "실시간 소식" NOTIFICATION_CREATED, KAN-130). 화면이 떠 있는 동안만 받고, 끊긴 동안의 소식은 오지 않는다.
 * 알림 한 줄의 모양이 아닌 값은 넘기지 않는다
 */
export function useNotificationCreated(handler: (d: NotificationCreatedEvent) => void) {
  useEventStream<NotificationCreatedEvent>(NOTIFICATION_CREATED, (d) => {
    if (!d || typeof d !== 'object' || typeof d.type !== 'string' || !d.target || typeof d.target !== 'object') return
    handler(d)
  })
}

/* ===== 내 땅굴 우체통 (KAN-122, 명세 04 내 땅굴 8) ===== */
const GUESTBOOK_SCAN_SIZE = 50
const GUESTBOOK_SCAN_PAGES = 10

/**
 * 안 읽은 GUESTBOOK_ENTRY_CREATED 알림의 id. 땅굴 갈래(BURROW)만 받고, 목록은 안 읽은 것이 먼저 오므로 읽은 알림을 만나면 멈춤.
 * 땅굴 알림을 꺼 두었으면 알림이 만들어지지 않아 늘 빈 목록(명세 04 내 땅굴 8)
 */
async function fetchUnreadGuestbookIds(signal?: AbortSignal): Promise<Id[]> {
  const ids: Id[] = []
  let cursor: string | null = null
  for (let i = 0; i < GUESTBOOK_SCAN_PAGES; i++) {
    const pg = await notificationsApi.list({ category: 'BURROW', size: GUESTBOOK_SCAN_SIZE, cursor }, signal)
    for (const n of pg.items) {
      if (n.isRead) return ids
      if (n.type === 'GUESTBOOK_ENTRY_CREATED') ids.push(n.id)
    }
    if (!pg.hasNext || !pg.nextCursor) break
    cursor = pg.nextCursor
  }
  return ids
}

/**
 * 읽음으로 보낸(보내는 중이거나 성공한) 방명록 알림 id. 읽음 요청 중에 다시 받은 목록에 아직 안 읽음으로 와도 우체통을 켜지 않게 거름.
 * 성공한 id 는 다시 안 읽음이 될 일이 없어 남겨 두고, 실패한 id 만 뺌
 */
const guestbookReadSent = new Set<string>()

/**
 * 내 땅굴 우체통: 안 읽은 새 방명록 알림의 id. 처음 한 번 받고, 실시간 소식(NOTIFICATION_UNREAD_CHANGED)이 오면 다시 받음.
 * 새 글이 달리면 서버가 알림을 만들며 그 소식을 보내므로 방에 있는 동안 새로고침 없이 켜짐.
 * AppHeader 의 useNotificationRealtime 도 같은 키를 다시 받게 하지만, 이 훅만으로도 맞게 여기서도 구독함
 */
export function useUnreadGuestbookNotices() {
  const qc = useQueryClient()
  useEventStream<NotificationUnreadChangedEvent>(NOTIFICATION_UNREAD_CHANGED, () => {
    void qc.invalidateQueries({ queryKey: notificationKeys.guestbookUnread() })
  })
  return useQuery({
    queryKey: notificationKeys.guestbookUnread(),
    queryFn: ({ signal }) => fetchUnreadGuestbookIds(signal),
    select: (ids) => ids.filter((x) => !guestbookReadSent.has(String(x))),
    staleTime: 0,
  })
}

/**
 * 방명록을 열면 안 읽은 새 방명록 알림을 읽음으로 (일괄 API 가 없어 하나씩). 우체통 캐시에서는 바로 빼고,
 * 끝나면 빨간 점 · 팝업 · 목록을 서버에서 다시 받음. 실패하면 알리지 않고(명세 04 내 땅굴 8) 다시 받아 우체통이 다시 켜짐.
 * - 안 읽은 수는 응답 값을 쓰지 않고 다시 받음: 여러 요청은 입력 순서와 다르게 끝나 응답마다 그때의 값이라,
 *   어느 응답을 써도 실시간 소식이 준 최종 값을 오래된 값으로 덮을 수 있음 (PR #126 Codex 리뷰 P1)
 * - 응답이 오기 전에 세션이 바뀌었으면(로그아웃 · 다른 계정) 캐시를 건드리지 않음. useSessionMutation 과 같은 보호 (Codex 리뷰 P2)
 * 돌려주는 Promise 는 실패한 id 목록으로 끝남 (던지지 않음)
 */
export function useReadGuestbookNotices() {
  const qc = useQueryClient()
  return async (ids: readonly Id[]): Promise<Id[]> => {
    if (!ids.length) return []
    const gen = sessionGeneration()
    const gone = new Set(ids.map(String))
    for (const x of gone) guestbookReadSent.add(x)
    qc.setQueryData<Id[]>(notificationKeys.guestbookUnread(), (o) => o?.filter((x) => !gone.has(String(x))))
    const res = await Promise.allSettled(ids.map((id) => notificationsApi.read(id)))
    const failed = ids.filter((_, i) => res[i].status === 'rejected')
    for (const x of failed) guestbookReadSent.delete(String(x))
    if (gen !== sessionGeneration()) return []
    void qc.invalidateQueries({ queryKey: notificationKeys.unread() })
    void qc.invalidateQueries({ queryKey: notificationKeys.popup() })
    void qc.invalidateQueries({ queryKey: notificationKeys.lists() })
    if (failed.length) void qc.invalidateQueries({ queryKey: notificationKeys.guestbookUnread() })
    return failed
  }
}

/* ===== 읽음 (낙관적) ===== */
type ListCache = InfiniteData<CursorPageDto<NotificationDto>>
const readItems = (items: NotificationDto[], pick: (id: number) => boolean) => items.map((n) => (!n.isRead && pick(n.id) ? { ...n, isRead: true } : n))
const listPatch = (pick: (id: number) => boolean) =>
  patch<ListCache>(notificationKeys.lists(), (o) => ({ ...o, pages: o.pages.map((pg) => ({ ...pg, items: readItems(pg.items, pick) })) }))
const popupPatch = (pick: (id: number) => boolean, all: boolean) =>
  patch<NotificationPopupDto>(notificationKeys.popup(), (o) => {
    const recentItems = readItems(o.recentItems, pick)
    const changed = recentItems.filter((n, i) => n !== o.recentItems[i]).length
    return { ...o, recentItems, unreadCount: all ? 0 : Math.max(0, o.unreadCount - Math.max(changed, 1)) }
  })
const unreadPatch = (all: boolean) =>
  patch<NotificationUnreadDto>(notificationKeys.unread(), (o) => {
    const unreadCount = all ? 0 : Math.max(0, o.unreadCount - 1)
    return { unreadCount, hasUnread: unreadCount > 0 && o.hasUnread }
  })

/** 알림 한 줄을 누를 때: 화면에 먼저 읽음으로 보이고 서버에 저장. 이동은 화면이 한다(저장이 실패해도 이동) */
export function useReadNotification() {
  const run = useOptimistic()
  return (n: Pick<AppNotice, 'id' | 'unread'>) => {
    if (!n.unread) return
    const id = toDtoId(n.id)
    run.mutate({
      call: () => notificationsApi.read(id),
      patches: [listPatch((x) => x === id), popupPatch((x) => x === id, false), unreadPatch(false)],
      errors: NOTIFICATION_ERRORS,
      errorTitle: '읽음으로 바꾸지 못했어요',
      // 30일이 지나 사라진 알림: 이동은 이미 했고, 목록을 새로 받으면 줄이 빠진다
      quietCodes: ['NOTIFICATION_NOT_FOUND'],
    })
  }
}

/** 모두 읽음 (고른 탭과 상관없이 모든 갈래). 요청 두 줄의 수는 그대로 */
export function useReadAllNotifications() {
  const run = useOptimistic()
  return {
    readAll: () => run.mutate({
      call: () => notificationsApi.readAll(),
      patches: [listPatch(() => true), popupPatch(() => true, true), unreadPatch(true)],
      errors: NOTIFICATION_ERRORS,
      errorTitle: '읽음으로 바꾸지 못했어요',
    }),
    pending: run.isPending,
  }
}

/** 목 모드: 알림 저장소가 바뀌면 알림 캐시를 새로 받음 + 목 서버의 실시간 소식 켜기 (api/mockSync.tsx 가 부름) */
export function useNotificationsMockSync() {
  useEffect(() => { if (areaMode('notifications') === 'mock') installMockNotificationServer() }, [])
  useMockStoreSync('notifications', useNotices(), notificationKeys.all)
}
