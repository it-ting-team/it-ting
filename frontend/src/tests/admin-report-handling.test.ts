/**
 * 관리자 – 신고 처리 화면: 마지막 페이지의 대상을 모두 처리해 페이지 수가 줄어도 남은 대상으로 돌아오는지
 * 목 서버를 그대로 써서 화면 → 훅 → 목 서버 → 응답 → 화면까지 한 번에 본다 (?api=fast)
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from './memoryRouter'
import { createElement as h } from 'react'
import ReportHandling from '../screens/admin/ReportHandling'
import { reportTargetStore, type MockReportTarget } from '../data/reportTargets'

beforeAll(() => { sessionStorage.setItem('digul.api.knobs', 'fast') })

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
})
