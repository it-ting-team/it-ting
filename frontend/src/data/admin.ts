import { createStore } from '../lib/store'

/**
 * F11 운영 · 관리자 (저충실도). 화면 세부는 "추후 정한다"라 기능 목록만 동작하게 둔 목 데이터.
 */
export type QuestionType = '관심사' | 'TMI'
export interface IntroQuestion { id: string; text: string; type: QuestionType; category: string | null }

export const questionStore = createStore<{ list: IntroQuestion[] }>({
  list: [
    { id: 'q1', text: '요즘 가장 자주 듣는 시티팝 한 곡은?', type: '관심사', category: '음악·댄스' },
    { id: 'q2', text: '필름카메라로 처음 찍은 건 뭐였어요?', type: '관심사', category: '사진·영상' },
    { id: 'q3', text: '하루 동안 투명 인간이 된다면 뭐 해볼래요?', type: 'TMI', category: null },
    { id: 'q4', text: '남들은 모르는 나만의 잠버릇은?', type: 'TMI', category: null },
    { id: 'q5', text: '테라리움에 꼭 넣고 싶은 식물은?', type: '관심사', category: '반려동물·식물' },
  ],
})
export function saveQuestion(q: Omit<IntroQuestion, 'id'> & { id?: string }) {
  questionStore.set((s) => ({
    list: q.id ? s.list.map((x) => (x.id === q.id ? { ...x, ...q, id: x.id } : x)) : [...s.list, { ...q, id: `q${Date.now().toString(36)}` }],
  }))
}

export interface Sanction { userId: string; nickname: string; until: string | null; reason: string }
export const sanctionStore = createStore<{ list: Sanction[] }>({
  list: [
    { userId: 'u-rabbit', nickname: '산책토끼', until: null, reason: '' },
    { userId: 'u-potato', nickname: '책읽는감자', until: '2026.11.20', reason: '반복된 홍보 글' },
    { userId: 'seobeok', nickname: '서벅이', until: null, reason: '' },
    { userId: 'ha', nickname: '하늘', until: null, reason: '' },
  ],
})
export function suspend(userId: string, days: number, reason: string) {
  const d = new Date(Date.now() + days * 86_400_000)
  const until = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
  sanctionStore.set((s) => ({ list: s.list.map((u) => (u.userId === userId ? { ...u, until, reason } : u)) }))
}
export function liftSuspension(userId: string) {
  sanctionStore.set((s) => ({ list: s.list.map((u) => (u.userId === userId ? { ...u, until: null, reason: '' } : u)) }))
}
