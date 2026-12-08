/**
 * 관리자 – 관심사 · 자기소개 질문 화면 (KAN-99): 이름 고치기, 새 관심사(붙지 않은 가구가 없을 때), 질문 추가 · 수정
 * 목 서버를 그대로 써서 화면 → 훅 → 목 서버 → 응답 → 화면까지 한 번에 본다 (?api=fast)
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from './memoryRouter'
import { createElement as h, type ComponentType } from 'react'
import InterestManage from '../screens/admin/InterestManage'
import QuestionManage from '../screens/admin/QuestionManage'
import { adminCatalogStore } from '../data/adminCatalog'
import { onboardingApi } from '../api/onboarding/api'
import { interestNamesOf, questionsOf } from '../api/onboarding/mockRules'
import { interestSeedId } from '../api/mock/seedIds'
import { adminApi } from '../api/admin/api'
import { toInterestCatalog } from '../api/onboarding/interestMap'
import { subOf } from '../data/interests'

beforeAll(() => { sessionStorage.setItem('digul.api.knobs', 'fast') })
beforeEach(() => { adminCatalogStore.set({ names: {}, added: [], questions: [] }) })
afterEach(cleanup)

function show(screenOf: ComponentType, at: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(h(QueryClientProvider, { client: qc }, h(MemoryRouter, { initialEntries: [at] }, h(screenOf))))
}
const rowOf = (text: string) => screen.getByText(text).closest('tr') as HTMLTableRowElement

describe('관심사', () => {
  it('이름을 고치면 목록에 보이고 코드와 가구는 그대로', async () => {
    show(InterestManage, '/admin?m=interests')
    const row = await waitFor(() => rowOf('러닝'))
    expect(within(row).getByText('running')).toBeTruthy()
    const furniture = row.children[1].textContent
    expect(furniture).not.toBe('앱에 가구 없음')

    fireEvent.click(within(row).getByRole('button', { name: '이름 고치기' }))
    const dialog = await screen.findByRole('dialog')
    const name = within(dialog).getByLabelText(/^이름/) as HTMLInputElement
    const save = within(dialog).getByRole('button', { name: '저장' }) as HTMLButtonElement
    expect(name.value).toBe('러닝')
    expect(save.disabled).toBe(true)

    // 이미 있는 이름으로는 고칠 수 없다
    fireEvent.change(name, { target: { value: '헬스' } })
    fireEvent.click(save)
    expect(await within(dialog).findByText('이미 있는 관심사 이름이에요.')).toBeTruthy()

    // 다른 관심사의 코드와 같은 글자로도 고칠 수 없다 (앱이 코드로도 이름으로도 찾아, 그 관심사의 가구가 놓인다)
    fireEvent.change(name, { target: { value: 'coffee' } })
    expect(within(dialog).queryByText('이미 있는 관심사 이름이에요.')).toBeNull()
    fireEvent.click(save)
    expect(await within(dialog).findByText('이미 있는 관심사 이름이에요.')).toBeTruthy()

    // 저장 전 취소: 바꾼 것이 있으면 한 번 더 묻는다
    fireEvent.change(name, { target: { value: '달리기 모임' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '취소' }))
    expect(within(dialog).getByText('쓰던 내용이 사라져요. 닫을까요?')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: '계속 쓰기' }))
    fireEvent.click(within(dialog).getByRole('button', { name: '저장' }))

    const renamed = await waitFor(() => rowOf('달리기 모임'))
    expect(within(renamed).getByText('running')).toBeTruthy()
    expect(renamed.children[1].textContent).toBe(furniture)
    expect(screen.queryByText('러닝')).toBeNull()

    // 사용자 쪽 목록도 새 이름으로 오고, 그 이름이 같은 관심사(가구)로 이어진다
    const catalog = toInterestCatalog(await onboardingApi.interestCategories())
    expect(catalog.categories.flatMap((c) => c.tags).find((t) => t.id === 'running')?.name).toBe('달리기 모임')
    expect(subOf('달리기 모임')?.id).toBe('running')
  })

  it('붙지 않은 가구가 없으면 새 관심사를 더할 수 없고 까닭을 알려 준다', async () => {
    show(InterestManage, '/admin?m=interests')
    await waitFor(() => rowOf('러닝'))
    fireEvent.click(screen.getByRole('button', { name: '+ 관심사 추가' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/새 가구는 앱 배포로 먼저 넣어요/)).toBeTruthy()
    expect(within(dialog).queryByRole('button', { name: '추가' })).toBeNull()
  })
})

describe('자기소개 질문', () => {
  it('질문을 더하고, 종류와 문구를 고침', async () => {
    show(QuestionManage, '/admin?m=questions')
    await waitFor(() => expect(document.querySelectorAll('tbody tr').length).toBeGreaterThan(1))

    fireEvent.click(screen.getByRole('button', { name: '+ 질문 추가' }))
    let dialog = await screen.findByRole('dialog')
    const add = within(dialog).getByRole('button', { name: '추가' }) as HTMLButtonElement
    expect(add.disabled).toBe(true)
    // 관심사 질문은 대분류를 고른다
    expect(within(dialog).getByLabelText('연결할 관심사 대분류')).toBeTruthy()
    fireEvent.change(within(dialog).getByLabelText(/^질문 문구/), { target: { value: '요즘 달리는 코스는?' } })
    fireEvent.click(add)
    let row = await waitFor(() => rowOf('요즘 달리는 코스는?'))
    expect(row.children[1].textContent).toBe('관심사')
    expect(row.children[2].textContent).not.toBe('—')

    // 고치기: TMI 로 바꾸면 대분류 칸이 사라지고 대분류 없이 저장된다
    fireEvent.click(within(row).getByRole('button', { name: '수정' }))
    dialog = await screen.findByRole('dialog')
    const save = within(dialog).getByRole('button', { name: '저장' }) as HTMLButtonElement
    expect(save.disabled).toBe(true)
    fireEvent.change(within(dialog).getByLabelText('종류'), { target: { value: 'TMI' } })
    expect(within(dialog).queryByLabelText('연결할 관심사 대분류')).toBeNull()
    fireEvent.change(within(dialog).getByLabelText(/^질문 문구/), { target: { value: '잠들기 전에 꼭 하는 일은?' } })
    fireEvent.click(save)
    row = await waitFor(() => rowOf('잠들기 전에 꼭 하는 일은?'))
    expect(row.children[1].textContent).toBe('TMI')
    expect(row.children[2].textContent).toBe('—')
    expect(adminCatalogStore.get().questions).toMatchObject([{ type: 'TMI', interestCategoryId: null, content: '잠들기 전에 꼭 하는 일은?' }])

    // 필터: 관심사만 보면 방금 TMI 로 바꾼 질문은 안 보인다
    fireEvent.click(screen.getByRole('button', { name: '관심사' }))
    expect(screen.queryByText('잠들기 전에 꼭 하는 일은?')).toBeNull()
  })
})

describe('목 서버의 질문 (KAN-99 리뷰)', () => {
  it('있던 질문을 고친 뒤 더해도 다른 질문을 덮어쓰지 않고, 더한 질문에 답을 저장할 수 있다', async () => {
    const before = (await onboardingApi.introQuestions()).items
    const first = before[0]
    await adminApi.updateIntroQuestion(first.id, { type: first.type, interestCategoryId: first.interestCategoryId, content: '고친 첫 질문' })
    const added = await adminApi.createIntroQuestion({ type: 'TMI', interestCategoryId: null, content: '새로 더한 질문' })
    const after = (await onboardingApi.introQuestions()).items
    expect(after.length).toBe(before.length + 1)
    expect(before.some((q) => q.id === added.id)).toBe(false)
    expect(after.find((q) => q.id === first.id)?.content).toBe('고친 첫 질문')
    // 나머지 질문은 그대로다
    expect(after.filter((q) => q.id !== first.id && q.id !== added.id)).toEqual(before.slice(1))
    // 답변 저장 검사가 같은 질문을 찾는다 (더한 질문, 고친 질문)
    const found = questionsOf([{ introQuestionId: added.id, answer: '열 글자가 넘는 답변입니다' }, { introQuestionId: first.id, answer: '열 글자가 넘는 답변입니다' }])
    expect(found.map((q) => q.text)).toEqual(['새로 더한 질문', '고친 첫 질문'])
    expect(found[0].kind).toBe('tmi')
    expect(() => questionsOf([{ introQuestionId: 987654321, answer: '없는 질문' }])).toThrow()
  })
})

describe('목 서버의 관심사 (KAN-99 리뷰 2)', () => {
  it('관리자가 더한 관심사를 사용자 저장 검사와 관심사 태그가 찾는다', async () => {
    const added = await adminApi.createInterest({ interestCategoryId: 1, code: 'bubble_tea', name: '버블티' })
    const listed = (await onboardingApi.interestCategories()).items.flatMap((c) => c.interests).find((i) => i.id === added.id)
    expect(listed).toMatchObject({ code: 'bubble_tea', name: '버블티' })
    // 저장 검사: 처음 값의 관심사와 더한 관심사를 함께 찾는다. 없는 id 는 여전히 404
    expect(interestNamesOf([interestSeedId('running'), added.id])).toEqual(['러닝', '버블티'])
    expect(() => interestNamesOf([987654])).toThrow()
    // 이름을 고친 뒤에는 고친 이름으로
    await adminApi.renameInterest(added.id, '밀크티')
    expect(interestNamesOf([added.id])).toEqual(['밀크티'])
  })
})

