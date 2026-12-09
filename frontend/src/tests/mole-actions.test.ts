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
  })

  it('마우스로 열면 버튼에 포커스(강조)가 없고 휠 자체에 포커스, 방향키는 → 첫 버튼 · ← 마지막 버튼 (KAN-118 후속)', () => {
    const { ref } = show()
    act(() => ref.current!.toggle())
    expect(document.activeElement).toBe(menu())
    expect(items().some((b) => b === document.activeElement)).toBe(false)
    fireEvent.keyDown(menu()!, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(items()[0])
    act(() => ref.current!.toggle())
    act(() => ref.current!.toggle())
    fireEvent.keyDown(menu()!, { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(items()[3])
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

  describe('닫힐 때 애니메이션 (KAN-118 후속)', () => {
    const media = (reduce: boolean) => vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduce && q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} }))
    const wheelEl = () => document.querySelector<HTMLElement>('[id][tabindex="-1"]')
    afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

    const CLOSERS: [string, (ref: { current: MoleActionsHandle | null }) => void][] = [
      ['두더지 다시 누름', (ref) => act(() => ref.current!.toggle())],
      ['바깥 누름', () => fireEvent.pointerDown(document.body)],
      ['Esc', () => fireEvent.keyDown(menu()!, { key: 'Escape' })],
      ['행동 실행', () => fireEvent.click(items()[1])],
    ]
    for (const [name, closeBy] of CLOSERS) {
      it(`${name}: 버튼이 두더지 쪽으로 들어가는 동안만 남았다가 사라짐 (누를 수 없고 보조기기에서는 바로 빠짐)`, () => {
        media(false)
        vi.useFakeTimers()
        const { ref } = show()
        act(() => ref.current!.toggle())
        closeBy(ref)
        expect(menu()).toBeNull() // 보조기기 · 테스트에서는 이미 닫힘
        const w = wheelEl()
        expect(w).not.toBeNull()
        expect(w!.dataset.closing).toBe('')
        expect(w!.hasAttribute('inert')).toBe(true)
        expect(moleKey().getAttribute('aria-expanded')).toBe('false')
        act(() => { vi.advanceTimersByTime(400) })
        expect(wheelEl()).toBeNull()
      })
    }

    it('닫히는 중에 두더지를 다시 누르면 바로 다시 열림', () => {
      media(false)
      vi.useFakeTimers()
      const { ref } = show()
      act(() => ref.current!.toggle())
      act(() => ref.current!.toggle())
      act(() => ref.current!.toggle())
      expect(menu()).not.toBeNull()
      expect(wheelEl()!.dataset.closing).toBeUndefined()
      act(() => { vi.advanceTimersByTime(400) })
      expect(menu()).not.toBeNull()
    })

    it('움직임 줄이기면 바로 사라짐', () => {
      media(true)
      const { ref } = show()
      act(() => ref.current!.toggle())
      fireEvent.pointerDown(document.body)
      expect(wheelEl()).toBeNull()
    })

    it('두더지가 숨으면 애니메이션 없이 바로 닫힘', () => {
      media(false)
      const { ref } = show()
      act(() => ref.current!.toggle())
      act(() => ref.current!.place(null))
      expect(wheelEl()).toBeNull()
    })
  })
})
