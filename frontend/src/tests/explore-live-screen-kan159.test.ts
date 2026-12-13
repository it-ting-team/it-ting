/**
 * KAN-159: 마을 탐험 화면이 3D 장면을 다시 만들 때(구역이 새로 켜짐) 두더지가 서 있던 자리를 지키는지 (PR #180 리뷰)
 * - 서 있던 땅굴이 사라진 뒤(또는 같은 때에) 구역이 늘어 장면을 다시 만들어도 두더지는 그 자리에 서고, 그 입구를 남기라고 장면에 넘긴다.
 *   방노트의 "이 땅굴은 이사 갔어요"도 그대로다 (명세 05 탐색 1: 그 입구는 두더지가 다른 땅굴로 옮길 때까지 남는다)
 * - 처음 열 때 · 다른 들판으로 옮길 때만 처음 자리(주소의 seat → 내 자리 → 첫 이웃)를 쓴다
 * 3D 장면(three/holeField.ts)은 WebGL 이라 여기서 돌리지 못한다. 장면 대신 "장면을 만들 때 넘겨받은 값"을 적어 두는 가짜를 쓴다:
 * 넘긴 keepSeat 으로 구멍을 실제로 남기는지(holeField 의 keptSeat)는 화면에서 확인해야 한다
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { createElement as h, useEffect } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from './memoryRouter'

type SceneProps = { fieldKey: string; occupied: number[]; startSeat: number; keepSeat?: number | null; events: { onStand?: (n: number) => void } }
/** made: 장면을 새로 만들 때마다(fieldKey 가 바뀔 때) 그때 넘겨받은 값. 실제 HoleFieldCanvas 도 장면을 만들 때의 값만 읽는다 */
const scene = vi.hoisted(() => ({
  made: [] as { key: string; startSeat: number; keepSeat: number | null; occupied: number[] }[],
  events: null as null | { onStand?: (n: number) => void },
}))
vi.mock('../three/HoleFieldCanvas', async () => {
  const { useEffect: useSceneEffect } = await import('react')
  function FakeHoleFieldCanvas(p: SceneProps) {
    useSceneEffect(() => {
      scene.made.push({ key: p.fieldKey, startSeat: p.startSeat, keepSeat: p.keepSeat ?? null, occupied: p.occupied })
    }, [p.fieldKey]) // 장면을 새로 만들 때만: 그때의 값을 적음
    useSceneEffect(() => { scene.events = p.events })
    return null
  }
  return { default: FakeHoleFieldCanvas }
})
vi.mock('../components/RoomView', () => ({ default: () => null }))

const CUR = '2026 하반기'
/** 목 서버에서 25번 자리까지 찬 들판 (구역 1개). 한 명이 더 오면 26번 자리 → 구역이 하나 더 켜짐. 내 땅굴은 없는 들판 */
const FULL = { termId: CUR, campusFloorId: '서울|12' }
const MINE = { termId: CUR, campusFloorId: '서울|2' }
const urlOf = (p: typeof FULL) => `/burrow/explore?floor=${encodeURIComponent(`${p.termId}|${p.campusFloorId}`)}`

let stopStream = () => {}
const nav: { go: (to: string) => void } = { go: () => {} }

beforeAll(() => {
  window.history.replaceState(null, '', '/?api=fast&rt=quiet') // 목 서버 지연 없이
  if (!('ResizeObserver' in window)) {
    (window as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  }
})
beforeEach(() => {
  sessionStorage.clear(); localStorage.clear()
  sessionStorage.setItem('digul.api.knobs', 'fast'); sessionStorage.setItem('digul.auth', 'member')
  scene.made = []; scene.events = null
  vi.resetModules()
})
afterEach(() => { cleanup(); stopStream(); stopStream = () => {} })

/** 마을 탐험을 그 들판으로 열고, 목 서버 · 들판 값을 다루는 도우미를 줌 */
async function open(place = FULL) {
  const ExploreDesigns = (await import('../screens/burrow/explore-designs/ExploreDesigns')).default
  const { useNavigate } = await import('@/lib/nav')
  const { exploreApi, toField } = await import('../api/explore')
  const M = await import('../api/explore/mock')
  const { toDtoId } = await import('../api/common/ids')
  const RT = await import('../realtime/events')
  RT.startEventStream()
  stopStream = () => RT.stopEventStream()
  const dto = (p: typeof FULL) => [toDtoId(p.termId), toDtoId(p.campusFloorId)] as const
  const Grab = () => { const go = useNavigate(); useEffect(() => { nav.go = go }); return null }
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })
  render(h(QueryClientProvider, { client: qc }, h(MemoryRouter, { initialEntries: [urlOf(place)] }, h(Grab), h(ExploreDesigns))))
  await waitFor(() => expect(scene.made).toHaveLength(1), { timeout: 8000 })
  const field = toField(await exploreApi.field(...dto(place)))
  return {
    field,
    stand: (n: number) => act(() => { scene.events!.onStand!(n) }),
    newcomer: (p = place) => M.addMockNewcomer(...dto(p)),
    leave: (n: number, p = place) => M.removeMockEntrance(...dto(p), n),
    /** 장면이 n 번째로 만들어질 때까지 (소식을 2초 모은 뒤 들판을 다시 받음) */
    madeTimes: (n: number) => waitFor(() => expect(scene.made).toHaveLength(n), { timeout: 8000 }),
  }
}
const goneNote = () => screen.queryAllByRole('status').some((el) => el.textContent?.includes('이 땅굴은 이사 갔어요'))

describe('마을 탐험: 장면을 다시 만들 때 서 있던 자리', () => {
  it('서 있던 땅굴이 사라지고 같은 때에 구역이 늘면, 새 장면도 그 자리에서 시작하고 그 입구를 남김', async () => {
    const { field, stand, newcomer, leave, madeTimes } = await open()
    expect(field.zones).toBe(1)
    expect(scene.made[0].startSeat).toBe(field.residents[0].seat) // 처음 열 때: 내 땅굴이 없는 들판이라 첫 이웃
    expect(scene.made[0].keepSeat).toBeNull()
    const stood = field.residents.find((r) => !r.mine && r.seat !== scene.made[0].startSeat)!
    stand(stood.seat)

    expect(leave(stood.seat)).toBe(true)
    expect(newcomer().seat).toBe(26) // 26번 자리 → 구역 2
    await madeTimes(2)
    const again = scene.made[1]
    expect(again.key).not.toBe(scene.made[0].key)
    expect(again.occupied).not.toContain(stood.seat)
    expect(again.startSeat).toBe(stood.seat)
    expect(again.keepSeat).toBe(stood.seat)

    stand(again.startSeat) // 새 장면이 다 불러오면 서 있는 자리를 알림 (holeField 의 onStand)
    expect(goneNote()).toBe(true)
    expect(screen.queryByRole('button', { name: /땅굴 놀러가기/ })).toBeNull()
  }, 30000)

  it('서 있던 땅굴이 먼저 사라지고 나중에 구역이 늘어도 그 자리와 "이 땅굴은 이사 갔어요"가 그대로', async () => {
    const { field, stand, newcomer, leave, madeTimes } = await open()
    const stood = field.residents.find((r) => !r.mine && r.seat !== scene.made[0].startSeat)!
    stand(stood.seat)

    leave(stood.seat)
    await waitFor(() => expect(goneNote()).toBe(true), { timeout: 8000 })
    expect(scene.made).toHaveLength(1) // 구역은 그대로라 장면은 다시 만들지 않음

    newcomer()
    await madeTimes(2)
    expect(scene.made[1].startSeat).toBe(stood.seat)
    expect(scene.made[1].keepSeat).toBe(stood.seat)
    stand(scene.made[1].startSeat)
    expect(goneNote()).toBe(true)
  }, 30000)

  it('서 있는 땅굴이 그대로면 구역이 늘어도 그 자리에서 시작하고 남길 입구는 없음', async () => {
    const { field, stand, newcomer, madeTimes } = await open()
    const stood = field.residents.find((r) => !r.mine && r.seat !== scene.made[0].startSeat)!
    stand(stood.seat)
    newcomer()
    await madeTimes(2)
    expect(scene.made[1].startSeat).toBe(stood.seat)
    expect(scene.made[1].keepSeat).toBeNull()
    expect(goneNote()).toBe(false)
  }, 30000)

  it('다른 들판으로 옮기면 그 들판의 처음 자리(내 자리)에서 시작하고 남길 입구는 없음', async () => {
    const { field, stand, leave, madeTimes } = await open()
    const stood = field.residents.find((r) => !r.mine && r.seat !== scene.made[0].startSeat)!
    stand(stood.seat)
    leave(stood.seat)
    await waitFor(() => expect(goneNote()).toBe(true), { timeout: 8000 })

    act(() => { nav.go(urlOf(MINE)) })
    await madeTimes(2)
    expect(scene.made[1].key.startsWith(`${MINE.termId}|${MINE.campusFloorId}`)).toBe(true)
    expect(scene.made[1].startSeat).toBe(13) // 목 서버의 내 자리 (data/field.ts MY_SEAT)
    expect(scene.made[1].keepSeat).toBeNull()
    expect(goneNote()).toBe(false)
  }, 30000)
})

describe('마을지도: 서 있던 땅굴이 사라지고 구역이 늘어도 자리가 그대로', () => {
  // 마을지도는 3D 장면이 없어 다시 만드는 일이 없다 (두더지 자리는 화면 상태). 같은 경우에 자리가 바뀌지 않는지만 본다.
  // 지도 위 구멍 · 두더지 그림은 들판 배치 파일을 받아야 그려져서(jsdom 에서는 못 받음) 방노트로 확인
  it('같은 때에 사라지고 구역이 늘어도 "이 땅굴은 이사 갔어요"가 그대로이고 새 이웃 토스트가 뜸', async () => {
    const ExploreDesigns = (await import('../screens/burrow/explore-designs/ExploreDesigns')).default
    const M = await import('../api/explore/mock')
    const { toDtoId } = await import('../api/common/ids')
    const RT = await import('../realtime/events')
    RT.startEventStream()
    stopStream = () => RT.stopEventStream()
    const at = [toDtoId(FULL.termId), toDtoId(FULL.campusFloorId)] as const
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })
    render(h(QueryClientProvider, { client: qc }, h(MemoryRouter, { initialEntries: [`${urlOf(FULL)}&design=b&seat=5`] }, h(ExploreDesigns))))
    expect(await screen.findByRole('button', { name: /땅굴 놀러가기/ }, { timeout: 8000 })).toBeTruthy() // 5번 땅굴에 서 있음

    expect(M.removeMockEntrance(...at, 5)).toBe(true)
    const made = M.addMockNewcomer(...at)
    expect(made.seat).toBe(26)
    expect(await screen.findByText(`새 이웃 ${made.nickname}님이 왔어요`, {}, { timeout: 8000 })).toBeTruthy()
    expect(goneNote()).toBe(true)
    expect(screen.queryByRole('button', { name: /땅굴 놀러가기/ })).toBeNull()
    expect(scene.made).toHaveLength(0) // 3D 장면은 쓰지 않음
  }, 30000)
})
