/**
 * 남의 땅굴 방문 남기기 (KAN-141, POST /api/v1/burrows/{burrowId}/visits) · 내 땅굴의 "방문자수" 배지 (GET /me/burrow/today-visitors)
 * - 방문자 뷰는 땅굴을 다 받은 뒤 한 번만 부른다. StrictMode 의 두 번 실행 · 다시 받기에도 한 번
 * - 채팅 요청 화면은 같은 GET /users/{userId}/burrow 로 사람 정보만 보므로 부르지 않는다
 * - 목 서버는 받아 준다 (없는 땅굴은 404 BURROW_NOT_FOUND)
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { StrictMode, createElement as h, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from './memoryRouter'

vi.mock('../three/HoleFieldCanvas', () => ({ default: () => null }))
// 방 그림은 빼고 위에 얹는 버튼 · 배지(children)만 그린다
vi.mock('../components/RoomView', () => ({ default: ({ children }: { children?: ReactNode }) => children ?? null }))
beforeAll(() => { window.history.replaceState(null, '', '/?api=fast') }) // 목 서버 지연 없이
afterEach(cleanup)
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); sessionStorage.setItem('digul.api.knobs', 'fast'); sessionStorage.setItem('digul.auth', 'member'); vi.resetModules() })

function mount(node: ReactNode, url: string, params: Record<string, string> = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(h(StrictMode, null, h(QueryClientProvider, { client: qc }, h(MemoryRouter, { initialEntries: [url], params }, node))))
  return qc
}

describe('방문자 뷰의 방문 남기기', () => {
  it('땅굴을 받은 뒤 한 번만 부르고, 다시 받아도 또 부르지 않는다', async () => {
    const { mock } = await import('../api/explore/mock')
    const { toDtoId } = await import('../api/common/ids')
    const record = vi.spyOn(mock, 'recordVisit')
    const VisitBurrow = (await import('../screens/burrow/VisitBurrow')).default
    const qc = mount(h(VisitBurrow), '/burrow/yerin', { userId: 'yerin' })

    await screen.findByRole('button', { name: /접기/ }, { timeout: 8000 })
    await waitFor(() => expect(record).toHaveBeenCalledTimes(1))
    expect(record).toHaveBeenCalledWith(toDtoId('b-yerin'))

    await qc.invalidateQueries()
    await screen.findByRole('button', { name: /접기/ })
    await new Promise((r) => setTimeout(r, 50))
    expect(record).toHaveBeenCalledTimes(1)
  }, 15000)

  it('실패해도 화면은 그대로다 (조용히 넘어감)', async () => {
    const { mock } = await import('../api/explore/mock')
    const record = vi.spyOn(mock, 'recordVisit').mockRejectedValue(new Error('끊김'))
    const VisitBurrow = (await import('../screens/burrow/VisitBurrow')).default
    mount(h(VisitBurrow), '/burrow/yerin', { userId: 'yerin' })

    await waitFor(() => expect(record).toHaveBeenCalledTimes(1), { timeout: 8000 })
    expect(await screen.findByRole('button', { name: /접기/ })).toBeTruthy()
  }, 15000)
})

describe('채팅 요청 화면', () => {
  it('요청 상대의 땅굴 정보를 받아도 방문은 남기지 않는다', async () => {
    const { mock } = await import('../api/explore/mock')
    const read = vi.spyOn(mock, 'userBurrow')
    const record = vi.spyOn(mock, 'recordVisit')
    const Chat = (await import('../screens/chat/Chat')).default
    mount(h(Chat, { requests: true }), '/chat/requests')

    await waitFor(() => expect(read).toHaveBeenCalled(), { timeout: 8000 })
    await new Promise((r) => setTimeout(r, 50))
    expect(record).not.toHaveBeenCalled()
  }, 15000)
})

describe('목 서버', () => {
  it('방문 남기기를 받고 data 없이 답한다. 없는 땅굴은 404 BURROW_NOT_FOUND', async () => {
    const { mock } = await import('../api/explore/mock')
    const { toDtoId } = await import('../api/common/ids')
    await expect(mock.recordVisit(toDtoId('b-yerin'))).resolves.toBeNull()
    await expect(mock.recordVisit(toDtoId('b-nobody'))).rejects.toMatchObject({ status: 404, code: 'BURROW_NOT_FOUND' })
  })
})

describe('내 땅굴의 방문자수 배지', () => {
  it('오늘 방문자 수를 "방문자수 N명"으로 보이고, 누르면 "매일 초기화" 안내가 뜨고 다시 누르면 닫힌다', async () => {
    const { mock } = await import('../api/burrow/mock')
    vi.spyOn(mock, 'todayVisitors').mockResolvedValue({ count: 7 })
    const MyBurrow = (await import('../screens/burrow/MyBurrow')).default
    mount(h(MyBurrow), '/burrow')

    const badge = await screen.findByRole('button', { name: '방문자수 7명' }, { timeout: 8000 })
    expect(badge.textContent).toContain('방문자수')
    expect(screen.queryByRole('tooltip')).toBeNull()
    badge.click()
    expect((await screen.findByRole('tooltip')).textContent).toBe('방문자수는 매일 초기화됩니다')
    badge.click()
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
  }, 15000)

  it('수를 받지 못하면 배지를 그리지 않는다', async () => {
    const { mock } = await import('../api/burrow/mock')
    vi.spyOn(mock, 'todayVisitors').mockRejectedValue(new Error('끊김'))
    const MyBurrow = (await import('../screens/burrow/MyBurrow')).default
    mount(h(MyBurrow), '/burrow')

    await screen.findByText(/단골/, undefined, { timeout: 8000 })
    await new Promise((r) => setTimeout(r, 100))
    expect(screen.queryByRole('button', { name: /방문자수/ })).toBeNull()
  }, 15000)
})
