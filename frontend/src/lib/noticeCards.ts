/**
 * 새 알림 카드 (명세 09 "알림 – 새 알림 카드", KAN-130) — 화면 없이 시험할 수 있는 판단과 목록 다루기.
 * 카드를 그리는 곳: components/NoticeCards.tsx
 *
 * - 띄우지 않는 경우: 숨은 탭 · 이미 읽은 알림 · 지금 보고 있는 대화방의 새 메시지
 * - 3장까지 쌓이고, 넘으면 오래된 것부터 빠진다
 * - 같은 알림(같은 대화방의 다음 메시지는 id 가 같다)은 카드를 더하지 않고 내용을 바꾸고 시간을 다시 센다
 */
import { toAppId } from '../api/common/ids'
import type { AppNotice } from '../api/notifications/mappers'
import type { NotificationDto } from '../api/notifications/types'

/** 한 번에 보이는 카드 수 */
export const NOTICE_CARD_MAX = 3
/** 카드가 떠 있는 시간 (ms). 마우스를 올리거나 초점이 들어가 있는 동안은 세지 않는다 */
export const NOTICE_CARD_MS = 5000

export interface NoticeCard {
  /** 알림 id (카드 키) */
  id: string
  notice: AppNotice
  /** 같은 알림이 다시 오면 늘어난다 → 사라지는 시간을 다시 센다 */
  seq: number
}

const trimSlash = (p: string) => (p.length > 1 && p.endsWith('/') ? p.slice(0, -1) : p)

/** 지금 주소가 그 대화방인지 (/chat/<대화방 id>) */
export function isViewingChatRoom(pathname: string, d: Pick<NotificationDto, 'type' | 'target'>): boolean {
  if (d.type !== 'CHAT_MESSAGE_RECEIVED' || d.target?.type !== 'CHAT_ROOM' || d.target.id == null) return false
  return trimSlash(pathname) === `/chat/${encodeURIComponent(toAppId(d.target.id))}`
}

/**
 * 이 소식으로 카드와 소리를 낼지.
 * @param env.pathname 지금 주소의 경로
 * @param env.visible  이 탭을 보고 있는지 (document.visibilityState === 'visible'). 숨은 탭은 버린다(쌓아 두지 않는다)
 */
export function shouldShowNoticeCard(d: NotificationDto, env: { pathname: string; visible: boolean }): boolean {
  if (!env.visible) return false
  if (d.isRead) return false
  if (isViewingChatRoom(env.pathname, d)) return false
  return true
}

/** 카드 하나 더하기. 같은 알림이 떠 있으면 그 자리에서 바꾸고, 한도를 넘으면 오래된 것부터 뺀다 */
export function pushNoticeCard(cards: readonly NoticeCard[], notice: AppNotice, seq: number): NoticeCard[] {
  const next: NoticeCard = { id: notice.id, notice, seq }
  if (cards.some((c) => c.id === notice.id)) return cards.map((c) => (c.id === notice.id ? next : c))
  return [...cards, next].slice(-NOTICE_CARD_MAX)
}

export function dropNoticeCard(cards: readonly NoticeCard[], id: string): NoticeCard[] {
  return cards.filter((c) => c.id !== id)
}
