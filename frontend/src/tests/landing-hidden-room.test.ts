/**
 * 시작 화면(Landing)의 숨은 층: 방 · 이웃 두 장면을 겹쳐 두고 투명도로만 바꾸므로, 숨은 층은 inert 로 Tab · 화면 읽기에서 뺀다
 * (KAN-118 남은 일 → KAN-120: 이웃 구간에서도 숨은 방의 키보드용 두더지 버튼에 Tab 이 닿았다)
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { MemoryRouter } from './memoryRouter'
import Landing from '../screens/start/Landing'

// 3D 는 jsdom 에서 못 그리니, 방 안의 키보드용 두더지 버튼(MoleActions)과 밭 안의 포커스 대상을 버튼 하나로 흉내 냄
vi.mock('../components/RoomView', () => ({
  default: () => h('button', { type: 'button' }, '내 두더지'),
}))
vi.mock('../components/FieldView', () => ({ default: () => h('button', { type: 'button' }, '밭') }))

afterEach(() => { cleanup(); window.history.replaceState(null, '', '/') })

const show = (url: string) => {
  window.history.replaceState(null, '', url)
  render(h(MemoryRouter, null, h(Landing)))
  return screen.getByRole('button', { name: '내 두더지', hidden: true })
}

describe('시작 화면 숨은 방', () => {
  it('방 구간(첫 화면)에서는 방이 보이고 두더지 버튼에 닿을 수 있음', () => {
    expect(show('/').closest('[inert]')).toBeNull()
  })
  it('이웃 구간으로 넘어가 방이 숨으면 inert 라 Tab 이 닿지 않음', () => {
    expect(show('/?s=2').closest('[inert]')).not.toBeNull()
  })
  it('밭도 같음: 방 구간에서는 숨은 밭이 inert, 이웃 구간에서는 풀림', () => {
    show('/')
    expect(screen.getByRole('button', { name: '밭', hidden: true }).closest('[inert]')).not.toBeNull()
    cleanup()
    show('/?s=2')
    expect(screen.getByRole('button', { name: '밭', hidden: true }).closest('[inert]')).toBeNull()
  })
})
