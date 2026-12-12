/**
 * 땅굴 벽지 직접 고르기 (KAN-161, 명세 04 "꾸미기 모드")
 * - 벽지 코드: 서버로는 앱 벽지 id 를 대문자로 바꾼 코드만 보내고, 받을 때 소문자로 바꿔 찾는다. 모르는 코드는 "고르지 않음"
 * - 목 서버 PATCH /me/burrow: wallpaper 키를 꼭 보냄(null = 자동), 코드는 모양만 봄. 저장하면 내 땅굴 · 남이 보는 내 땅굴에 같이 나옴
 * - 꾸미기 화면: "두더지 | 벽지" 탭, 고르면 저장 전에도 방에 바로 보임, 취소하면 원래 벽지, 바꾼 채 닫으면 저장 전 확인(00 공통 18),
 *   "저장하기"는 바뀐 값의 API 만 부름(두더지 → 벽지 순서), 실패하면 꾸미기 모드에 남음
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement as h } from 'react'
import { MemoryRouter } from './memoryRouter'
import { WALLPAPERS, wallpaperOf } from '../data/wallpapers'
import { WALLPAPER_CODE, wallpaperCodeOf, wallpaperIdOfCode } from '../api/common/wallpaperCodes'
import { MOLE_ITEMS } from '../data/moleItems'
import type { RoomStyle } from '../data/roomStyle'

// 3D 방은 WebGL 이 없으니 가짜로 바꾸고, 화면이 방에 넘기는 값(벽지 · 꾸미기 값)만 기록
const shown: { wallpaper?: string; style?: RoomStyle | null }[] = []
vi.mock('../components/RoomView', () => ({
  default: (p: { wallpaper?: string; style?: RoomStyle | null }) => {
    shown.push({ wallpaper: p.wallpaper, style: p.style })
    return null
  },
}))
afterEach(() => { cleanup(); vi.restoreAllMocks() })
beforeEach(() => {
  shown.length = 0
  sessionStorage.clear(); localStorage.clear(); sessionStorage.setItem('digul.api.knobs', 'fast')
  vi.resetModules()
})

const STARS = 'wallpaper_02_stars', FOREST = 'wallpaper_07_forest'
const lastWall = () => shown.at(-1)?.wallpaper

describe('벽지 코드 ↔ 앱 벽지 id', () => {
  it('보낼 때 대문자, 받을 때 소문자. 벽지 8종 모두 서버가 받는 모양(영어 대문자 · 숫자 · 밑줄 30자 이하)', () => {
    expect(WALLPAPERS.length).toBe(8)
    for (const w of WALLPAPERS) {
      const code = wallpaperCodeOf(w.id)!
      expect(code).toMatch(WALLPAPER_CODE)
      expect(wallpaperIdOfCode(code)).toBe(w.id)
    }
    expect(wallpaperCodeOf(STARS)).toBe('WALLPAPER_02_STARS')
  })
  it('"자동"(null)은 null 로 보내고, null · 모르는 코드는 고르지 않은 것으로 받음', () => {
    expect(wallpaperCodeOf(null)).toBeNull()
    expect(wallpaperIdOfCode(null)).toBeNull()
    expect(wallpaperIdOfCode(undefined)).toBeNull()
    expect(wallpaperIdOfCode('')).toBeNull()
    expect(wallpaperIdOfCode('WALLPAPER_99_NONE')).toBeNull()
  })
})

describe('목 서버: PATCH /me/burrow', () => {
  it('저장하면 저장한 값을 주고, 내 땅굴(GET /me/burrow)과 남이 보는 내 땅굴(GET /users/{userId}/burrow)에 같이 나옴', async () => {
    const burrow = (await import('../api/burrow/mock')).mock
    const { userBurrowDto } = await import('../api/explore/mock')
    expect((await burrow.myBurrow()).wallpaper).toBeNull()
    expect(userBurrowDto('me').wallpaper).toBeNull()

    expect(await burrow.updateBurrow({ wallpaper: 'WALLPAPER_02_STARS' })).toEqual({ wallpaper: 'WALLPAPER_02_STARS' })
    expect((await burrow.myBurrow()).wallpaper).toBe('WALLPAPER_02_STARS')
    expect(userBurrowDto('me').wallpaper).toBe('WALLPAPER_02_STARS')
    // 다른 사람의 땅굴은 그대로
    expect(userBurrowDto('yerin').wallpaper).toBeNull()

    expect(await burrow.updateBurrow({ wallpaper: null })).toEqual({ wallpaper: null })
    expect((await burrow.myBurrow()).wallpaper).toBeNull()
    expect(userBurrowDto('me').wallpaper).toBeNull()
  })

  it('wallpaper 키가 빠지거나 코드 모양이 틀리면 400 INVALID_INPUT 과 fields, 저장하지 않음', async () => {
    const burrow = (await import('../api/burrow/mock')).mock
    await burrow.updateBurrow({ wallpaper: 'WALLPAPER_03_FLOWER' })
    const bad = [{}, { wallpaper: 'wallpaper_02_stars' }, { wallpaper: 'WALLPAPER-02' }, { wallpaper: '' }, { wallpaper: 'A'.repeat(31) }, { wallpaper: 7 }]
    for (const body of bad) {
      await expect(burrow.updateBurrow(body as never)).rejects.toMatchObject({ status: 400, code: 'INVALID_INPUT', fields: [{ field: 'wallpaper' }] })
    }
    expect((await burrow.myBurrow()).wallpaper).toBe('WALLPAPER_03_FLOWER')
  })

  it('모양만 맞으면 목록에 없는 코드도 저장하고(서버와 같음), 앱은 고르지 않은 것으로 읽음', async () => {
    const burrow = (await import('../api/burrow/mock')).mock
    const { toMyBurrow } = await import('../api/burrow/mappers')
    await burrow.updateBurrow({ wallpaper: 'WALLPAPER_99_NONE' })
    const dto = await burrow.myBurrow()
    expect(dto.wallpaper).toBe('WALLPAPER_99_NONE')
    expect(toMyBurrow(dto).wallpaperId).toBeNull()
  })
})

describe('꾸미기 화면: 벽지 탭', () => {
  /** 내 땅굴을 꾸미기 모드로 띄움. 목 서버와 화면이 같은 모듈을 쓰게 여기서 불러옴 */
  async function openDecor() {
    const burrow = (await import('../api/burrow/mock')).mock
    const MyBurrow = (await import('../screens/burrow/MyBurrow')).default
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(h(QueryClientProvider, { client: qc }, h(MemoryRouter, { initialEntries: ['/burrow?mode=decor'] }, h(MyBurrow))))
    await waitFor(() => expect(screen.getByRole('complementary', { name: '땅굴 꾸미기' })).toBeTruthy(), { timeout: 4000 })
    return burrow
  }
  const panel = () => screen.queryByRole('complementary', { name: '땅굴 꾸미기' })
  const openWallTab = () => fireEvent.click(screen.getByRole('tab', { name: '벽지' }))
  const pick = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }))
  const save = () => fireEvent.click(screen.getByRole('button', { name: '저장하기' }))

  it('"자동"과 벽지 8종이 있고, 처음에는 저장된 값("자동")이 골라져 있음', async () => {
    await openDecor()
    openWallTab()
    expect(screen.getByRole('tab', { name: '벽지' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('button', { name: /^자동/ }).getAttribute('aria-pressed')).toBe('true')
    for (const w of WALLPAPERS) expect(screen.getByRole('button', { name: w.name_ko }).getAttribute('aria-pressed')).toBe('false')
  })

  it('벽지를 고르면 저장하기 전에도 방에 넘어가는 벽지가 바뀌고, 벽 색은 그 벽지의 견본 색', async () => {
    const burrow = await openDecor()
    const auto = lastWall()
    expect(auto).not.toBe(STARS)
    openWallTab()
    pick('별자리')
    expect(lastWall()).toBe(STARS)
    expect(shown.at(-1)?.style?.wall).toBe(wallpaperOf(STARS).avg_color_srgb)
    expect(screen.getByRole('button', { name: '별자리' }).getAttribute('aria-pressed')).toBe('true')
    // "자동"을 다시 고르면 대표 관심사로 계산한 벽지로
    pick(/^자동/)
    expect(lastWall()).toBe(auto)
    // 아직 저장하지 않음
    expect((await burrow.myBurrow()).wallpaper).toBeNull()
  })

  it('바꾼 채 취소하면 저장 전 확인을 띄우고, 나가면 들어오기 전 벽지로 돌아가며 저장하지 않음', async () => {
    const burrow = await openDecor()
    const wall = vi.spyOn(burrow, 'updateBurrow')
    const auto = lastWall()
    openWallTab()
    pick('숲')
    expect(lastWall()).toBe(FOREST)
    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    expect(screen.getByText('아직 저장되지 않았습니다')).toBeTruthy()
    expect(panel()).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '나가기' }))
    await waitFor(() => expect(panel()).toBeNull())
    expect(lastWall()).toBe(auto)
    expect(wall).not.toHaveBeenCalled()
    expect((await burrow.myBurrow()).wallpaper).toBeNull()
  })

  it('벽지만 바꾸고 저장하면 PATCH /me/burrow 만 부르고(두더지 저장은 안 부름), 내 땅굴로 돌아가 그 벽지가 보임', async () => {
    const burrow = await openDecor()
    const mole = vi.spyOn(burrow, 'updateMole'), wall = vi.spyOn(burrow, 'updateBurrow')
    openWallTab()
    pick('숲')
    save()
    await waitFor(() => expect(panel()).toBeNull())
    expect(wall).toHaveBeenCalledTimes(1)
    expect(wall).toHaveBeenCalledWith({ wallpaper: 'WALLPAPER_07_FOREST' })
    expect(mole).not.toHaveBeenCalled()
    expect(lastWall()).toBe(FOREST)
    expect((await burrow.myBurrow()).wallpaper).toBe('WALLPAPER_07_FOREST')
    const { userBurrowDto } = await import('../api/explore/mock')
    expect(userBurrowDto('me').wallpaper).toBe('WALLPAPER_07_FOREST')
  })

  it('두더지만 바꾸고 저장하면 PATCH /me/mole 만 부름', async () => {
    const burrow = await openDecor()
    const mole = vi.spyOn(burrow, 'updateMole'), wall = vi.spyOn(burrow, 'updateBurrow')
    fireEvent.click(screen.getByRole('button', { name: MOLE_ITEMS.find((x) => x.part === '머리')!.name }))
    save()
    await waitFor(() => expect(panel()).toBeNull())
    expect(mole).toHaveBeenCalledTimes(1)
    expect(wall).not.toHaveBeenCalled()
  })

  it('둘 다 바꾸면 두더지 → 벽지 순서로 저장', async () => {
    const burrow = await openDecor()
    const mole = vi.spyOn(burrow, 'updateMole'), wall = vi.spyOn(burrow, 'updateBurrow')
    fireEvent.click(screen.getByRole('button', { name: MOLE_ITEMS.find((x) => x.part === '머리')!.name }))
    openWallTab()
    pick('별자리')
    save()
    await waitFor(() => expect(panel()).toBeNull())
    expect(mole).toHaveBeenCalledTimes(1)
    expect(wall).toHaveBeenCalledTimes(1)
    expect(mole.mock.invocationCallOrder[0]).toBeLessThan(wall.mock.invocationCallOrder[0])
    expect(lastWall()).toBe(STARS)
  })

  it('바꾼 것이 없으면 저장 API 를 부르지 않고 내 땅굴로 돌아감', async () => {
    const burrow = await openDecor()
    const mole = vi.spyOn(burrow, 'updateMole'), wall = vi.spyOn(burrow, 'updateBurrow')
    save()
    await waitFor(() => expect(panel()).toBeNull())
    expect(mole).not.toHaveBeenCalled()
    expect(wall).not.toHaveBeenCalled()
  })

  /** 두더지 저장을 붙잡아 두었다가 풀어 줌: 응답을 기다리는 사이에 일어나는 일을 시험 */
  function holdMole(burrow: { updateMole: (...a: never[]) => Promise<unknown> }) {
    let release = () => {}
    const real = burrow.updateMole.bind(burrow)
    const mole = vi.spyOn(burrow, 'updateMole').mockImplementationOnce(async (...a: never[]) => {
      await new Promise<void>((r) => { release = r })
      return real(...a)
    })
    const settle = async () => { release(); await mole.mock.results[0]?.value; await new Promise((r) => setTimeout(r, 30)) }
    return { mole, settle }
  }
  const changeBoth = () => {
    fireEvent.click(screen.getByRole('button', { name: MOLE_ITEMS.find((x) => x.part === '머리')!.name }))
    openWallTab()
    pick('별자리')
    save()
  }

  it('두더지 저장을 기다리는 사이 계정이 바뀌면 벽지 저장을 보내지 않음 (새 계정의 벽지를 덮어쓰지 않게)', async () => {
    const burrow = await openDecor()
    const { newSession } = await import('../api/queryClient')
    const { mole, settle } = holdMole(burrow as never)
    const wall = vi.spyOn(burrow, 'updateBurrow')
    changeBoth()
    await waitFor(() => expect(mole).toHaveBeenCalledTimes(1))
    newSession()
    await settle()
    expect(wall).not.toHaveBeenCalled()
  })

  it('두더지 저장을 기다리는 사이 화면을 떠나면 벽지 저장을 보내지 않음', async () => {
    const burrow = await openDecor()
    const { mole, settle } = holdMole(burrow as never)
    const wall = vi.spyOn(burrow, 'updateBurrow')
    changeBoth()
    await waitFor(() => expect(mole).toHaveBeenCalledTimes(1))
    cleanup()
    await settle()
    expect(wall).not.toHaveBeenCalled()
  })

  it('벽지 저장이 실패하면 꾸미기 모드에 남고, 다시 저장하면 벽지만 다시 부름', async () => {
    const burrow = await openDecor()
    const mole = vi.spyOn(burrow, 'updateMole')
    const wall = vi.spyOn(burrow, 'updateBurrow').mockRejectedValueOnce(new Error('저장 실패'))
    fireEvent.click(screen.getByRole('button', { name: MOLE_ITEMS.find((x) => x.part === '머리')!.name }))
    openWallTab()
    pick('숲')
    save()
    await waitFor(() => expect(wall).toHaveBeenCalledTimes(1))
    // 저장 버튼이 다시 눌리는 상태가 될 때까지 (실패 처리 끝)
    await waitFor(() => expect((screen.getByRole('button', { name: '저장하기' }) as HTMLButtonElement).disabled).toBe(false))
    expect(panel()).toBeTruthy()
    expect(lastWall()).toBe(FOREST)
    expect(mole).toHaveBeenCalledTimes(1)
    expect((await burrow.myBurrow()).wallpaper).toBeNull()

    save()
    await waitFor(() => expect(panel()).toBeNull())
    // 두더지는 이미 저장돼 "바뀐 것"에서 빠짐 → 벽지만 다시
    expect(mole).toHaveBeenCalledTimes(1)
    expect(wall).toHaveBeenCalledTimes(2)
    expect((await burrow.myBurrow()).wallpaper).toBe('WALLPAPER_07_FOREST')
  })
})
