/**
 * 그래픽 가속 안내 팝업 (KAN-115, components/GpuNotice.tsx · lib/gpuNotice.ts)
 * 감지(lib/graphicsTier.ts)는 한 번만 계산해서 캐시하므로 여기서는 결과를 바꿔 끼움
 */
import { createElement as h } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from './memoryRouter'

const env = vi.hoisted(() => ({ tier: 'software' as 'gpu' | 'software', chrome: true, edge: false }))
vi.mock('../lib/graphicsTier', () => ({
  detectGraphics: () => ({ tier: env.tier, renderer: 'test' }),
  isGoogleChrome: () => env.chrome,
  browserSettings: () => env.edge
    ? { name: 'Edge', url: 'edge://settings/system', menu: '설정 → 시스템 및 성능', toggle: '사용 가능한 경우 그래픽 가속 사용' }
    : { name: 'Chrome', url: 'chrome://settings/system', menu: '설정 → 시스템', toggle: '가능한 경우 그래픽 가속 사용' },
}))

const { default: GpuNotice } = await import('../components/GpuNotice')
const { KEY_DISMISS, KEY_SEEN_SOFT, gpuDemo, useGpuPopupOpen } = await import('../lib/gpuNotice')

/** 둘러보기 쪽에서 보는 값 (MyBurrow 가 useGpuPopupOpen 으로 기다림) */
let seen: boolean[] = []
function Probe() { seen.push(useGpuPopupOpen()); return null }

const mount = (path = '/burrow') => render(h(MemoryRouter, { initialEntries: [path] }, h(GpuNotice), h(Probe)))
const lastSeen = () => seen[seen.length - 1]

beforeEach(() => {
  localStorage.clear()
  env.tier = 'software'; env.chrome = true; env.edge = false
  seen = []
  history.replaceState(null, '', '/burrow')
})
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('그래픽 가속 팝업', () => {
  it('가속이 꺼졌으면 3D 화면 가운데에 팝업을 띄우고, 둘러보기는 기다린다', () => {
    mount()
    const dlg = screen.getByRole('dialog', { name: '땅굴이 느리게 움직이나요?' })
    expect(dlg.getAttribute('aria-modal')).toBe('true')
    expect(screen.getByText('chrome://settings/system')).toBeTruthy()
    expect(screen.getByRole('img').getAttribute('alt')).toContain('가능한 경우 그래픽 가속 사용')
    expect(lastSeen()).toBe(true)
  })

  it('"이대로 볼게요"를 누르면 닫히고 기억한다. 둘러보기가 이어서 뜰 수 있다', () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: '이대로 볼게요' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(localStorage.getItem(KEY_DISMISS)).toBe('1')
    expect(lastSeen()).toBe(false)
    cleanup(); seen = []
    mount()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('Esc 도 "이대로 볼게요"와 같다', () => {
    mount()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(localStorage.getItem(KEY_DISMISS)).toBe('1')
  })

  it('가속이 켜져 있으면 띄우지 않는다', () => {
    env.tier = 'gpu'
    mount()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(lastSeen()).toBe(false)
  })

  it('3D 가 없는 화면(글쓰기 등)에서는 띄우지 않는다', () => {
    mount('/board/write')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(lastSeen()).toBe(false)
  })

  it('Chrome 이 아니면 그림 없이 그 브라우저의 글 안내만', () => {
    env.chrome = false; env.edge = true
    mount()
    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.getByText('edge://settings/system')).toBeTruthy()
    expect(screen.getByText('사용 가능한 경우 그래픽 가속 사용')).toBeTruthy()
  })

  it('주소 복사', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    mount()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '주소 복사' })) })
    expect(writeText).toHaveBeenCalledWith('chrome://settings/system')
    expect(screen.getByRole('button', { name: '복사했어요' })).toBeTruthy()
  })

  it('지난번엔 꺼져 있었는데 지금 켜져 있으면 "선명해졌어요" 한 번', () => {
    vi.useFakeTimers()
    localStorage.setItem(KEY_SEEN_SOFT, '1')
    localStorage.setItem(KEY_DISMISS, '1')
    env.tier = 'gpu'
    mount()
    expect(screen.getByRole('status').textContent).toContain('그래픽 가속이 켜졌어요')
    expect(localStorage.getItem(KEY_SEEN_SOFT)).toBeNull()
    expect(localStorage.getItem(KEY_DISMISS)).toBeNull()
    act(() => { vi.advanceTimersByTime(4000) })
    expect(screen.queryByRole('status')).toBeNull()
  })
})

describe('시연용 ?gpu=soft', () => {
  it('주소 모양', () => {
    expect(gpuDemo('?gpu=soft')).toBe(true)
    expect(gpuDemo('?tour=1&gpu=soft')).toBe(true)
    expect(gpuDemo('?gpu=software')).toBe(false)
    expect(gpuDemo('?gpu=softer')).toBe(false)
    expect(gpuDemo('')).toBe(false)
  })

  it('가속이 켜져 있어도, 전에 닫았어도 팝업을 띄우고, 닫아도 기록하지 않는다', () => {
    env.tier = 'gpu'
    localStorage.setItem(KEY_DISMISS, '1')
    history.replaceState(null, '', '/burrow?gpu=soft')
    mount('/burrow?gpu=soft')
    expect(screen.getByRole('dialog', { name: '땅굴이 느리게 움직이나요?' })).toBeTruthy()
    expect(lastSeen()).toBe(true)
    localStorage.removeItem(KEY_DISMISS)
    fireEvent.click(screen.getByRole('button', { name: '이대로 볼게요' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(lastSeen()).toBe(false)
    expect(localStorage.getItem(KEY_DISMISS)).toBeNull()
    expect(localStorage.getItem(KEY_SEEN_SOFT)).toBeNull()
  })
})
