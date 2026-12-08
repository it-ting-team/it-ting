import { createStore } from '../lib/store'
import { QUESTIONS, type Question } from './questions'

/**
 * 목 서버에서 관리자가 고친 관심사 · 자기소개 질문 (KAN-99). 처음 값은 data/mock CATEGORIES · data/questions QUESTIONS 이고,
 * 여기에는 고친 것과 더한 것만 둔다. 목 서버의 GET /interest-categories · /intro-questions 가 이 값을 덧입혀 준다.
 */
export interface MockAddedInterest { id: number; categoryId: number; code: string; name: string }
/** appId = 앱이 쓰는 질문 id 글자, category = 앱 대분류 코드 (목 서버가 쓸 때 함께 적는다) */
export interface MockQuestionEdit { id: number; appId: string; type: 'INTEREST' | 'TMI'; interestCategoryId: number | null; category: string | null; content: string }

export const adminCatalogStore = createStore<{
  /** 관심사 코드 → 고친 이름 */
  names: Record<string, string>
  added: MockAddedInterest[]
  /** 질문 id → 고친 값 (더한 질문도 여기) */
  questions: MockQuestionEdit[]
}>({ names: {}, added: [], questions: [] })

/** 관리자가 고친 것을 덧입힌 목 질문 하나 (앱 id 글자로). 관리자가 더한 질문도 찾는다. 없으면 undefined */
export function mockQuestionOf(appId: string): Question | undefined {
  const base = QUESTIONS.find((q) => q.id === appId)
  const edit = adminCatalogStore.get().questions.find((q) => q.appId === appId)
  if (!edit) return base
  return { id: appId, text: edit.content, kind: edit.type === 'TMI' ? 'tmi' : 'interest', ...(edit.category ? { category: edit.category } : {}), ex: base?.ex ?? '' }
}

/** 관리자가 더한 목 관심사 (지금 이름으로). 이름이나 id 로 찾는다 */
export function mockAddedInterest(by: { id?: number; name?: string }): MockAddedInterest | undefined {
  const { names, added } = adminCatalogStore.get()
  return added.map((a) => ({ ...a, name: names[a.code] ?? a.name })).find((a) => (by.id != null ? a.id === by.id : a.name === by.name))
}

