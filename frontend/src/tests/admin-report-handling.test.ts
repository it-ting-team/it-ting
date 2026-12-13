/**
 * 관리자 – 신고 처리 화면: 마지막 페이지의 대상을 모두 처리해 페이지 수가 줄어도 남은 대상으로 돌아오는지,
 * 신고당한 사람을 눌러 사용자 조치(정지 · 해제)를 하는지, 사용자 신고의 자세히 보기에 "신고당한 사람"이 보이는지,
 * 자세히 보기의 신고마다 신고한 사람이 보이고 눌러서 사용자 조치로 가는지 (KAN-160)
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
import { ME_ID } from '../data/mock'
import { userDisplay } from '../api/common/mockPeople'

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
      reports: [{ id: no, reporterId: 'mingu', reason: 'SPAM', detail: null, targetVersion: 1, createdAt: at, closing: null }],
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
      reports: [{ id: 1, reporterId: 'yejin', reason: 'ETC', detail: '채팅에서 계속 말을 걸어요', targetVersion: null, createdAt: '2026-11-15T06:00:00Z', closing: null }],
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

describe('신고한 사람 (명세 신고 처리 6, KAN-160)', () => {
  /** 신고 두 건이 달린 글: 서벅이가 낸 것, 낸 뒤 탈퇴한 사람이 낸 것 */
  const reported = (ownerId: string): MockReportTarget => ({
    targetType: 'POST', targetId: 1, state: 'PUBLIC', postId: 1, ownerId,
    versions: [{ version: 1, title: '신고받은 글', content: '본문', createdAt: '2026-11-01T01:00:00Z' }],
    reports: [
      { id: 1, reporterId: 'seobeok', reason: 'SPAM', detail: null, targetVersion: 1, createdAt: '2026-11-02T01:00:00Z', closing: null },
      { id: 2, reporterId: 'gone', reason: 'ABUSE', detail: null, targetVersion: 1, createdAt: '2026-11-03T01:00:00Z', closing: null },
    ],
    restores: [],
  })
  const open = async (target: MockReportTarget) => {
    reportTargetStore.set({ list: [target] })
    suspensionStore.set({ seq: 0, list: [] })
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(h(QueryClientProvider, { client: qc }, h(MemoryRouter, null, h(ReportHandling))))
    await waitFor(() => expect(rows()).toBe(1))
    // 대상 목록에는 신고한 사람 칸이 없다
    expect(screen.queryByRole('columnheader', { name: '신고한 사람' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '자세히' }))
    const dialog = await screen.findByRole('dialog')
    await within(dialog).findByRole('columnheader', { name: '신고한 사람' })
    return dialog
  }

  it('자세히 보기의 신고마다 닉네임과 소속이 보이고, 탈퇴한 사람은 "탈퇴한 사용자"로 보임', async () => {
    const dialog = await open(reported('ha'))
    const d = userDisplay('seobeok')
    expect(d.generation).not.toBeNull()

    expect(within(dialog).getByRole('button', { name: '서벅이' })).toBeTruthy()
    expect(within(dialog).getByText(`SSAFY ${d.generation}기 · ${d.campusName} · ${d.floor}층`)).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: '탈퇴한 사용자' })).toBeTruthy()
    // 칸의 순서: 신고한 때 다음
    expect(within(dialog).getAllByRole('columnheader').map((x) => x.textContent)).toEqual(
      ['버전', '내용', '쓴 때', '신고한 때', '신고한 사람', '사유', '본 버전', '처리'])
  })

  it('신고한 사람을 누르면 자세히 보기가 닫히고 그 사람의 사용자 조치가 열림. 받은 신고 표에는 신고한 사람 칸이 없음', async () => {
    const dialog = await open(reported('ha'))
    fireEvent.click(within(dialog).getByRole('button', { name: '서벅이' }))

    await screen.findByText('사용자 조치')
    expect(screen.queryByText('신고 자세히')).toBeNull()
    const userDialog = screen.getByRole('dialog')
    await within(userDialog).findByText('서벅이')
    await within(userDialog).findByText('받은 신고가 없어요.')
    expect(within(userDialog).queryByRole('columnheader', { name: '신고한 사람' })).toBeNull()
  })

  it('내가 신고당한 대상이면 신고한 사람이 보이지 않음', async () => {
    const dialog = await open(reported(ME_ID))
    expect(within(dialog).getAllByText('볼 수 없어요').length).toBe(2)
    expect(within(dialog).getAllByText('내가 신고당한 대상이에요').length).toBe(2)
    expect(within(dialog).queryByRole('button', { name: '서벅이' })).toBeNull()
    expect(within(dialog).queryByRole('button', { name: '탈퇴한 사용자' })).toBeNull()
    // 신고의 나머지 내용은 그대로 보인다
    expect(within(dialog).getByText('스팸·홍보')).toBeTruthy()
  })

  it('신고당한 사람을 알 수 없는 대상(지워진 방명록 글)이면 신고한 사람이 보이지 않음', async () => {
    // 쓴 사람이나 땅굴 주인이 지운 방명록 글: 줄이 없어 누가 썼는지 모른다 (내가 쓴 글일 수 있다)
    const dialog = await open({
      targetType: 'GUESTBOOK', targetId: 2, state: 'DELETED', postId: null, ownerId: null,
      versions: [{ version: 1, title: null, content: '놀러 왔어요', createdAt: '2026-11-01T01:00:00Z' }],
      reports: [{ id: 1, reporterId: 'seobeok', reason: 'SPAM', detail: null, targetVersion: null, createdAt: '2026-11-02T01:00:00Z', closing: null }],
      restores: [],
    })
    expect(within(dialog).getByText(/신고당한 사람 알 수 없음/)).toBeTruthy()
    expect(within(dialog).getAllByText('볼 수 없어요').length).toBe(1)
    expect(within(dialog).getByText('신고당한 사람을 알 수 없는 대상이에요')).toBeTruthy()
    expect(within(dialog).queryByText('내가 신고당한 대상이에요')).toBeNull()
    expect(within(dialog).queryByRole('button', { name: '서벅이' })).toBeNull()
    // 신고의 나머지 내용은 그대로 보인다
    expect(within(dialog).getByText('스팸·홍보')).toBeTruthy()
  })
})
