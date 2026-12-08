import { createStore } from '../lib/store'

/**
 * 목 서버에서 관리자가 고친 관심사 · 자기소개 질문 (KAN-99). 처음 값은 data/mock CATEGORIES · data/questions QUESTIONS 이고,
 * 여기에는 고친 것과 더한 것만 둔다. 목 서버의 GET /interest-categories · /intro-questions 가 이 값을 덧입혀 준다.
 */
export interface MockAddedInterest { id: number; categoryId: number; code: string; name: string }
export interface MockQuestionEdit { id: number; type: 'INTEREST' | 'TMI'; interestCategoryId: number | null; content: string }

export const adminCatalogStore = createStore<{
  /** 관심사 코드 → 고친 이름 */
  names: Record<string, string>
  added: MockAddedInterest[]
  /** 질문 id → 고친 값 (더한 질문도 여기) */
  questions: MockQuestionEdit[]
}>({ names: {}, added: [], questions: [] })
