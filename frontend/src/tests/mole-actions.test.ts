/**
 * 두더지 행동 휠 (KAN-118, components/MoleActions.tsx): 열기 · 방향키로 고르기 · 실행 · 닫기
 * 3D 장면 대신 손잡이(place · toggle)를 직접 부른다. (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement as h, createRef } from 'react'
import MoleActions, { type MoleActionsHandle } from '../components/MoleActions'

afterEach(cleanup)

const ACTIONS = [
  { kind: 'greet', label: '인사', icon: 'greet.svg' },
  { kind: 'look', label: '두리번', icon: 'look.svg' },
  { kind: 'scratch', label: '헛발질', icon: 'scratch.svg' },
  { kind: 'drink', label: '커피', icon: 'drink.svg' },
] as const
const AT = { x: 300, y: 200, box: { x0: 270, y0: 200, x1: 330, y1: 300 } }

function show(enabled = true) {
  const ref = createRef<MoleActionsHandle>()
  const onPick = vi.fn()
  const r = render(h(MoleActions, { ref, actions: ACTIONS, enabled, onPick }))
  act(() => ref.current!.place(AT))
  return { ref, onPick, rerender: (on: boolean) => r.rerender(h(MoleActions, { ref, actions: ACTIONS, enabled: on, onPick })) }
}
const moleKey = () => screen.getByRole('button', { name: /내 두더지/ })
const items = () => screen.getAllByRole('menuitem')
const menu = () => screen.queryByRole('menu')

describe('두더지 행동 휠', () => {
  it('처음에는 닫혀 있고, 두더지를 누르면 행동 4개가 왼쪽부터 펼쳐짐', () => {
    const { ref } = show()
    expect(menu()).toBeNull()
    expect(moleKey().getAttribute('aria-expanded')).toBe('false')
    act(() => ref.current!.toggle())
    expect(items().map((b) => b.textContent)).toEqual(['인사', '두리번', '헛발질', '커피'])
    expect(moleKey().getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(items()[0])
  })

  it('두더지를 다시 누르면 닫힘', () => {
    const { ref } = show()
    act(() => ref.current!.toggle())
    act(() => ref.current!.toggle())
    expect(menu()).toBeNull()
  })

  it('키보드: 두더지에서 Enter → 방향키로 고르기(끝에서 처음으로) → Enter 로 실행하고 두더지로 포커스', () => {
    const { onPick } = show()
    moleKey().focus()
    fireEvent.click(moleKey()) // 버튼에서 Enter = click
    expect(document.activeElement).toBe(items()[0])
    fireEvent.keyDown(menu()!, { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(items()[3])
    fireEvent.keyDown(menu()!, { key: 'ArrowRight' })
    fireEvent.keyDown(menu()!, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(items()[1])
    fireEvent.click(document.activeElement!)
    expect(onPick).toHaveBeenCalledWith('look')
    expect(menu()).toBeNull()
    expect(document.activeElement).toBe(moleKey())
  })

  it('방향키는 두더지 조종(window keydown)으로 새지 않음', () => {
    const { ref } = show()
    act(() => ref.current!.toggle())
    const seen = vi.fn()
    window.addEventListener('keydown', seen)
    fireEvent.keyDown(menu()!, { key: 'ArrowRight', code: 'ArrowRight' })
    window.removeEventListener('keydown', seen)
    expect(seen).not.toHaveBeenCalled()
  })

  it('Esc 로 닫고 두더지로 포커스', () => {
    const { ref, onPick } = show()
    act(() => ref.current!.toggle())
    fireEvent.keyDown(menu()!, { key: 'Escape' })
    expect(menu()).toBeNull()
    expect(document.activeElement).toBe(moleKey())
    expect(onPick).not.toHaveBeenCalled()
  })

  it('바깥을 누르면 닫히기만 함 (휠 안을 누르면 그대로)', () => {
    const { ref, onPick } = show()
    act(() => ref.current!.toggle())
    fireEvent.pointerDown(items()[2])
    expect(menu()).not.toBeNull()
    fireEvent.pointerDown(document.body)
    expect(menu()).toBeNull()
    expect(onPick).not.toHaveBeenCalled()
  })

  it('두더지가 안 보이게 되거나 3D 가 꺼지면 닫힘, 자리를 모르면 열리지 않음', () => {
    const { ref, rerender } = show()
    act(() => ref.current!.toggle())
    act(() => ref.current!.place(null))
    expect(menu()).toBeNull()
    act(() => ref.current!.toggle())
    expect(menu()).toBeNull()
    act(() => ref.current!.place(AT))
    act(() => ref.current!.toggle())
    rerender(false)
    expect(menu()).toBeNull()
  })

  it('두더지 버튼은 둘러보기 표시(data-tour="mole")를 갖고, 두더지가 숨으면 크기 0 (둘러보기에서 빠짐)', () => {
    const { ref } = show()
    const btn = moleKey()
    expect(btn.dataset.tour).toBe('mole')
    act(() => ref.current!.place(AT))
    expect(btn.style.width).not.toBe('0px')
    act(() => ref.current!.place(null))
    expect([btn.style.width, btn.style.height]).toEqual(['0px', '0px'])
  })
})
