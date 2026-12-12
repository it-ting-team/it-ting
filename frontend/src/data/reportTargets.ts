import { createStore } from '../lib/store'
import type { ReportReason, ReportTargetType } from '../api/community/types'

/**
 * 관리자 – 신고 처리의 목 데이터 (명세 11-admin.md 신고 처리). 한 줄이 신고 대상 하나다.
 * 실제 서버는 report · report_action 테이블에서 만든다. 여기서는 대상에 신고와 처리 기록을 달아 둔다
 */
export interface MockReport {
  id: number
  /** 신고한 사람 (data/mock.ts 의 사람 id). 'gone' 처럼 없는 id 는 탈퇴한 사용자 */
  reporterId: string
  reason: ReportReason
  detail: string | null
  /** 신고 당시 보이던 버전. 글 · 댓글에만 */
  targetVersion: number | null
  createdAt: string
  /** 닫은 처리. 아직 닫지 않았으면 null */
  closing: { result: 'ACTIONED' | 'DISMISSED'; reason: string; createdAt: string } | null
}
export interface MockReportTarget {
  targetType: ReportTargetType
  targetId: number
  state: 'PUBLIC' | 'HIDDEN' | 'DELETED'
  postId: number | null
  /**
   * 신고당한 사람: 대상을 쓴 사람 (data/mock.ts 의 사람 id). 사용자 신고면 그 사용자.
   * null 은 알 수 없는 것: 쓴 사람이나 땅굴 주인이 지운 방명록 글 (서버에 줄이 없어 누가 썼는지 모른다)
   */
  ownerId: string | null
  /** 글 · 댓글의 버전 (마지막이 지금 보이는 것). 방명록 글은 하나, 사용자는 없음 */
  versions: { version: number; title: string | null; content: string; createdAt: string }[]
  reports: MockReport[]
  /** 복구 기록. through: 그때까지 접수된 가장 큰 신고 id */
  restores: { reason: string; createdAt: string; through: number }[]
}

export const reportTargetStore = createStore<{ list: MockReportTarget[] }>({
  list: [
    {
      targetType: 'POST', targetId: 9001, state: 'HIDDEN', postId: 9001, ownerId: 'ha',
      versions: [
        { version: 1, title: '중고 텐트 나눔해요', content: '텐트 나눔합니다. 댓글 주세요.', createdAt: '2026-11-13T02:00:00Z' },
        { version: 2, title: '중고 텐트 나눔해요', content: '텐트 팝니다. 아래 링크에서 사 주세요.', createdAt: '2026-11-13T05:00:00Z' },
      ],
      reports: [
        { id: 1, reporterId: 'yerin', reason: 'SPAM', detail: null, targetVersion: 2, createdAt: '2026-11-14T01:00:00Z', closing: null },
        { id: 2, reporterId: 'mingu', reason: 'SPAM', detail: null, targetVersion: 2, createdAt: '2026-11-14T03:10:00Z', closing: null },
        // 신고한 뒤 탈퇴한 사람
        { id: 3, reporterId: 'gone', reason: 'ETC', detail: '외부 판매 링크를 계속 올려요', targetVersion: 2, createdAt: '2026-11-14T04:20:00Z', closing: null },
      ],
      restores: [],
    },
    {
      targetType: 'COMMENT', targetId: 9002, state: 'PUBLIC', postId: 9001, ownerId: 'seobeok',
      versions: [{ version: 1, title: null, content: '그런 것도 몰라요?', createdAt: '2026-11-15T00:30:00Z' }],
      reports: [{ id: 4, reporterId: 'seoyeon', reason: 'ABUSE', detail: null, targetVersion: 1, createdAt: '2026-11-15T01:00:00Z', closing: null }],
      restores: [],
    },
    {
      targetType: 'MEMBER', targetId: 9003, state: 'PUBLIC', postId: null, ownerId: 'seobeok',
      versions: [],
      reports: [{ id: 5, reporterId: 'yejin', reason: 'ETC', detail: '채팅에서 계속 말을 걸어요', targetVersion: null, createdAt: '2026-11-15T06:00:00Z', closing: null }],
      restores: [],
    },
    {
      targetType: 'GUESTBOOK', targetId: 9004, state: 'PUBLIC', postId: null, ownerId: 'ha',
      versions: [{ version: 1, title: null, content: '광고 보고 오세요 →', createdAt: '2026-11-16T00:00:00Z' }],
      reports: [{ id: 6, reporterId: 'mingu', reason: 'SPAM', detail: null, targetVersion: null, createdAt: '2026-11-16T02:00:00Z', closing: null }],
      restores: [],
    },
  ],
})
