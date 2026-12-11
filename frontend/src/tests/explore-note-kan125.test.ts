/**
 * 탐색 방노트 통일 · 키 안내 (KAN-125, 예진 2026-12-11)
 * - 마을지도도 마을 탐험과 같은 ExploreNote: 제목 → 프로필 → 자기소개 → 관심사(칩 + 나와 같은 관심사) → 땅굴 놀러가기 Enter → Q&A
 * - 마을지도의 두더지 옆 안내판(SignCard)과 "관심 분야 · 겹치는 관심사" 두 줄(OwnerPanel)은 없음
 * - 마을지도: 방노트가 접혀 있을 때 땅굴을 누르면 다시 펼침 (useNotePanel().show)
 * - 마을 탐험 아래 안내 바: [+] [−] 키 칩만 뺌 ("휠 멀리·가까이" 글은 남음, +/− 키 동작은 그대로)
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { createElement as h, Fragment } from 'react'
import fs from 'node:fs'
import path from 'node:path'
import { ExploreNote, useExploreNotePanel } from '../screens/burrow/ExploreNote'
import type { Resident } from '../data/field'

afterEach(cleanup)

const read = (p: string) => fs.readFileSync(path.join(__dirname, p), 'utf8')

const yerin: Resident = {
  seat: 7,
  shared: ['드라마'],
  user: {
    id: 'u7', nickname: '유예린', affiliation: 'SSAFY 15기 · 서울 · 2층', campus: '서울', gen: 15, floor: 2,
    intro: '드라마 보면서 방탈출 하는 거 좋아해요', interests: ['K-POP', '방탈출/추리', '드라마'],
    qna: [{ q: '주말에 뭐 해요?', a: '방탈출 카페 가요' }],
  },
}
const me: Resident = { seat: 3, mine: true, user: { ...yerin.user, id: 'me', nickname: '나두더지' } }

/** useExploreNotePanel 을 쓰는 작은 화면. show() 는 마을지도의 땅굴 버튼 대신 "땅굴 누름" 버튼으로 부름 */
function Harness({ r, open, onEnter = () => {} }: { r: Resident; open: boolean; onEnter?: () => void }) {
  const note = useExploreNotePanel(open)
  return h(Fragment, null,
    h('button', { type: 'button', onClick: () => note.show() }, '땅굴 누름'),
    h(ExploreNote, { panel: note, here: r, onEnter, neighbors: { residents: [r], label: '서울-2층', seat: r.seat, onGo: () => {} } }))
}

describe('ExploreNote (마을 탐험 · 마을지도 같은 방노트)', () => {
  it('남의 땅굴: 제목 · 순서 · 겹치는 관심사 · 땅굴 놀러가기 Enter', () => {
    let entered = 0
    render(h(Harness, { r: yerin, open: true, onEnter: () => entered++ }))
    const aside = screen.getByRole('complementary', { name: '방노트' })
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('유예린님 땅굴')
    const text = aside.textContent ?? ''
    const order = ['자기소개', '관심사3', '나와 같은 관심사', '땅굴 놀러가기', 'Q&A'].map((w) => text.indexOf(w))
    order.forEach((i) => expect(i).toBeGreaterThanOrEqual(0))
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    // 옛 두 줄은 없음
    expect(text).not.toContain('관심 분야')
    expect(text).not.toContain('겹치는 관심사')
    const btn = screen.getByRole('button', { name: /땅굴 놀러가기/ })
    expect(btn.querySelector('kbd')?.textContent).toBe('Enter')
    btn.click()
    expect(entered).toBe(1)
  })

  it('내 땅굴: "내 땅굴" · "내 땅굴 들어가기", 나와 같은 관심사 표시 없음', () => {
    render(h(Harness, { r: me, open: true }))
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('내 땅굴')
    expect(screen.getByRole('button', { name: /내 땅굴 들어가기/ })).toBeTruthy()
    expect(screen.queryByText('나와 같은 관심사')).toBeNull()
  })

  it('접힌 방노트는 show() 로 다시 펼쳐짐', () => {
    render(h(Harness, { r: yerin, open: false }))
    expect(screen.queryByRole('complementary')).toBeNull()
    expect(screen.getByRole('button', { name: '방노트 이웃 목록' })).toBeTruthy() // KAN-147: 접힌 버튼 "방노트 | 이웃 목록"
    act(() => screen.getByRole('button', { name: '땅굴 누름' }).click())
    expect(screen.getByRole('complementary', { name: '방노트' })).toBeTruthy()
  })
})

describe('화면 연결', () => {
  const map = read('../screens/burrow/explore-designs/ExploreMap.tsx')
  const explore = read('../screens/burrow/ExploreBurrow.tsx')
  const common = read('../screens/burrow/explore-designs/common.tsx')

  it('마을지도: 안내판 · 옛 주인 카드 없이 ExploreNote, 땅굴을 누르면 펼침', () => {
    expect(map).toContain('<ExploreNote panel={note}')
    expect(map).not.toMatch(/SignCard|OwnerPanel|signEl/)
    expect(common).not.toMatch(/function SignCard|function OwnerPanel/)
    expect(map).toMatch(/const goSeat = [^\n]*note\.show\(\); walkTo\(n\)/)
  })

  it('마을 탐험도 같은 ExploreNote', () => {
    expect(explore).toContain('<ExploreNote panel={note}')
  })

  it('마을 탐험 안내 바: +/− 키 칩만 빠지고 휠 글과 +/− 키 동작은 남음', () => {
    // 안내 바는 ControlHint 로 감쌈 (오른쪽 끝 ×, KAN-140). 글은 그대로
    const hint = explore.slice(explore.indexOf('<ControlHint hint={hint} className={x.hint}'), explore.indexOf('</ControlHint>', explore.indexOf('<ControlHint hint={hint} className={x.hint}')))
    expect(hint).toContain('<kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> 옆 구멍으로 · 구멍을 누르면 바로 이동 · 휠 멀리·가까이 · <kbd>Enter</kbd> 땅굴에 들어가기')
    expect(hint).not.toMatch(/<kbd>[+−]<\/kbd>/)
    expect(explore).toMatch(/e\.key === '\+'[^\n]*zoomBy\(-1\)/)
    expect(explore).toMatch(/e\.key === '-'[^\n]*zoomBy\(1\)/)
  })
})
