/**
 * 내 땅굴 처음 방문 둘러보기 (KAN-115): 한 번만 · ?tour=1 · 사각형 계산 · 단계 진행 · 건너뛰기 · Esc · 화면 읽기 문구 · 우체통 화면 사각형
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement. jsdom 은 크기가 0 이라 재는 요소의 getBoundingClientRect 를 바꿔 둠)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import BurrowTour from '../screens/burrow/BurrowTour'
import {
  captionPlace, footCenterX, markTourSeen, padBox, sameBoxes, shouldShowTour, TOUR_STEPS, tourSeen, unionBox,
} from '../lib/burrowTour'
import { rectFromNdc, screenRectMoved } from '../three/screenRect'

describe('처음 한 번만 (localStorage, 사용자별)', () => {
  beforeEach(() => localStorage.clear())

  it('처음이면 띄우고, 본 뒤에는 안 띄움. 다른 사용자는 따로', () => {
    expect(shouldShowTour('u1', null)).toBe(true)
    markTourSeen('u1')
    expect(tourSeen('u1')).toBe(true)
    expect(shouldShowTour('u1', null)).toBe(false)
    expect(shouldShowTour('u2', null)).toBe(true)
    expect(JSON.parse(localStorage.getItem('digul.burrowTour.v1')!)).toEqual(['u1'])
  })

  it('?tour=1 이면 봤어도 다시 띄움. 다른 값은 무시', () => {
    markTourSeen('u3')
    expect(shouldShowTour('u3', '1')).toBe(true)
    expect(shouldShowTour('u3', '0')).toBe(false)
  })

  it('저장소가 막혀 있거나 값이 깨져 있어도 오류 없이 이 탭에서는 기억', () => {
    localStorage.setItem('digul.burrowTour.v1', '{깨짐')
    expect(shouldShowTour('u4', null)).toBe(true)
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('막힘') })
    expect(() => markTourSeen('u4')).not.toThrow()
    expect(tourSeen('u4')).toBe(true)
    set.mockRestore()
  })
})

describe('사각형 계산', () => {
  it('여러 요소를 한 덩어리로 합치고 크기 0 은 뺌', () => {
    expect(unionBox([{ x: 100, y: 10, w: 300, h: 40 }, { x: 420, y: 14, w: 80, h: 32 }, { x: 0, y: 0, w: 0, h: 0 }])).toEqual({ x: 100, y: 10, w: 400, h: 40 })
    expect(unionBox([{ x: 5, y: 5, w: 0, h: 0 }])).toBeNull()
    expect(padBox({ x: 10, y: 10, w: 20, h: 20 }, 8)).toEqual({ x: 2, y: 2, w: 36, h: 36 })
  })

  it('0.5px 안이면 같다고 봄 (다시 그리지 않음)', () => {
    expect(sameBoxes([{ x: 1, y: 1, w: 10, h: 10 }, null], [{ x: 1.2, y: 1, w: 10, h: 10.3 }, null])).toBe(true)
    expect(sameBoxes([{ x: 1, y: 1, w: 10, h: 10 }], [{ x: 2, y: 1, w: 10, h: 10 }])).toBe(false)
    expect(sameBoxes([null], [{ x: 0, y: 0, w: 1, h: 1 }])).toBe(false)
  })

  it('설명 한 줄: 위쪽 강조는 아래에, 아래쪽 강조는 위에. 화면 끝에서는 안쪽으로', () => {
    const view = { w: 1440, h: 900 }
    // 오른쪽 위 메뉴 → 아래, 오른쪽 끝을 넘지 않게
    const top = captionPlace({ x: 1100, y: 8, w: 330, h: 48 }, view, { halfWidth: 210 })
    expect(top.below).toBe(true)
    expect(top.y).toBe(8 + 48 + 14)
    expect(top.cx).toBe(1440 - 16 - 210)
    // 아래 가운데 토글 → 위
    const bottom = captionPlace({ x: 500, y: 820, w: 180, h: 58 }, view, { halfWidth: 210 })
    expect(bottom.below).toBe(false)
    expect(bottom.y).toBe(820 - 14)
    expect(bottom.cx).toBe(590)
  })

  it('"1 / 3 · 건너뛰기"는 아래쪽 강조와 겹치면 오른쪽으로 비켜남', () => {
    const view = { w: 1440, h: 900 }
    expect(footCenterX([{ x: 100, y: 10, w: 200, h: 40 }], view)).toBe(720)
    // 토글이 가운데 아래에 있으면 그 오른쪽으로
    expect(footCenterX([{ x: 640, y: 820, w: 180, h: 58 }], view)).toBe(640 + 180 + 20 + 70)
  })
})

describe('우체통 화면 사각형 (three/screenRect)', () => {
  it('화면에 옮긴 점(NDC)을 감싸는 장면 기준 px 사각형', () => {
    const r = rectFromNdc([{ x: -0.5, y: 0.5, z: 0.9 }, { x: 0, y: 0, z: 0.9 }], 800, 600)
    expect(r).toEqual({ x: 200, y: 150, w: 200, h: 150 })
  })

  it('카메라 뒤 점이 있으면 null', () => {
    expect(rectFromNdc([{ x: 0, y: 0, z: 0.5 }, { x: 0.1, y: 0.1, z: 1.2 }], 800, 600)).toBeNull()
    expect(rectFromNdc([], 800, 600)).toBeNull()
  })

  it('1px 넘게 바뀔 때만 알림', () => {
    const a = { x: 10, y: 10, w: 50, h: 60 }
    expect(screenRectMoved(a, { ...a, x: 10.6 })).toBe(false)
    expect(screenRectMoved(a, { ...a, w: 52 })).toBe(true)
    expect(screenRectMoved(null, a)).toBe(true)
    expect(screenRectMoved(null, null)).toBe(false)
  })
})

/** data-tour 표시 요소를 만들고 크기를 정해 둠 */
function target(name: string, r: { x: number; y: number; w: number; h: number }) {
  const el = document.createElement('div')
  el.dataset.tour = name
  el.getBoundingClientRect = () => ({ left: r.x, top: r.y, width: r.w, height: r.h, right: r.x + r.w, bottom: r.y + r.h, x: r.x, y: r.y, toJSON: () => ({}) })
  document.getElementById('root')!.append(el)
  return el
}

describe('둘러보기 화면', () => {
  beforeEach(() => {
    const root = document.createElement('div')
    root.id = 'root'
    document.body.append(root)
    target('gnb', { x: 1000, y: 8, w: 300, h: 48 })
    target('gnb', { x: 1320, y: 12, w: 90, h: 40 })
    target('mode-toggle', { x: 600, y: 820, w: 170, h: 42 })
    target('regulars', { x: 200, y: 48, w: 110, h: 47 })
    target('roomnote', { x: 1300, y: 72, w: 50, h: 28 })
    // 우체통 표시는 숨어 있음(3D 를 못 씀) → 3단계에서 빠짐
    target('mailbox', { x: 0, y: 0, w: 0, h: 0 })
  })
  afterEach(() => { cleanup(); document.body.innerHTML = '' })

  const rings = () => Array.from(document.querySelectorAll('[data-spot]')).map((el) => el.getAttribute('data-spot'))

  it('1 → 2 → 3단계, 어두운 곳을 누르면 다음, 마지막 뒤엔 끝(finished). 뒤 화면은 그동안 inert', () => {
    const onEnd = vi.fn()
    render(h(BurrowTour, { onEnd }))
    const dialog = screen.getByRole('dialog', { name: '내 땅굴 둘러보기' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(document.getElementById('root')!.hasAttribute('inert')).toBe(true)

    // 1단계: 메뉴 + 알림 · 설정을 한 덩어리로
    expect(rings()).toEqual(['gnb'])
    const ring = document.querySelector('[data-spot="gnb"]')!
    expect([ring.getAttribute('x'), ring.getAttribute('width')]).toEqual([String(1000 - 8), String(410 + 16)])
    expect(screen.getByText(TOUR_STEPS[0].spots[0].text)).toBeTruthy()
    expect(screen.getByText('1 / 3')).toBeTruthy()
    // 초점은 "다음 안내"(덮개 전체)
    expect(document.activeElement?.getAttribute('aria-label')).toBe('다음 안내')

    fireEvent.click(screen.getByRole('button', { name: '다음 안내' }))
    expect(rings()).toEqual(['mode-toggle'])
    expect(screen.getByText('2 / 3')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: '다음 안내' }))
    // 3단계: 우체통은 못 찾아서 빼고 단골 · 방노트
    expect(rings()).toEqual(['regulars', 'roomnote'])
    expect(screen.getByText('내 땅굴을 단골로 담은 친구가 몇 명인지 볼 수 있어요')).toBeTruthy()
    expect(screen.queryByText('친구들이 남긴 방명록을 볼 수 있어요')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '둘러보기 마치기' }))
    expect(onEnd).toHaveBeenCalledTimes(1)
    expect(onEnd).toHaveBeenCalledWith('finished')
  })

  it('우체통이 화면에 있으면 3단계에 세 곳을 한꺼번에', () => {
    document.querySelector<HTMLElement>('[data-tour="mailbox"]')!.remove()
    target('mailbox', { x: 400, y: 500, w: 60, h: 70 })
    render(h(BurrowTour, { onEnd: () => {} }))
    fireEvent.click(screen.getByRole('button', { name: '다음 안내' }))
    fireEvent.click(screen.getByRole('button', { name: '다음 안내' }))
    expect(rings()).toEqual(['mailbox', 'regulars', 'roomnote'])
  })

  it('내 두더지가 화면에 있으면 3단계에 함께 강조하고 행동 안내를 적음 (KAN-118)', () => {
    target('mole', { x: 700, y: 420, w: 90, h: 120 })
    render(h(BurrowTour, { onEnd: () => {} }))
    fireEvent.click(screen.getByRole('button', { name: '다음 안내' }))
    fireEvent.click(screen.getByRole('button', { name: '다음 안내' }))
    expect(rings()).toEqual(['regulars', 'roomnote', 'mole'])
    expect(screen.getByText('두더지를 누르면 인사·두리번 같은 행동을 할 수 있어요')).toBeTruthy()
  })

  it('건너뛰기 · Esc 는 건너뜀(skipped), 한 번만 알림. 닫히면 inert 를 풂', () => {
    const onEnd = vi.fn()
    const { unmount } = render(h(BurrowTour, { onEnd }))
    fireEvent.click(screen.getByRole('button', { name: '건너뛰기' }))
    expect(onEnd).toHaveBeenCalledWith('skipped')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onEnd).toHaveBeenCalledTimes(1)
    unmount()
    expect(document.getElementById('root')!.hasAttribute('inert')).toBe(false)
  })

  it('Esc 를 누르면 건너뜀. 한글 조합을 끝내는 Esc 는 넘김', () => {
    const onEnd = vi.fn()
    render(h(BurrowTour, { onEnd }))
    fireEvent.keyDown(document, { key: 'Escape', isComposing: true })
    expect(onEnd).not.toHaveBeenCalled()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onEnd).toHaveBeenCalledWith('skipped')
  })

  it('화면 읽기 프로그램: 단계와 설명을 aria-live 로 읽어 줌', () => {
    render(h(BurrowTour, { onEnd: () => {} }))
    const live = document.querySelector('[aria-live="polite"]')!
    expect(live.textContent).toBe(`1 / 3. ${TOUR_STEPS[0].spots[0].text}`)
    expect(screen.getByRole('dialog').getAttribute('aria-describedby')).toBe(live.id)
    fireEvent.click(screen.getByRole('button', { name: '다음 안내' }))
    expect(live.textContent).toBe(`2 / 3. ${TOUR_STEPS[1].spots[0].text}`)
  })

  it('창 크기 · 자리가 바뀌면 다시 재서 테두리를 옮김', async () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] })
    try {
      render(h(BurrowTour, { onEnd: () => {} }))
      fireEvent.click(screen.getByRole('button', { name: '다음 안내' }))
      expect(document.querySelector('[data-spot="mode-toggle"]')!.getAttribute('x')).toBe(String(600 - 8))
      // 창이 좁아져 토글이 옮겨 감
      const el = document.querySelector<HTMLElement>('[data-tour="mode-toggle"]')!
      el.getBoundingClientRect = () => ({ left: 300, top: 600, width: 170, height: 42, right: 470, bottom: 642, x: 300, y: 600, toJSON: () => ({}) })
      await act(async () => { vi.advanceTimersToNextFrame() })
      expect(document.querySelector('[data-spot="mode-toggle"]')!.getAttribute('x')).toBe(String(300 - 8))
    } finally {
      vi.useRealTimers()
    }
  })
})
