/**
 * 관리자 – 운영자 화면: 목록 → 이메일로 계정 찾기 → 지정 → 빼기
 * 목 서버를 그대로 써서 화면 → 훅 → 목 서버 → 응답 → 화면까지 한 번에 본다 (?api=fast)
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from './memoryRouter'
import { createElement as h } from 'react'
import OperatorManage from '../screens/admin/OperatorManage'
import { operatorStore } from '../data/operators'
import { USERS } from '../data/mock'
import { adminApi } from '../api/admin'
import { toDtoId } from '../api/common/ids'

beforeAll(() => { sessionStorage.setItem('digul.api.knobs', 'fast') })
afterEach(cleanup)

const OTHER = Object.keys(USERS).find((id) => id !== 'me')!
const rows = () => [...document.querySelectorAll('tbody tr')]
const reset = () => operatorStore.set({ list: [{ userId: 'me', grantedBy: null, grantedAt: null }] })
const show = () => render(h(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }, h(MemoryRouter, { initialEntries: ['/admin?m=operators'] }, h(OperatorManage))))

describe('운영자', () => {
  it('이메일로 찾아 지정하고, 뺌. 나는 뺄 수 없음', async () => {
    reset()
    show()
    await waitFor(() => expect(rows()).toHaveLength(1))
    // 나의 줄에는 빼기 버튼이 없다
    expect(within(rows()[0] as HTMLElement).queryByRole('button', { name: '빼기' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '운영자 추가' }))
    const dialog = await screen.findByRole('dialog')
    const input = within(dialog).getByLabelText(/^가입한 계정의 이메일/)
    const find = () => within(dialog).getByRole('button', { name: '계정 찾기' }) as HTMLButtonElement
    expect(find().disabled).toBe(true)

    // 없는 이메일, 일부만 적은 이메일은 찾지 못한다
    fireEvent.change(input, { target: { value: `${OTHER}@example.co` } })
    fireEvent.click(find())
    await within(dialog).findByText(/그 이메일로 가입한 계정이 없어요/)
    expect(operatorStore.get().list).toHaveLength(1)

    fireEvent.change(input, { target: { value: `${OTHER}@example.com` } })
    fireEvent.click(find())
    fireEvent.click(await within(dialog).findByRole('button', { name: '운영자로 지정' }))
    await waitFor(() => expect(rows()).toHaveLength(2))
    expect(operatorStore.get().list[1]).toMatchObject({ userId: OTHER, grantedBy: 'me' })
    expect(rows()[1].textContent).toContain(USERS[OTHER].nickname)
    expect(rows()[1].textContent).toContain(`${OTHER}@example.com`)

    // 빼기: 확인을 거친다
    fireEvent.click(within(rows()[1] as HTMLElement).getByRole('button', { name: '빼기' }))
    const confirm = await screen.findByRole('alertdialog').catch(() => screen.findByRole('dialog'))
    fireEvent.click(within(confirm).getByRole('button', { name: '빼기' }))
    await waitFor(() => expect(rows()).toHaveLength(1))
    expect(operatorStore.get().list.map((o) => o.userId)).toEqual(['me'])
  })

  it('목 서버: 이미 운영자면 409, 나를 빼면 409, 운영자가 아니면 404', async () => {
    reset()
    await expect(adminApi.grantOperator(toDtoId('me'))).rejects.toMatchObject({ status: 409, code: 'OPERATOR_ALREADY' })
    await expect(adminApi.revokeOperator(toDtoId('me'))).rejects.toMatchObject({ status: 409, code: 'OPERATOR_SELF_REMOVE' })
    await expect(adminApi.revokeOperator(toDtoId(OTHER))).rejects.toMatchObject({ status: 404, code: 'OPERATOR_NOT_FOUND' })
    await expect(adminApi.operatorCandidate('nobody@example.com')).rejects.toMatchObject({ status: 404, code: 'OPERATOR_CANDIDATE_NOT_FOUND' })
    await expect(adminApi.operatorCandidate('me@example.com')).resolves.toMatchObject({ isOperator: true, canGrant: false })
  })
})
