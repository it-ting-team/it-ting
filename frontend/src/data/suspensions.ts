import { createStore } from '../lib/store'

/**
 * 관리자 – 사용자 조치의 목 데이터 (명세 11-admin.md 사용자 조치). 실제 서버는 user_suspension 테이블이다.
 * 정지 중인지는 시각으로 가린다: 시작과 끝 사이이고 해제하지 않았으면 정지 중
 */
export interface MockSuspension {
  id: number
  /** data/mock.ts 의 사람 id */
  userId: string
  /** 고른 사유와 덧붙인 글을 합친 글 */
  reason: string
  startsAt: string
  endsAt: string
  liftedAt: string | null
  liftReason: string | null
}

export const suspensionStore = createStore<{ seq: number; list: MockSuspension[] }>({
  seq: 1,
  list: [
    { id: 1, userId: 'ha', reason: '스팸·홍보: 반복된 홍보 글', startsAt: '2026-10-01T02:00:00Z', endsAt: '2026-10-08T02:00:00Z', liftedAt: null, liftReason: null },
  ],
})
