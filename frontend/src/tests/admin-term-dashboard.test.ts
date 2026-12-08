/**
 * 관리자 – 현황 · 새 학기 화면 (KAN-100). 목 서버를 그대로 써서 화면 → 훅 → 목 서버 → 응답 → 화면까지 한 번에 본다 (?api=fast)
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from './memoryRouter'
import { createElement as h, type ReactElement } from 'react'
import Dashboard from '../screens/admin/Dashboard'
import TermManage from '../screens/admin/TermManage'
import { adminApi } from '../api/admin/api'
import { nextTermOf } from '../api/admin/queries'
import { exploreApi } from '../api/explore/api'
import { ApiError } from '../api/client'
import { resetOpenedTerms, shiftTerm } from '../data/adminTerms'
import { isNewTermPending, moveMyBurrow } from '../data/field'

beforeAll(() => { sessionStorage.setItem('digul.api.knobs', 'fast') })
afterEach(() => { cleanup(); resetOpenedTerms(); moveMyBurrow('서울', 2) })

function show(el: ReactElement, at: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(h(QueryClientProvider, { client: qc }, h(MemoryRouter, { initialEntries: [at] }, el)))
}
const codeOf = (p: Promise<unknown>) => p.then(() => 'OK', (e: unknown) => (e instanceof ApiError ? e.code : String(e)))

describe('다음 학기', () => {
  it('지금 학기의 다음 반기다', () => {
    expect(nextTermOf({ year: 2026, half: 2 })).toEqual({ year: 2027, half: 1 })
    expect(nextTermOf({ year: 2027, half: 1 })).toEqual({ year: 2027, half: 2 })
    expect(shiftTerm(2026, 2, 0)).toEqual({ year: 2026, half: 2 })
    expect(shiftTerm(2026, 2, 1)).toEqual({ year: 2027, half: 1 })
    expect(shiftTerm(2026, 1, 3)).toEqual({ year: 2027, half: 2 })
  })
})

describe('현황', () => {
  it('숫자와 캠퍼스 · 기수별 표를 보여 주고, 처리 안 된 신고를 누르면 신고 처리로 간다', async () => {
    const d = await adminApi.dashboard()
    const openReports = vi.fn()
    show(h(Dashboard, { onOpenReports: openReports }), '/admin')
    expect(await screen.findByText(`${d.totalUsers.toLocaleString()}명`)).toBeTruthy()
    expect(screen.getByText(`오늘 +${d.newUsersToday}명`)).toBeTruthy()
    expect(screen.getByText(`이번 주 ${d.visitorsThisWeek}명`)).toBeTruthy()
    const campuses = within(screen.getByRole('region', { name: '캠퍼스별 가입자' }))
    for (const c of d.campuses) expect(campuses.getByText(c.name)).toBeTruthy()
    const generations = within(screen.getByRole('region', { name: '기수별 가입자' }))
    expect(generations.getAllByRole('row').length).toBe(d.generations.length + 1)
    // 목 서버의 신고 수는 신고 처리 목록과 같다
    expect(d.openReportTargets).toBe((await adminApi.reportTargets({ status: 'OPEN' })).totalItems)
    fireEvent.click(screen.getByRole('button', { name: /처리 안 된 신고/ }))
    expect(openReports).toHaveBeenCalledTimes(1)
  })
})

describe('새 학기', () => {
  it('한 번 더 묻고 다음 학기를 열면 지금 학기가 바뀌고, 나는 새 학기를 골라야 한다', async () => {
    show(h(TermManage), '/admin?m=term')
    const openButton = await screen.findByRole('button', { name: '2027 상반기 열기' })
    expect(screen.getAllByText('2026 하반기').length).toBeGreaterThan(0)
    expect(isNewTermPending()).toBe(false)

    // 취소하면 열리지 않는다
    fireEvent.click(openButton)
    let dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('2027 상반기를 열까요?')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: '취소' }))
    expect((await exploreApi.terms()).items[0]).toMatchObject({ year: 2026, half: 2, isCurrent: true })

    fireEvent.click(openButton)
    dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: '열기' }))
    // 지금 학기가 2027 상반기가 되고 다음에 열 학기는 2027 하반기다
    expect(await screen.findByRole('button', { name: '2027 하반기 열기' })).toBeTruthy()
    await waitFor(() => expect(screen.getByText('2027 상반기를 열었어요')).toBeTruthy())
    const terms = (await exploreApi.terms()).items
    expect(terms[0]).toMatchObject({ year: 2027, half: 1, isCurrent: true })
    expect(terms[1]).toMatchObject({ year: 2026, half: 2, isCurrent: false })
    // 내 땅굴은 지난 학기 들판에 남아, 캠퍼스 · 층을 고르기 전에는 탐색이 막힌다
    expect(isNewTermPending()).toBe(true)
    expect(await codeOf(exploreApi.fieldStatuses(terms[0].id))).toBe('NEW_TERM_INCOMPLETE')
  })

  it('같은 학기를 두 번 열 수 없고(다른 관리자가 먼저 엶) 다음 학기가 아니면 열리지 않는다', async () => {
    expect(await codeOf(adminApi.openTerm({ year: 2027, half: 2 }))).toBe('TERM_NOT_NEXT')
    expect(await codeOf(adminApi.openTerm({ year: 2027, half: 3 as 1 }))).toBe('INVALID_INPUT')
    expect(await adminApi.openTerm({ year: 2027, half: 1 })).toMatchObject({ year: 2027, half: 1, isCurrent: true })
    expect(await codeOf(adminApi.openTerm({ year: 2027, half: 1 }))).toBe('TERM_NOT_NEXT')
    expect((await exploreApi.terms()).items.map((t) => `${t.year}-${t.half}`)).toEqual(['2027-1', '2026-2'])
  })
})
