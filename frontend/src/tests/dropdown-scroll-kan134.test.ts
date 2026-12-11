/**
 * 공용 드롭다운의 긴 메뉴 (KAN-134 후속, 예진 2026-12-11)
 * 테스트 서버에서 내 정보 수정 "층"(1 ~ 20층)을 열면 메뉴가 아래로 쭉 늘어나 패널 밖으로 넘쳤다
 * - 메뉴는 항목 약 6개(280px)까지만 펴고 메뉴 안에서 스크롤 (overscroll-behavior: contain)
 * - 열 때 고른 항목이 메뉴 안에 보이게, ↑↓ 로 옮긴 항목도 보이게 메뉴만 스크롤
 * - 아래 공간이 모자라면 위 · 아래 가운데 넓은 쪽으로 열고, 그 공간에 맞게 높이를 줄임
 * - 게시판 정렬처럼 항목이 적으면 지금 모양 그대로 (스크롤 · 높이 제한 없음)
 * jsdom 은 레이아웃이 없어서 항목 높이 36 · 메뉴 안쪽 여백 6 · 버튼 위치를 직접 정한다
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement as h, useState } from 'react'
import fs from 'node:fs'
import path from 'node:path'
import Dropdown, { MENU_MAX } from '../components/Dropdown'

const ITEM = 36
const PAD = 6
const FLOORS = Array.from({ length: 20 }, (_, i) => ({ value: i + 1, label: `${i + 1}층` }))
const SORTS = ['최신순', '인기순', '댓글순'].map((x) => ({ value: x, label: x }))

/** 버튼(드롭다운 감싸개)의 화면 위치. 테스트마다 바꾼다 */
let btnRect = { top: 100, bottom: 142 }
const scrollTops = new WeakMap<Element, number>()

beforeEach(() => {
  btnRect = { top: 100, bottom: 142 }
  const isMenu = (el: Element) => el.getAttribute('role') === 'listbox'
  const index = (el: Element) => Array.from(el.parentElement?.children ?? []).indexOf(el)
  const contentHeight = (el: Element) => PAD * 2 + el.children.length * ITEM
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
    return this.getAttribute('role') === 'option' ? PAD + index(this) * ITEM : 0
  })
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.getAttribute('role') === 'option' ? ITEM : 0
  })
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function (this: Element) {
    return isMenu(this) ? contentHeight(this) : 0
  })
  // 보이는 높이 = 내용 높이, CSS max-height 280, 인라인 max-height 가운데 가장 작은 것
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (this: Element) {
    if (!isMenu(this)) return 0
    const inline = parseFloat((this as HTMLElement).style.maxHeight)
    return Math.min(contentHeight(this), MENU_MAX, Number.isNaN(inline) ? Infinity : inline)
  })
  vi.spyOn(Element.prototype, 'scrollTop', 'get').mockImplementation(function (this: Element) { return scrollTops.get(this) ?? 0 })
  vi.spyOn(Element.prototype, 'scrollTop', 'set').mockImplementation(function (this: Element, v: number) {
    const max = Math.max(0, this.scrollHeight - this.clientHeight)
    scrollTops.set(this, Math.min(max, Math.max(0, v)))
  })
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const isWrap = !!this.querySelector(':scope > button[aria-haspopup="listbox"]')
    const r = isWrap ? btnRect : { top: 0, bottom: window.innerHeight }
    return { ...r, left: 0, right: 300, width: 300, height: r.bottom - r.top, x: 0, y: r.top, toJSON: () => r } as DOMRect
  })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

function Floor({ initial }: { initial: number }) {
  const [v, setV] = useState(initial)
  return h(Dropdown<number>, { variant: 'field', label: '층', value: v, options: FLOORS, onChange: setV })
}
const menu = () => screen.getByRole('listbox')
/** 포커스된 항목이 메뉴의 보이는 곳(scrollTop ~ scrollTop + 보이는 높이) 안에 있는지 */
function focusedIsVisible() {
  const m = menu()
  const el = document.activeElement as HTMLElement
  expect(el.getAttribute('role')).toBe('option')
  expect(el.offsetTop).toBeGreaterThanOrEqual(m.scrollTop)
  expect(el.offsetTop + el.offsetHeight).toBeLessThanOrEqual(m.scrollTop + m.clientHeight)
}

describe('공용 드롭다운: 긴 메뉴는 안에서 스크롤', () => {
  it('층 20개: 고른 18층이 보이게 스크롤해서 열고, ↑↓ · Home · End 로 옮긴 항목도 늘 보임', () => {
    render(h(Floor, { initial: 18 }))
    fireEvent.click(screen.getByRole('button', { name: /층/ }))
    expect(menu().dataset.place).toBe('down')
    expect(menu().clientHeight).toBe(MENU_MAX) // 내용 732px 이지만 280px 만 보임
    expect(document.activeElement?.textContent).toContain('18층')
    expect(menu().scrollTop).toBeGreaterThan(0)
    focusedIsVisible()

    fireEvent.keyDown(menu(), { key: 'Home' })
    expect(document.activeElement?.textContent).toContain('1층')
    expect(menu().scrollTop).toBe(0)
    for (let i = 2; i <= 20; i++) {
      fireEvent.keyDown(menu(), { key: 'ArrowDown' })
      expect(document.activeElement?.textContent).toContain(`${i}층`)
      focusedIsVisible()
    }
    // 끝까지 내리면 메뉴도 끝까지 스크롤됨
    expect(menu().scrollTop).toBe(menu().scrollHeight - menu().clientHeight)
    for (let i = 19; i >= 1; i--) {
      fireEvent.keyDown(menu(), { key: 'ArrowUp' })
      focusedIsVisible()
    }
    fireEvent.keyDown(menu(), { key: 'End' })
    expect(document.activeElement?.textContent).toContain('20층')
    focusedIsVisible()
  })

  it('포커스를 옮겨도 페이지 · 바깥 패널은 스크롤하지 않음 (preventScroll)', () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus')
    render(h(Floor, { initial: 6 }))
    fireEvent.click(screen.getByRole('button', { name: /층/ }))
    fireEvent.keyDown(menu(), { key: 'ArrowDown' })
    fireEvent.mouseEnter(screen.getByRole('option', { name: /10층/ }))
    const onItems = focus.mock.calls.filter((_, i) => (focus.mock.contexts[i] as HTMLElement).getAttribute('role') === 'option')
    expect(onItems.length).toBe(3)
    for (const args of onItems) expect(args[0]).toEqual({ preventScroll: true })
  })

  it('아래 공간이 모자라면 버튼 위로 열림. 위도 좁으면 넓은 쪽에 맞게 높이를 줄임', () => {
    // 화면(768) 아래쪽 버튼: 아래 112 · 위 586 → 위로, 280 그대로
    btnRect = { top: 600, bottom: 642 }
    const { unmount } = render(h(Floor, { initial: 6 }))
    fireEvent.click(screen.getByRole('button', { name: /층/ }))
    expect(menu().dataset.place).toBe('up')
    expect(menu().style.maxHeight).toBe('')
    focusedIsVisible()
    unmount()

    // 위 186 · 아래 254: 둘 다 280 보다 좁으니 넓은 아래로, 높이 254
    btnRect = { top: 200, bottom: 500 }
    render(h(Floor, { initial: 6 }))
    fireEvent.click(screen.getByRole('button', { name: /층/ }))
    expect(menu().dataset.place).toBe('down')
    expect(menu().style.maxHeight).toBe('254px')
    focusedIsVisible()
  })

  it('게시판 정렬처럼 항목이 적으면 지금 모양 그대로: 아래로 열리고 높이 제한 · 스크롤 없음', () => {
    btnRect = { top: 600, bottom: 642 } // 아래 112 는 정렬 메뉴(120)보다 좁지만 이것도 위가 넓으면 위로
    function Sort() {
      const [v, setV] = useState('최신순')
      return h(Dropdown<string>, { label: '정렬', value: v, options: SORTS, onChange: setV })
    }
    const { unmount } = render(h(Sort))
    fireEvent.click(screen.getByRole('button', { name: /정렬/ }))
    expect(menu().dataset.place).toBe('up')
    unmount()

    btnRect = { top: 100, bottom: 142 }
    render(h(Sort))
    fireEvent.click(screen.getByRole('button', { name: /정렬/ }))
    expect(menu().dataset.place).toBe('down')
    expect(menu().style.maxHeight).toBe('')
    expect(menu().clientHeight).toBe(menu().scrollHeight) // 넘치지 않음 → 스크롤바 없음
    expect(menu().scrollTop).toBe(0)
  })

  it('스타일: 최대 높이 280(MENU_MAX) · 메뉴 안 스크롤 · overscroll contain · 얇은 토큰 색 스크롤바 · 위로 열기', () => {
    const css = fs.readFileSync(path.join(__dirname, '../components/Dropdown.module.css'), 'utf8')
    const block = css.match(/\n\.menu \{[^}]*\}/)![0]
    expect(block).toContain(`max-height: ${MENU_MAX}px`)
    expect(block).toContain('overflow-y: auto')
    expect(block).toContain('overscroll-behavior: contain')
    expect(block).toMatch(/scrollbar-width: thin; scrollbar-color: var\(--[\w-]+\) transparent/)
    expect(css).toMatch(/\.menu::-webkit-scrollbar-thumb \{ background: var\(--[\w-]+\)/)
    expect(css).toMatch(/\.menu\[data-place='up'\] \{ top: auto; bottom: calc\(100% \+ 6px\); \}/)
    expect(css).not.toMatch(/#[0-9a-f]{3,6}\b/i) // 색은 tokens.css 토큰만
  })
})
