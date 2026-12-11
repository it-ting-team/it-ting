/**
 * 관리자 – 신고 처리 화면: 마지막 페이지의 대상을 모두 처리해 페이지 수가 줄어도 남은 대상으로 돌아오는지,
 * 신고당한 사람을 눌러 사용자 조치(정지 · 해제)를 하는지, 사용자 신고의 자세히 보기에 "신고당한 사람"이 보이는지
 * 목 서버를 그대로 써서 화면 → 훅 → 목 서버 → 응답 → 화면까지 한 번에 본다 (?api=fast)
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from './memoryRouter'
import { createElement as h } from 'react'
import ReportHandling from '../screens/admin/ReportHandling'
import { reportTargetStore, type MockReportTarget } from '../data/reportTargets'
import { suspensionStore } from '../data/suspensions'

beforeAll(() => { sessionStorage.setItem('digul.api.knobs', 'fast') })
afterEach(cleanup)

/** 신고가 한 건씩 달린 글 n개. 번호가 클수록 최근에 신고받았다 (1번이 목록의 맨 끝) */
function targets(n: number): MockReportTarget[] {
  return Array.from({ length: n }, (_, i): MockReportTarget => {
    const no = i + 1
    const at = `2026-11-${String(no).padStart(2, '0')}T01:00:00Z`
    return {
      targetType: 'POST', targetId: no, state: 'PUBLIC', postId: no, ownerId: 'ha',
      versions: [{ version: 1, title: `신고받은 글 ${no}`, content: '본문', createdAt: at }],
      reports: [{ id: no, reason: 'SPAM', detail: null, targetVersion: 1, createdAt: at, closing: null }],
      restores: [],
    }
  })
}
const rows = () => document.querySelectorAll('tbody tr').length

describe('신고 처리', () => {
  it('2페이지의 마지막 대상을 처리하면 1페이지로 돌아옴 (1페이지의 옛 캐시가 있어도)', async () => {
    reportTargetStore.set({ list: targets(21) })
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(h(QueryClientProvider, { client: qc }, h(MemoryRouter, null, h(ReportHandling))))

    // 1페이지(20개)를 먼저 받아 캐시에 둔다 → 2페이지(1개)
    await waitFor(() => expect(rows()).toBe(20))
    fireEvent.click(screen.getByRole('button', { name: '다음' }))
    await waitFor(() => expect(rows()).toBe(1))
    expect(screen.getByText('신고받은 글 1')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: '문제없음' }))
    fireEvent.change(screen.getByPlaceholderText('예: 외부 판매 링크 반복'), { target: { value: '문제없는 글' } })
    fireEvent.click(screen.getAllByRole('button', { name: '문제없음' }).find((b) => b.getAttribute('type') === 'submit')!)

    // 빈 2페이지에 남지 않고, 남은 20개가 보인다
    await waitFor(() => expect(rows()).toBe(20))
    expect(screen.queryByText('처리할 신고가 없어요.')).toBeNull()
    // 1페이지를 다시 받으면 페이지가 하나뿐이라 넘기는 버튼이 사라진다
    await waitFor(() => expect(screen.queryByRole('button', { name: '다음' })).toBeNull())
  })

  it('신고당한 사람을 누르면 사용자 조치가 열리고, 7일 정지와 해제를 함', async () => {
    reportTargetStore.set({ list: targets(2) })
    suspensionStore.set({ seq: 1, list: [
      { id: 1, userId: 'ha', reason: '스팸·홍보: 반복된 홍보 글', startsAt: '2026-10-01T02:00:00Z', endsAt: '2026-10-08T02:00:00Z', liftedAt: null, liftReason: null },
    ] })
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(h(QueryClientProvider, { client: qc }, h(MemoryRouter, null, h(ReportHandling))))
    await waitFor(() => expect(rows()).toBe(2))

    fireEvent.click(screen.getAllByTitle('사용자 조치 열기')[0])
    const dialog = await screen.findByRole('dialog')
    // 지난 정지 이력과 받은 신고(이 사람의 글 2개)
    await within(dialog).findByText('스팸·홍보: 반복된 홍보 글')
    await within(dialog).findByText('신고받은 글 2')
    expect(within(dialog).getByText('끝남')).toBeTruthy()

    fireEvent.change(within(dialog).getByLabelText('정지 사유'), { target: { value: 'ABUSE' } })
    fireEvent.change(within(dialog).getByPlaceholderText('예: 외부 판매 링크 반복'), { target: { value: '댓글 도배' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '7일 정지' }))
    await within(dialog).findByText('욕설·비하·괴롭힘: 댓글 도배')
    expect(within(dialog).getByText(/^정지 중 · /)).toBeTruthy()
    expect(within(dialog).queryByRole('button', { name: '7일 정지' })).toBeNull()
    // 목록의 이력 숫자도 다시 받는다
    await waitFor(() => expect(screen.getAllByText(/정지 2번/).length).toBeGreaterThan(0))

    const liftButton = within(dialog).getByRole('button', { name: '정지 해제' }) as HTMLButtonElement
    expect(liftButton.disabled).toBe(true)
    fireEvent.change(within(dialog).getByPlaceholderText('예: 신고 내용을 다시 확인함'), { target: { value: '다시 확인함' } })
    fireEvent.click(liftButton)
    await within(dialog).findByText('다시 확인함')
    expect(within(dialog).getByText('해제')).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: '7일 정지' })).toBeTruthy()

    // 받은 신고 한 건 → 그 신고의 자세히 보기
    fireEvent.click(within(dialog).getAllByRole('button', { name: '자세히' })[0])
    await screen.findByText('신고 자세히')
    expect(screen.queryByText('사용자 조치')).toBeNull()
    await waitFor(() => expect(within(screen.getByRole('dialog')).getAllByText('신고받은 글 2').length).toBeGreaterThan(0))
  })

  it('사용자 신고는 표와 자세히 보기에서 신고한 사람이 아닌 "신고당한 사람"으로 보임', async () => {
    reportTargetStore.set({ list: [{
      targetType: 'MEMBER', targetId: 9003, state: 'PUBLIC', postId: null, ownerId: 'seobeok',
      versions: [],
      reports: [{ id: 1, reason: 'ETC', detail: '채팅에서 계속 말을 걸어요', targetVersion: null, createdAt: '2026-11-15T06:00:00Z', closing: null }],
      restores: [],
    }] })
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(h(QueryClientProvider, { client: qc }, h(MemoryRouter, null, h(ReportHandling))))
    await waitFor(() => expect(rows()).toBe(1))

    expect(screen.getByRole('columnheader', { name: '신고당한 사람' })).toBeTruthy()
    expect(screen.queryByRole('columnheader', { name: '쓴 사람' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '자세히' }))
    const dialog = await screen.findByRole('dialog')
    await within(dialog).findByText('사용자 · 신고당한 사람 서벅이')
    expect(within(dialog).queryByText(/쓴 사람/)).toBeNull()
  })
})
