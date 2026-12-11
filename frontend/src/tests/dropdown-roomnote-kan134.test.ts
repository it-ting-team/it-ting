/**
 * 테스트 서버 QA UI 세 가지 (KAN-134, 예진 2026-12-11)
 * 1 게시판 정렬: 브라우저 기본 select 대신 공용 드롭다운(components/Dropdown)
 * 2 내 정보 수정 캠퍼스 · 층: 같은 공용 드롭다운. 캠퍼스를 바꾸면 층을 다시 고름
 * 3 오른쪽 위 "방노트" 버튼: 왼쪽 위 장면 버튼(SceneButton)과 같은 모양 · 위치. 네 화면이 같은 NoteReopenButton
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement as h, useState, type ReactNode } from 'react'
import fs from 'node:fs'
import path from 'node:path'
import { MemoryRouter } from './memoryRouter'
import Dropdown from '../components/Dropdown'
import { NotePanel, useNotePanel } from '../screens/burrow/RoomNote'
import MyInfoEdit from '../screens/burrow/MyInfoEdit'
import { burrowApi, toMyBurrow } from '../api/burrow'

beforeAll(() => { sessionStorage.setItem('digul.api.knobs', 'fast') })
afterEach(cleanup)

const read = (p: string) => fs.readFileSync(path.join(__dirname, p), 'utf8')
const SORTS = ['최신순', '인기순', '댓글순'].map((x) => ({ value: x, label: x }))

/** 값을 들고 있는 작은 화면 + 드롭다운 다음 칸(Tab 으로 나갈 곳) */
function Harness({ onChange }: { onChange: (v: string) => void }) {
  const [v, setV] = useState('최신순')
  return h('div', null,
    h(Dropdown<string>, { label: '정렬', value: v, options: SORTS, onChange: (x: string) => { setV(x); onChange(x) } }),
    h('button', { type: 'button' }, '다음 칸'))
}
const sortBtn = () => screen.getByRole('button', { name: /정렬/ })

describe('1 공용 드롭다운', () => {
  it('닫힘: 버튼에 지금 값, aria-haspopup="listbox" · aria-expanded="false", 메뉴 없음', () => {
    render(h(Harness, { onChange: () => {} }))
    const b = sortBtn()
    expect(b.textContent).toContain('최신순')
    expect(b.getAttribute('aria-haspopup')).toBe('listbox')
    expect(b.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(document.querySelector('select')).toBeNull()
  })

  it('열면 listbox · option · aria-selected, 지금 항목에 포커스', () => {
    render(h(Harness, { onChange: () => {} }))
    fireEvent.click(sortBtn())
    expect(sortBtn().getAttribute('aria-expanded')).toBe('true')
    const opts = screen.getAllByRole('option')
    expect(opts.map((o) => o.textContent?.replace('✓', ''))).toEqual(['최신순', '인기순', '댓글순'])
    expect(opts.map((o) => o.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false'])
    expect(document.activeElement).toBe(opts[0])
    expect(opts[0].textContent).toContain('✓')
  })

  it('↓ ↓ Enter 로 댓글순을 고르면 바로 닫히고 적용, 포커스는 버튼으로', () => {
    const onChange = vi.fn()
    render(h(Harness, { onChange }))
    fireEvent.click(sortBtn())
    const list = screen.getByRole('listbox')
    fireEvent.keyDown(list, { key: 'ArrowDown' })
    expect(document.activeElement?.textContent).toContain('인기순')
    fireEvent.keyDown(list, { key: 'ArrowDown' })
    fireEvent.keyDown(list, { key: 'ArrowDown' }) // 끝에서 더 내려가도 그대로
    expect(document.activeElement?.textContent).toContain('댓글순')
    fireEvent.keyDown(list, { key: 'ArrowUp' })
    fireEvent.keyDown(list, { key: 'ArrowDown' })
    fireEvent.keyDown(list, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith('댓글순')
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(sortBtn().textContent).toContain('댓글순')
    expect(document.activeElement).toBe(sortBtn())
  })

  it('항목을 누르면 고르고 닫힘. 같은 값을 다시 고르면 onChange 없음', () => {
    const onChange = vi.fn()
    render(h(Harness, { onChange }))
    fireEvent.click(sortBtn())
    fireEvent.click(screen.getByRole('option', { name: /인기순/ }))
    expect(onChange).toHaveBeenCalledWith('인기순')
    expect(screen.queryByRole('listbox')).toBeNull()
    fireEvent.click(sortBtn())
    fireEvent.click(screen.getByRole('option', { name: /인기순/ }))
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('Esc · 바깥 누름 · Tab 으로 나가면 닫힘, 버튼을 다시 눌러도 닫힘', () => {
    const onChange = vi.fn()
    render(h(Harness, { onChange }))
    fireEvent.click(sortBtn())
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' })
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(document.activeElement).toBe(sortBtn())

    fireEvent.click(sortBtn())
    fireEvent.mouseDown(document.body)
    expect(screen.queryByRole('listbox')).toBeNull()

    fireEvent.click(sortBtn())
    const next = screen.getByRole('button', { name: '다음 칸' })
    act(() => { next.focus() }) // Tab 으로 다음 칸에 포커스가 간 것과 같음
    expect(screen.queryByRole('listbox')).toBeNull()

    fireEvent.click(sortBtn())
    fireEvent.click(sortBtn())
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('닫힌 버튼에서 ↓ 를 누르면 열림', () => {
    render(h(Harness, { onChange: () => {} }))
    fireEvent.keyDown(sortBtn(), { key: 'ArrowDown' })
    expect(screen.getByRole('listbox')).toBeTruthy()
  })

  it('스타일: 파란색 없이 토큰 색, 열림 메뉴는 카드 바탕 · 얇은 선 · 그림자', () => {
    const css = read('../components/Dropdown.module.css')
    expect(css).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(|blue/i)
    expect(css).toMatch(/\.menu \{[^}]*background: var\(--surface\)[^}]*border: 1px solid var\(--line\)[^}]*box-shadow: var\(--shadow-menu\)/)
    expect(css).toMatch(/\.menu li:hover, \.menu li:focus \{ background: var\(--surface-item\)/)
    expect(read('../styles/tokens.css')).toMatch(/--shadow-menu:/)
  })
})

describe('1 게시판 정렬', () => {
  it('Board 는 select 대신 Dropdown 을 쓴다', () => {
    const src = read('../screens/board/Board.tsx')
    expect(src).not.toMatch(/<select/)
    expect(src).toMatch(/<Dropdown label="정렬" value=\{sort\} options=\{SORT_OPTIONS\}/)
  })
})

function wrap(children: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(h(QueryClientProvider, { client: qc }, h(MemoryRouter, null, children)))
}

describe('2 내 정보 수정 캠퍼스 · 층', () => {
  it('select 없이 드롭다운. 캠퍼스를 바꾸면 층이 비고 그 캠퍼스의 층 목록이 나옴', async () => {
    const initial = toMyBurrow(await burrowApi.myBurrow())
    wrap(h(MyInfoEdit, { initial, onCancel: () => {}, onSaved: () => {} }))
    const campus = () => screen.getByRole('button', { name: /^캠퍼스/ })
    const floor = () => screen.getByRole('button', { name: /^층/ })
    await waitFor(() => expect((campus() as HTMLButtonElement).disabled).toBe(false))
    expect(document.querySelector('select')).toBeNull()
    expect(campus().textContent).toContain(initial.campus)
    expect(floor().textContent).toContain(`${initial.floor}층`)

    fireEvent.click(campus())
    const others = screen.getAllByRole('option').filter((o) => o.getAttribute('aria-selected') === 'false')
    expect(others.length).toBeGreaterThan(0)
    const next = others[0].textContent!.replace('✓', '')
    fireEvent.click(others[0])
    expect(campus().textContent).toContain(next)
    expect(floor().textContent).toContain('층 선택')
    expect(floor().hasAttribute('data-invalid')).toBe(true)
    expect(screen.getByText('캠퍼스를 바꿨어요. 층을 다시 골라 주세요')).toBeTruthy()

    fireEvent.click(floor())
    const floors = screen.getAllByRole('option')
    expect(floors.length).toBeGreaterThan(0)
    expect(floors.every((o) => o.getAttribute('aria-selected') === 'false')).toBe(true)
    fireEvent.click(floors[0])
    expect(floor().textContent).toContain(floors[0].textContent!.replace('✓', ''))
    expect(floor().hasAttribute('data-invalid')).toBe(false)
  })

  it('꺾쇠는 오른쪽 안쪽 16px, 높이 · 바탕 · 모서리는 기수 입력칸과 같음', () => {
    const dd = read('../components/Dropdown.module.css')
    const field = /\.field \.btn \{([^}]*)\}/.exec(dd)![1]
    expect(field).toMatch(/padding: 0 15px 0 12px; border-radius: 6px; border-color: transparent;/) // 테두리 1 + 15 = 16
    const input = /\.field input, \.field textarea \{([^}]*)\}/.exec(read('../screens/burrow/MyBurrow.module.css'))![1]
    for (const k of ['height: 42px', 'border-radius: 6px', 'background: var(--surface-sunken)']) {
      expect(field).toContain(k)
      expect(input).toContain(k)
    }
  })
})

describe('3 방노트 버튼', () => {
  function Folded() {
    const note = useNotePanel(false)
    return h(NotePanel, { panel: note, title: '방노트', children: null })
  }
  it('접힌 방노트 버튼은 SceneButton 모양 + 같은 위치 클래스, 누르면 펼침', () => {
    const { container } = render(h(Folded))
    const btn = screen.getByRole('button', { name: '방노트' })
    expect(btn.getAttribute('aria-expanded')).toBe('false')
    expect(btn.className).toMatch(/btn/)
    expect(btn.className).toMatch(/paper/)
    expect(btn.className).toMatch(/reopen/)
    fireEvent.click(btn)
    expect(container.querySelector('aside[aria-label="방노트"]')).not.toBeNull()
  })

  it('내 땅굴 · 탐색 · 방문자 뷰가 모두 NoteReopenButton 을 씀 (따로 만든 버튼 없음)', () => {
    expect(read('../screens/burrow/MyBurrow.tsx')).toMatch(/<NoteReopenButton onClick=\{\(\) => setPanelOpen\(true\)\} data-tour="roomnote" \/>/)
    expect(read('../screens/burrow/RoomNote.tsx')).toMatch(/<NoteReopenButton ref=\{panel\.openBtn\}/)
    for (const f of ['MyBurrow.tsx', 'VisitBurrow.tsx', 'ExploreBurrow.tsx', 'ExploreNote.tsx', 'explore-designs/ExploreMap.tsx']) {
      expect(read(`../screens/burrow/${f}`)).not.toMatch(/s\.reopen/)
    }
  })

  it('위치: 윗선 48 · 오른쪽 35 = 왼쪽 위 버튼 줄의 top 48 · left 35', () => {
    expect(read('../screens/burrow/Burrow.module.css')).toMatch(/\.reopen \{ position: absolute; top: 48px; right: 35px;/)
    expect(read('../screens/burrow/Burrow.module.css')).toMatch(/\.sceneTools \{\s*position: absolute; top: 48px; left: 35px;/)
    expect(read('../screens/burrow/Explore.module.css')).toMatch(/\.leftTools \{\s*position: absolute; top: 48px; left: 35px;/)
  })
})
