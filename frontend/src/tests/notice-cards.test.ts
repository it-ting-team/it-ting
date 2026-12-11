/**
 * 새 알림 카드 · 알림 소리 (KAN-130, 명세 09 "알림 – 새 알림 카드" · 10 알림 설정 "알림 소리")
 * - 실시간 소식 NOTIFICATION_CREATED(새 알림 한 줄)가 오면 카드가 뜨고 차임이 울린다
 * - 띄우지 않는 경우: 숨은 탭 · 이미 읽은 알림 · 지금 보고 있는 대화방의 새 메시지
 * - 3장까지, 같은 알림은 그 카드를 바꾼다. 누르면 이동 + 읽음, ×는 닫기만
 * - "알림 소리" 스위치는 이 브라우저에만 저장, 기본 켜짐
 */
import { createElement as h, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from './memoryRouter'

// 목 서버를 지연 없이 (api/config.ts 가 주소의 ?api= 를 읽음). 모듈을 불러오기 전에 둠
window.history.replaceState(null, '', '/?api=fast&rt=quiet')
const { NOTICE_CARD_MAX, NOTICE_CARD_MS, dropNoticeCard, isViewingChatRoom, pushNoticeCard, shouldShowNoticeCard } = await import('../lib/noticeCards')
const sound = await import('../lib/noticeSound')
const { toAppNotice, NOTIFICATION_CREATED } = await import('../api/notifications')
const { pushMockNotification, notificationDto } = await import('../api/notifications/mock')
const N = await import('../data/notifications')
const { mockEvents, startEventStream, stopEventStream } = await import('../realtime/events')
const { useLocation } = await import('../lib/nav')
const NoticeCards = (await import('../components/NoticeCards')).default
const Modal = (await import('../components/Modal')).default
type NotificationDto = import('../api/notifications').NotificationDto

const dto = (o: Partial<NotificationDto> = {}): NotificationDto => ({
  id: 7201, type: 'POST_COMMENTED', category: 'COMMUNITY',
  actor: { id: 52, nickname: '새벽산책', profileImageUrl: null, mole: { head: null, face: null, neck: null, hand: null }, campusName: '서울', generation: 14, floor: 2, isWithdrawn: false } as NotificationDto['actor'],
  target: { type: 'POST', id: 204, title: '토요일 아침 한강 러닝', startsAt: null },
  isRead: false, createdAt: '2026-12-11T02:00:00Z', ...o,
})
const chatDto = (roomId: number, o: Partial<NotificationDto> = {}) =>
  dto({ id: 7300, type: 'CHAT_MESSAGE_RECEIVED', category: 'CHAT', target: { type: 'CHAT_ROOM', id: roomId, title: null, startsAt: null }, ...o })

let visibility: DocumentVisibilityState = 'visible'
Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility })

describe('카드를 띄울지', () => {
  const here = { pathname: '/board', visible: true }
  it('보고 있는 탭의 안 읽은 알림은 띄운다', () => {
    expect(shouldShowNoticeCard(dto(), here)).toBe(true)
  })
  it('숨은 탭이면 띄우지 않는다', () => {
    expect(shouldShowNoticeCard(dto(), { ...here, visible: false })).toBe(false)
  })
  it('이미 읽은 알림이면 띄우지 않는다', () => {
    expect(shouldShowNoticeCard(dto({ isRead: true }), here)).toBe(false)
  })
  it('지금 보고 있는 대화방의 새 메시지는 띄우지 않고, 다른 대화방 · 다른 화면이면 띄운다', () => {
    expect(shouldShowNoticeCard(chatDto(15), { pathname: '/chat/15', visible: true })).toBe(false)
    expect(shouldShowNoticeCard(chatDto(15), { pathname: '/chat/15/', visible: true })).toBe(false)
    expect(shouldShowNoticeCard(chatDto(15), { pathname: '/chat/16', visible: true })).toBe(true)
    expect(shouldShowNoticeCard(chatDto(15), { pathname: '/chat', visible: true })).toBe(true)
    expect(shouldShowNoticeCard(chatDto(15), { pathname: '/chat/151', visible: true })).toBe(true)
  })
  it('대화방을 보고 있어도 새 메시지가 아닌 알림(대화 요청 수락)은 띄운다', () => {
    const accepted = chatDto(15, { type: 'CHAT_REQUEST_ACCEPTED' })
    expect(isViewingChatRoom('/chat/15', accepted)).toBe(false)
    expect(shouldShowNoticeCard(accepted, { pathname: '/chat/15', visible: true })).toBe(true)
  })
})

describe('카드 목록', () => {
  const notice = (id: number) => toAppNotice(dto({ id }))
  it('소식의 값이 알림 목록과 같은 문구 · 갈 곳으로 카드에 들어간다', () => {
    const [card] = pushNoticeCard([], toAppNotice(dto()), 1)
    expect(card).toMatchObject({ id: '7201', seq: 1 })
    expect(card.notice).toMatchObject({ kind: '게시판', title: '내 글에 댓글이 달렸어요', sub: '‘토요일 아침 한강 러닝’ · 새벽산책님', to: '/board/204', unread: true })
  })
  it(`${NOTICE_CARD_MAX}장을 넘으면 오래된 것부터 빠진다`, () => {
    let cards = pushNoticeCard([], notice(1), 1)
    cards = pushNoticeCard(cards, notice(2), 2)
    cards = pushNoticeCard(cards, notice(3), 3)
    cards = pushNoticeCard(cards, notice(4), 4)
    expect(cards.map((c) => c.id)).toEqual(['2', '3', '4'])
  })
  it('같은 알림이 다시 오면 장수는 그대로고 그 자리의 내용과 seq 가 바뀐다', () => {
    let cards = pushNoticeCard([], notice(1), 1)
    cards = pushNoticeCard(cards, notice(2), 2)
    const again = toAppNotice(dto({ id: 1, actor: { ...dto().actor!, nickname: '모카' } }))
    cards = pushNoticeCard(cards, again, 3)
    expect(cards.map((c) => [c.id, c.seq])).toEqual([['1', 3], ['2', 2]])
    expect(cards[0].notice.sub).toContain('모카님')
  })
  it('닫으면 그 카드만 빠진다', () => {
    const cards = pushNoticeCard(pushNoticeCard([], notice(1), 1), notice(2), 2)
    expect(dropNoticeCard(cards, '1').map((c) => c.id)).toEqual(['2'])
  })
})

describe('알림 소리 스위치', () => {
  beforeEach(() => localStorage.clear())
  it('값이 없으면 켜짐', () => {
    expect(sound.noticeSoundOn()).toBe(true)
  })
  it('끄고 켠 값이 이 브라우저에 저장된다', () => {
    sound.setNoticeSound(false)
    expect(sound.noticeSoundOn()).toBe(false)
    expect(localStorage.getItem('digul.noticeSound.v1')).toBe('off')
    sound.setNoticeSound(true)
    expect(sound.noticeSoundOn()).toBe(true)
  })
  it('저장소가 막혀 있어도 오류 없이 켜짐으로 본다', () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    expect(() => sound.setNoticeSound(false)).not.toThrow()
    expect(sound.noticeSoundOn()).toBe(true)
    get.mockRestore(); set.mockRestore()
  })
})

/** Web Audio 대역: 만든 발진기 수와 resume 호출을 센다 */
function fakeAudio(state: 'running' | 'suspended', resume: () => Promise<void> = () => Promise.resolve()) {
  const made = { oscillators: 0, started: 0, resumed: 0 }
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() })
  class Ctx {
    state = state
    currentTime = 0
    destination = {}
    createOscillator() { made.oscillators++; return { type: 'sine', frequency: param(), connect: vi.fn(), start: () => { made.started++ }, stop: vi.fn() } }
    createGain() { return { gain: param(), connect: vi.fn() } }
    resume() { made.resumed++; return resume() }
  }
  ;(window as unknown as { AudioContext?: unknown }).AudioContext = Ctx
  return made
}
const noAudio = () => { delete (window as unknown as { AudioContext?: unknown }).AudioContext; delete (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext }

describe('차임', () => {
  beforeEach(() => sound.resetNoticeSoundForTest())
  afterEach(() => { noAudio(); sound.resetNoticeSoundForTest() })
  it('소리를 낼 수 있으면 두 음을 울린다', () => {
    const made = fakeAudio('running')
    expect(sound.playNoticeChime()).toBe(true)
    expect(made).toMatchObject({ oscillators: 2, started: 2 })
  })
  it('이 브라우저가 소리를 만들 수 없으면 조용히 false', () => {
    noAudio()
    expect(sound.playNoticeChime()).toBe(false)
  })
  it('브라우저가 소리를 막으면 오류 없이 넘어간다', async () => {
    const made = fakeAudio('suspended', () => Promise.reject(new Error('NotAllowedError')))
    expect(() => sound.playNoticeChime()).not.toThrow()
    await Promise.resolve(); await Promise.resolve()
    expect(made).toMatchObject({ resumed: 1, started: 0 })
  })
  it('막혀 있던 소리가 한참 뒤에야 풀리면 울리지 않는다', async () => {
    let release: () => void = () => {}
    const made = fakeAudio('suspended', () => new Promise<void>((r) => { release = r }))
    const now = vi.spyOn(Date, 'now')
    now.mockReturnValue(1_000)
    sound.playNoticeChime()
    now.mockReturnValue(10_000)
    release()
    await Promise.resolve(); await Promise.resolve()
    expect(made.started).toBe(0)
  })
})

/* ===== 화면 ===== */
function Where() { return h('output', { 'data-testid': 'where' }, useLocation().pathname) }
/** 화면을 그리고 목 연결이 열릴 때까지 기다린다 (열리기 전에 보낸 소식은 사라진다) */
async function show(at = '/board') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const tree: ReactNode = h(QueryClientProvider, { client: qc }, h(MemoryRouter, { initialEntries: [at] }, h(NoticeCards), h(Where)))
  startEventStream()
  const view = render(tree)
  await waitFor(() => expect(mockEvents.openCount).toBe(1))
  return view
}
const cardTitles = () => screen.queryAllByRole('button').filter((b) => b.getAttribute('aria-label') !== '알림 닫기').map((b) => b.querySelector('strong')?.textContent)

describe('새 알림 카드 (화면)', () => {
  let chime: ReturnType<typeof fakeAudio>
  beforeEach(() => {
    visibility = 'visible'
    localStorage.clear()
    sound.resetNoticeSoundForTest()
    chime = fakeAudio('running')
    N.markAllNoticesRead()
  })
  afterEach(() => { cleanup(); stopEventStream(); vi.useRealTimers(); noAudio() })

  it('새 알림이 오면 카드가 뜨고 차임이 울린다', async () => {
    await show()
    await act(async () => { pushMockNotification('POST_COMMENTED', { actorId: 'yerin', targetId: 'p6' }) })
    await waitFor(() => expect(screen.getByText(/내 글에 댓글이 달렸어요/)).toBeTruthy())
    expect(screen.getByRole('status', { name: '새 알림' })).toBeTruthy()
    expect(chime.started).toBe(2)
  })

  it('"알림 소리"를 끄면 카드는 뜨고 소리는 나지 않는다', async () => {
    sound.setNoticeSound(false)
    await show()
    await act(async () => { pushMockNotification('POST_LIKED', { actorId: 'mingu', targetId: 'p6' }) })
    await waitFor(() => expect(screen.getByText(/내 글에 좋아요가 눌렸어요/)).toBeTruthy())
    expect(chime.started).toBe(0)
  })

  it('숨은 탭에서는 카드도 소리도 없고, 다시 보여도 쌓아 둔 카드가 뜨지 않는다', async () => {
    await show()
    visibility = 'hidden'
    await act(async () => { pushMockNotification('POST_COMMENTED', { actorId: 'yerin', targetId: 'p6' }) })
    visibility = 'visible'
    await act(async () => { pushMockNotification('GUESTBOOK_ENTRY_CREATED', { actorId: 'ha' }) })
    await waitFor(() => expect(screen.getByText(/방명록에 새 글이 남겨졌어요/)).toBeTruthy())
    expect(screen.queryByText(/내 글에 댓글이 달렸어요/)).toBeNull()
    expect(chime.started).toBe(2)
  })

  it('지금 보고 있는 대화방의 새 메시지는 띄우지 않고, 다른 화면에서는 띄운다', async () => {
    const view = await show('/chat/15')
    await act(async () => { mockEvents.emit(NOTIFICATION_CREATED, chatDto(15)) })
    await act(async () => { mockEvents.emit(NOTIFICATION_CREATED, chatDto(16, { id: 7301 })) })
    await waitFor(() => expect(cardTitles()).toHaveLength(1))
    expect(chime.started).toBe(2)
    view.unmount()
    stopEventStream()
    await show('/board')
    await act(async () => { mockEvents.emit(NOTIFICATION_CREATED, chatDto(15)) })
    await waitFor(() => expect(cardTitles()).toEqual(['채팅 알림: 새 메시지가 도착했어요']))
  })

  it('같은 대화방의 다음 메시지(목 서버)는 카드를 더하지 않고 다시 울린다', async () => {
    await show()
    await act(async () => { pushMockNotification('CHAT_MESSAGE_RECEIVED', { actorId: 'mingu', targetId: 'r-mingu' }) })
    await waitFor(() => expect(cardTitles()).toHaveLength(1))
    await act(async () => { N.addNotice({ type: 'CHAT_MESSAGE_RECEIVED', actorId: 'mingu', targetId: 'r-mingu', at: Date.now() + 1000 }) })
    await waitFor(() => expect(chime.started).toBe(4))
    expect(cardTitles()).toHaveLength(1)
  })

  it(`연달아 오면 ${NOTICE_CARD_MAX}장까지만 보인다`, async () => {
    await show()
    for (const id of [1, 2, 3, 4]) await act(async () => { mockEvents.emit(NOTIFICATION_CREATED, dto({ id, target: { type: 'POST', id, title: `글 ${id}`, startsAt: null } })) })
    await waitFor(() => expect(cardTitles()).toHaveLength(NOTICE_CARD_MAX))
    expect(screen.queryByText(/‘글 1’/)).toBeNull()
    expect(screen.getByText(/‘글 4’/)).toBeTruthy()
  })

  it('카드를 누르면 그 알림의 화면으로 가고 읽음 처리, 카드는 사라진다', async () => {
    await show()
    let made: ReturnType<typeof pushMockNotification> = null
    await act(async () => { made = pushMockNotification('POST_COMMENTED', { actorId: 'yerin', targetId: 'p6' }) })
    const title = await screen.findByText(/내 글에 댓글이 달렸어요/)
    await act(async () => { fireEvent.click(title.closest('button')!) })
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe(toAppNotice(notificationDto(made!)).to))
    expect(screen.queryByText(/내 글에 댓글이 달렸어요/)).toBeNull()
    await waitFor(() => expect(N.noticeStore.get().list.find((n) => n.id === made!.id)?.readAt).not.toBeNull())
  })

  it('×는 닫기만 하고 읽음으로 바꾸지 않는다', async () => {
    await show()
    let made: ReturnType<typeof pushMockNotification> = null
    await act(async () => { made = pushMockNotification('POST_COMMENTED', { actorId: 'yerin', targetId: 'p6' }) })
    await screen.findByText(/내 글에 댓글이 달렸어요/)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '알림 닫기' })) })
    expect(screen.queryByText(/내 글에 댓글이 달렸어요/)).toBeNull()
    expect(screen.getByTestId('where').textContent).toBe('/board')
    expect(N.noticeStore.get().list.find((n) => n.id === made!.id)?.readAt).toBeNull()
  })

  it(`${NOTICE_CARD_MS / 1000}초 뒤 사라지고, 마우스를 올린 동안은 남는다`, async () => {
    await show()
    await act(async () => { mockEvents.emit(NOTIFICATION_CREATED, dto()) })
    const title = await screen.findByText(/내 글에 댓글이 달렸어요/)
    vi.useFakeTimers()
    const card = title.closest('button')!.parentElement!
    // 타이머는 진짜 시계로 이미 걸려 있다 → 마우스를 올려 멈춘 뒤 가짜 시계로 다시 센다
    act(() => { fireEvent.mouseEnter(card) })
    act(() => { vi.advanceTimersByTime(NOTICE_CARD_MS * 2) })
    expect(screen.queryByText(/내 글에 댓글이 달렸어요/)).not.toBeNull()
    act(() => { fireEvent.mouseLeave(card) })
    act(() => { vi.advanceTimersByTime(NOTICE_CARD_MS - 100) })
    expect(screen.queryByText(/내 글에 댓글이 달렸어요/)).not.toBeNull()
    act(() => { vi.advanceTimersByTime(200) })
    expect(screen.queryByText(/내 글에 댓글이 달렸어요/)).toBeNull()
  })

  it('마우스가 나가도 초점이 카드에 있으면 남고, 초점이 나가도 마우스가 올라가 있으면 남는다', async () => {
    await show()
    await act(async () => { mockEvents.emit(NOTIFICATION_CREATED, dto()) })
    const title = await screen.findByText(/내 글에 댓글이 달렸어요/)
    vi.useFakeTimers()
    const main = title.closest('button')!
    const card = main.parentElement!
    const close = screen.getByRole('button', { name: '알림 닫기' })
    act(() => { fireEvent.mouseEnter(card) })
    act(() => { main.focus() })
    // 마우스만 나감 → 초점이 남아 있어 세지 않는다
    act(() => { fireEvent.mouseLeave(card) })
    act(() => { vi.advanceTimersByTime(NOTICE_CARD_MS * 2) })
    expect(screen.queryByText(/내 글에 댓글이 달렸어요/)).not.toBeNull()
    // 카드 안에서 초점이 옮겨 가는 것은 나간 것이 아니다
    act(() => { close.focus() })
    act(() => { vi.advanceTimersByTime(NOTICE_CARD_MS * 2) })
    expect(screen.queryByText(/내 글에 댓글이 달렸어요/)).not.toBeNull()
    // 마우스가 올라가 있으면 초점이 나가도 세지 않는다
    act(() => { fireEvent.mouseEnter(card) })
    act(() => { close.blur() })
    act(() => { vi.advanceTimersByTime(NOTICE_CARD_MS * 2) })
    expect(screen.queryByText(/내 글에 댓글이 달렸어요/)).not.toBeNull()
    // 둘 다 나가면 그때부터 5초
    act(() => { fireEvent.mouseLeave(card) })
    act(() => { vi.advanceTimersByTime(NOTICE_CARD_MS - 100) })
    expect(screen.queryByText(/내 글에 댓글이 달렸어요/)).not.toBeNull()
    act(() => { vi.advanceTimersByTime(200) })
    expect(screen.queryByText(/내 글에 댓글이 달렸어요/)).toBeNull()
  })

  it('팝업이 열려 앱 바탕(#root)이 막혀 있어도 카드를 누를 수 있다 (바탕 밖 body 아래에 그린다)', async () => {
    const root = document.body.appendChild(document.createElement('div'))
    root.id = 'root'
    try {
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      const tree: ReactNode = h(QueryClientProvider, { client: qc }, h(MemoryRouter, { initialEntries: ['/board'] },
        h(NoticeCards), h(Where), h(Modal, { open: true, onClose: () => {}, label: '시험 팝업', children: h('button', { type: 'button' }, '팝업 안 버튼') })))
      startEventStream()
      render(tree, { container: root })
      await waitFor(() => expect(mockEvents.openCount).toBe(1))
      expect(root.hasAttribute('inert')).toBe(true)
      let made: ReturnType<typeof pushMockNotification> = null
      await act(async () => { made = pushMockNotification('POST_COMMENTED', { actorId: 'yerin', targetId: 'p6' }) })
      const title = await screen.findByText(/내 글에 댓글이 달렸어요/)
      const area = screen.getByRole('status', { name: '새 알림' })
      expect(area.parentElement).toBe(document.body)
      expect(area.closest('[inert]')).toBeNull()
      // 카드로 간 초점을 팝업이 되가져가지 않는다
      const button = title.closest('button')!
      act(() => { button.focus() })
      expect(document.activeElement).toBe(button)
      await act(async () => { fireEvent.click(button) })
      await waitFor(() => expect(screen.getByTestId('where').textContent).toBe(toAppNotice(notificationDto(made!)).to))
    } finally {
      cleanup()
      root.remove()
    }
  })
})
