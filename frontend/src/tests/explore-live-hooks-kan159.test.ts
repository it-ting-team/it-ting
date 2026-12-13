/**
 * KAN-159: 탐색 화면의 훅이 실시간 소식(FIELD_ENTRANCES_CHANGED)으로 들판을 다시 받는지 (목 서버 + 목 연결)
 * - useLiveField: 보고 있는 들판의 소식만, 모아서 한 번, 가려진 탭은 다시 보일 때, 다시 붙으면 한 번, 구역 수는 줄지 않음
 * - useFieldChanges: 새 이웃 토스트 문구 · 서 있던 땅굴이 사라짐(gone)
 * 명세: docs/api/05-explore-visit.md "실시간 소식", docs/spec/05-explore-visit.md 탐색 1
 */
import { createElement, type ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { FieldVM } from '../api/explore/mappers'

// 목 서버를 지연 없이 (api/config.ts 가 주소의 ?api= 를 읽음). 모듈을 불러오기 전에 둠
window.history.replaceState(null, '', '/?api=fast&rt=quiet')
const { exploreApi, exploreKeys, toField, useFieldChanges, useFieldEvents, useLiveField } = await import('../api/explore')
const { addMockNewcomer, removeMockEntrance } = await import('../api/explore/mock')
const { toDtoId } = await import('../api/common/ids')
const { mockEvents, startEventStream, stopEventStream } = await import('../realtime/events')
const { ExploreNote, useExploreNotePanel } = await import('../screens/burrow/ExploreNote')

const CUR = '2026 하반기'
const MINE = { termId: CUR, campusFloorId: '서울|2' }
const OTHER = { termId: CUR, campusFloorId: '서울|3' }
/** 소식을 모으는 시간 (시험에서는 짧게) */
const WAIT = 40
const dto = (p: { termId: string; campusFloorId: string }) => [toDtoId(p.termId), toDtoId(p.campusFloorId)] as const
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** 전역 설정과 같은 30초 (api/queryClient.ts): 받은 지 30초 안에는 화면을 다시 열어도 다시 받지 않음 */
const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })
/** 탐색 화면처럼: 들판을 받은 뒤(FieldGate)에 useFieldChanges 를 붙임. 화면 값은 <output> 의 data-* 로 읽음 */
const Inner = ({ field, seat, toast }: { field: FieldVM; seat?: number; toast: (m: string) => void }) => {
  const { gone } = useFieldChanges(field, seat ?? field.mySeat ?? 0, toast)
  return createElement('output', { 'data-gone': String(gone), 'data-count': field.residents.length, 'data-floor': field.floor.floor })
}
const Gate = ({ p, seat, toast }: { p: typeof MINE; seat?: number; toast: (m: string) => void }) => {
  const { field } = useLiveField(p, WAIT)
  return field ? createElement(Inner, { field, seat, toast }) : null
}
/** 로그인 영역처럼 (AppShell): 소식은 늘 받고(useFieldEvents), 탐색 화면은 show 일 때만 떠 있음 */
const Shell = ({ show, toast }: { show: boolean; toast: (m: string) => void }) => {
  useFieldEvents()
  return show ? createElement(Gate, { p: MINE, toast }) : null
}

function setup(place = MINE) {
  const qc = newClient()
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: qc }, children)
  // 앱에서는 로그인 영역의 useFieldEvents 와 탐색 화면의 useLiveField 가 함께 떠 있음
  const h = renderHook(({ p }: { p: typeof MINE }) => { useFieldEvents(); return useLiveField(p, WAIT) }, { wrapper, initialProps: { p: place } })
  const field = () => h.result.current.field!
  const loaded = () => waitFor(() => expect(h.result.current.field).toBeTruthy())
  return { qc, h, field, loaded }
}
const setHidden = (on: boolean) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => on })
  document.dispatchEvent(new Event('visibilitychange'))
}

afterEach(() => { cleanup(); stopEventStream(); setHidden(false); mockEvents.down(false); vi.restoreAllMocks() })

describe('useLiveField: 보는 동안 들판을 다시 받음', () => {
  it('보고 있는 들판에 새 이웃이 오면 새로고침 없이 들판에 나타남. 잇달아 와도 한 번만 다시 받음', async () => {
    startEventStream()
    const { field, loaded } = setup()
    await loaded()
    const before = field().residents.length
    const calls = vi.spyOn(exploreApi, 'field')
    const statuses = vi.spyOn(exploreApi, 'fieldStatuses')

    const made = [1, 2, 3].map(() => addMockNewcomer(...dto(MINE)))
    await waitFor(() => expect(field().residents.length).toBe(before + 3))
    expect(field().residents.map((r) => r.seat)).toEqual(expect.arrayContaining(made.map((m) => m.seat)))
    await sleep(WAIT * 3)
    expect(calls).toHaveBeenCalledTimes(1)
    expect(statuses).not.toHaveBeenCalled() // 층마다 땅굴 수는 받아 둔 것이 없으면 요청하지 않음 (캠퍼스-층 고르기를 열 때 받음)
  })

  it('층마다 땅굴 수를 받아 둔 화면이 있으면 그것도 같이 새로 받음', async () => {
    startEventStream()
    const { qc, loaded } = setup()
    await loaded()
    await qc.fetchQuery({ queryKey: exploreKeys.fieldStatuses(CUR), queryFn: () => exploreApi.fieldStatuses(toDtoId(CUR)) })
    addMockNewcomer(...dto(MINE))
    await waitFor(() => expect(qc.getQueryState(exploreKeys.fieldStatuses(CUR))?.isInvalidated).toBe(true))
  })

  it('다른 들판의 소식에는 다시 받지 않음 (그 들판의 받아 둔 값은 오래됨 표시만)', async () => {
    startEventStream()
    const { qc, loaded } = setup()
    await loaded()
    await qc.fetchQuery({ queryKey: exploreKeys.field(OTHER), queryFn: () => exploreApi.field(...dto(OTHER)) })
    const calls = vi.spyOn(exploreApi, 'field')

    addMockNewcomer(...dto(OTHER))
    await sleep(WAIT * 4)
    expect(calls).not.toHaveBeenCalled()
    expect(qc.getQueryState(exploreKeys.field(OTHER))?.isInvalidated).toBe(true)
    expect(qc.getQueryState(exploreKeys.field(MINE))?.isInvalidated).toBe(false)
  })

  it('탭이 가려져 있으면 받지 않고, 다시 보이면 한 번 받음', async () => {
    startEventStream()
    const { field, loaded } = setup()
    await loaded()
    const before = field().residents.length
    const calls = vi.spyOn(exploreApi, 'field')

    setHidden(true)
    addMockNewcomer(...dto(MINE)); addMockNewcomer(...dto(MINE))
    await sleep(WAIT * 4)
    expect(calls).not.toHaveBeenCalled()
    expect(field().residents.length).toBe(before)

    act(() => { setHidden(false) })
    await waitFor(() => expect(field().residents.length).toBe(before + 2))
    expect(calls).toHaveBeenCalledTimes(1)
  })

  it('끊긴 동안의 소식은 다시 오지 않으므로, 다시 붙으면 한 번 받음', async () => {
    startEventStream()
    const { field, loaded } = setup()
    await loaded()
    const before = field().residents.length
    await sleep(10) // 목 연결이 열림

    mockEvents.drop(30)
    addMockNewcomer(...dto(MINE)) // 끊긴 동안: 소식은 사라짐
    await waitFor(() => expect(field().residents.length).toBe(before + 1), { timeout: 4000 })
  })

  it('사라진 땅굴도 반영됨', async () => {
    startEventStream()
    const { field, loaded } = setup()
    await loaded()
    const target = field().residents.find((r) => !r.mine)!
    expect(removeMockEntrance(...dto(MINE), target.seat)).toBe(true)
    await waitFor(() => expect(field().residents.some((r) => r.seat === target.seat)).toBe(false))
  })

  it('보는 동안 구역 수는 줄지 않고, 늘어나는 것은 반영됨. 다른 들판으로 옮기면 그 들판 값', async () => {
    const { qc, h, field, loaded } = setup()
    await loaded()
    const base = qc.getQueryData<FieldVM>(exploreKeys.field(MINE))!
    const more = base.residents.slice(0, -1)
    act(() => { qc.setQueryData(exploreKeys.field(MINE), { ...base, zones: base.zones + 1 }) })
    await waitFor(() => expect(field().zones).toBe(base.zones + 1))
    // 맨 뒤 땅굴이 사라져 서버 값의 구역 수가 줄어도 화면의 구역 수는 그대로, 땅굴은 받은 대로
    act(() => { qc.setQueryData(exploreKeys.field(MINE), { ...base, residents: more, zones: base.zones }) })
    await waitFor(() => expect(field().residents).toHaveLength(more.length))
    expect(field().zones).toBe(base.zones + 1)

    h.rerender({ p: OTHER })
    await waitFor(() => expect(field().floor.floor).toBe(3))
    const other = qc.getQueryData<FieldVM>(exploreKeys.field(OTHER))!
    expect(field().zones).toBe(other.zones)
  })
})

describe('useFieldEvents: 탐색 화면 밖에서도 소식을 받아 받아 둔 들판을 오래됨으로 (PR #180 리뷰)', () => {
  const mount = () => {
    const qc = newClient()
    const toast = vi.fn()
    const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: qc }, children)
    const el = (show: boolean) => createElement(Shell, { show, toast })
    const view = render(el(true), { wrapper })
    const count = () => Number(screen.getByRole('status').dataset.count)
    const loaded = () => waitFor(() => expect(screen.queryByRole('status')).toBeTruthy())
    return { qc, toast, view, el, count, loaded }
  }

  it('탐색을 나간 동안 새 이웃이 오면, 받은 지 30초 안에 돌아와도 다시 받아 보임. 나가 있는 동안은 요청하지 않음', async () => {
    startEventStream()
    const { qc, toast, view, el, count, loaded } = mount()
    await loaded()
    const before = count()
    await sleep(10) // 목 연결이 열림

    view.rerender(el(false)) // 다른 화면으로 (로그인 영역은 그대로)
    const calls = vi.spyOn(exploreApi, 'field')
    addMockNewcomer(...dto(MINE))
    await sleep(WAIT * 3)
    expect(calls).not.toHaveBeenCalled()
    expect(qc.getQueryState(exploreKeys.field(MINE))?.isInvalidated).toBe(true)

    view.rerender(el(true)) // 탐색으로 돌아옴
    await waitFor(() => expect(count()).toBe(before + 1))
    expect(calls).toHaveBeenCalledTimes(1)
    expect(toast).not.toHaveBeenCalled() // 보는 동안 온 것이 아니라 토스트는 없음
  })

  it('보고 있는 동안에는 로그인 영역과 탐색 화면이 함께 받아도 들판을 한 번만 다시 받음', async () => {
    startEventStream()
    const { toast, count, loaded } = mount()
    await loaded()
    const before = count()
    await sleep(10)
    const calls = vi.spyOn(exploreApi, 'field')

    addMockNewcomer(...dto(MINE)); addMockNewcomer(...dto(MINE)); addMockNewcomer(...dto(MINE))
    await waitFor(() => expect(count()).toBe(before + 3))
    await sleep(WAIT * 3)
    expect(calls).toHaveBeenCalledTimes(1)
    expect(toast).toHaveBeenCalledTimes(1)
    expect(toast).toHaveBeenLastCalledWith('새 이웃 3명이 왔어요')
  })

  it('탐색 밖에서 끊겼다 다시 붙으면 받아 둔 들판 · 층마다 땅굴 수 전부가 오래됨 (요청 없음)', async () => {
    startEventStream()
    const { qc, view, el, loaded } = mount()
    await loaded()
    await qc.fetchQuery({ queryKey: exploreKeys.field(OTHER), queryFn: () => exploreApi.field(...dto(OTHER)) })
    await qc.fetchQuery({ queryKey: exploreKeys.fieldStatuses(CUR), queryFn: () => exploreApi.fieldStatuses(toDtoId(CUR)) })
    await sleep(10)

    view.rerender(el(false))
    const calls = vi.spyOn(exploreApi, 'field')
    mockEvents.drop(30)
    addMockNewcomer(...dto(OTHER)) // 끊긴 동안: 소식은 사라짐
    await waitFor(() => expect(qc.getQueryState(exploreKeys.field(OTHER))?.isInvalidated).toBe(true), { timeout: 4000 })
    expect(qc.getQueryState(exploreKeys.field(MINE))?.isInvalidated).toBe(true)
    expect(qc.getQueryState(exploreKeys.fieldStatuses(CUR))?.isInvalidated).toBe(true)
    expect(calls).not.toHaveBeenCalled()
  })
})

describe('useFieldChanges: 새 이웃 토스트 · 서 있던 땅굴이 사라짐', () => {
  /** 지금 목 서버의 들판 값 (화면이 받는 모양) */
  const get = async (p = MINE) => toField(await exploreApi.field(...dto(p)))
  const watch = (qc = newClient(), props: { p?: typeof MINE; seat?: number } = {}) => {
    const toast = vi.fn()
    const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: qc }, children)
    const el = (more: { p?: typeof MINE; seat?: number } = {}) => createElement(Gate, { p: MINE, ...props, ...more, toast })
    const view = render(el(), { wrapper })
    const out = () => screen.getByRole('status')
    const count = () => Number(out().dataset.count)
    const gone = () => out().dataset.gone === 'true'
    const loaded = () => waitFor(() => expect(screen.queryByRole('status')).toBeTruthy())
    return { qc, toast, view, el, out, count, gone, loaded }
  }

  it('처음 받은 값에는 토스트가 없고, 보는 동안 새 이웃 한 명이면 닉네임 · 여럿이면 수', async () => {
    startEventStream()
    const { toast, count, loaded } = watch()
    await loaded()
    const before = count()
    await sleep(WAIT * 2)
    expect(toast).not.toHaveBeenCalled()

    const one = addMockNewcomer(...dto(MINE))
    await waitFor(() => expect(count()).toBe(before + 1))
    expect(toast).toHaveBeenCalledTimes(1)
    expect(toast).toHaveBeenLastCalledWith(`새 이웃 ${one.nickname}님이 왔어요`)

    addMockNewcomer(...dto(MINE)); addMockNewcomer(...dto(MINE))
    await waitFor(() => expect(count()).toBe(before + 3))
    expect(toast).toHaveBeenLastCalledWith('새 이웃 2명이 왔어요')
    await sleep(WAIT * 3) // 같은 값으로 다시 그려도 또 띄우지 않음
    expect(toast).toHaveBeenCalledTimes(2)
  })

  it('탐색에 다시 들어와 받아 둔 옛 값 뒤에 새 값이 오는 것에는 토스트가 없음 (보는 동안 온 것이 아님)', async () => {
    const first = watch()
    await first.loaded()
    const before = first.count()
    first.view.unmount()

    addMockNewcomer(...dto(MINE)) // 탐색을 보고 있지 않은 동안
    await first.qc.invalidateQueries({ queryKey: exploreKeys.field(MINE), refetchType: 'none' })
    const again = watch(first.qc)
    await again.loaded()
    expect(again.count()).toBe(before) // 받아 둔 값이 먼저 보임
    await waitFor(() => expect(again.count()).toBe(before + 1))
    expect(again.toast).not.toHaveBeenCalled()
  })

  it('끊겼다 다시 붙어서 받은 새 이웃도 토스트로 알림', async () => {
    startEventStream()
    const { toast, count, loaded } = watch()
    await loaded()
    const before = count()
    await sleep(10) // 목 연결이 열림

    mockEvents.drop(30)
    const one = addMockNewcomer(...dto(MINE)) // 끊긴 동안: 소식은 사라짐
    await waitFor(() => expect(count()).toBe(before + 1), { timeout: 4000 })
    expect(toast).toHaveBeenCalledTimes(1)
    expect(toast).toHaveBeenLastCalledWith(`새 이웃 ${one.nickname}님이 왔어요`)
  })

  it('남의 땅굴이 사라진 것에는 토스트가 없음. 서 있던 땅굴이면 gone, 다른 땅굴로 옮기면 풀림', async () => {
    startEventStream()
    const first = await get()
    const [a, b] = first.residents.filter((r) => !r.mine)
    const { toast, view, el, count, gone, loaded } = watch(undefined, { seat: a.seat })
    await loaded()
    const before = count()

    removeMockEntrance(...dto(MINE), b.seat) // 서 있지 않은 땅굴
    await waitFor(() => expect(count()).toBe(before - 1))
    expect(gone()).toBe(false)

    removeMockEntrance(...dto(MINE), a.seat) // 서 있는 땅굴
    await waitFor(() => expect(count()).toBe(before - 2))
    expect(gone()).toBe(true)
    expect(toast).not.toHaveBeenCalled()

    view.rerender(el({ seat: first.mySeat! }))
    expect(gone()).toBe(false)
  })

  it('방노트: 서 있던 땅굴이 사라지면 "이 땅굴은 이사 갔어요"가 보이고 "땅굴 놀러가기"가 없음', async () => {
    const first = await get()
    const stood = first.residents.find((r) => !r.mine)!
    const Note = ({ here, gone }: { here: typeof stood | undefined; gone: boolean }) => {
      const panel = useExploreNotePanel(true)
      return createElement(ExploreNote, { panel, here, gone, onEnter: () => {}, neighbors: { residents: first.residents, label: '서울-2층', seat: stood.seat, onGo: () => {} } })
    }
    const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: new QueryClient() }, children)
    const view = render(createElement(Note, { here: stood, gone: false }), { wrapper })
    expect(screen.getByRole('button', { name: /땅굴 놀러가기/ })).toBeTruthy()

    view.rerender(createElement(Note, { here: undefined, gone: true }))
    expect(screen.getByRole('status').textContent).toContain('이 땅굴은 이사 갔어요')
    expect(screen.queryByRole('button', { name: /땅굴 놀러가기/ })).toBeNull()
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('빈 자리')

    // 빈 들판(처음부터 땅굴이 없음)은 예전 문구 그대로
    view.rerender(createElement(Note, { here: undefined, gone: false }))
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('빈 들판')
  })

  it('다른 들판으로 옮긴 것은 견주지 않음 (새 이웃 토스트 없음)', async () => {
    startEventStream()
    const { toast, view, el, out, gone, loaded } = watch()
    await loaded()
    view.rerender(el({ p: OTHER }))
    await waitFor(() => expect(out().dataset.floor).toBe('3'))
    await sleep(WAIT * 2)
    expect(toast).not.toHaveBeenCalled()
    expect(gone()).toBe(false)
  })
})
