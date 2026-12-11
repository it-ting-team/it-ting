/**
 * 모임 대표 이미지 SignHero (KAN-124): CSS 네모 · 동그라미 대신 확정 그림만 조합
 * - 바탕 · 기둥 = 모임 카드와 같은 흙 · 기둥 (styles/tokens.css --meetup-soil*)
 * - 표지판 = 화면 제목 나무 판 그림(assets/wood-sign.png) 위에 모임 이름 · 일시 · 장소
 * - 두더지 = MoundMole (큰 것 2 · small 1), 옛 CSS 두더지 · 구멍(heroMole 블록, heroHole)은 없음
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { createElement as h } from 'react'
import fs from 'node:fs'
import path from 'node:path'
import { SignHero } from '../screens/meetups/parts'

afterEach(cleanup)

const OFFLINE = { title: '일요일 아침 드로잉', date: '2026-11-22', area: '망원 한강공원', mode: '오프라인' } as const

/** MoundMole 은 viewBox "6 3 83 54" 인 svg */
const moles = (el: HTMLElement) => el.querySelectorAll('svg[viewBox="6 3 83 54"]')
const board = (el: HTMLElement) => el.querySelector('img')

describe('SignHero 큰 것 (모임 상세 3)', () => {
  it('나무 판 그림 위에 모임 이름 · 일시 · 장소, 두더지 2마리', () => {
    const { container } = render(h(SignHero, { m: OFFLINE }))
    expect(board(container)?.getAttribute('src')).toMatch(/wood-sign/)
    expect(container.textContent).toContain('일요일 아침 드로잉')
    expect(container.textContent).toContain('11/22 일 · 망원 한강공원')
    expect(moles(container)).toHaveLength(2)
  })

  it('온라인 모임은 장소 자리에 "온라인"', () => {
    const { container } = render(h(SignHero, { m: { ...OFFLINE, area: '온라인', mode: '온라인' } }))
    expect(container.textContent).toContain('11/22 일 · 온라인')
  })

  it('이름이 비어 있으면 "모임 이름"', () => {
    const { container } = render(h(SignHero, { m: { ...OFFLINE, title: '' } }))
    expect(container.querySelector('strong')?.textContent).toBe('모임 이름')
  })

  it('그림 전체를 스크린 리더에서 숨김 (같은 정보가 제목 · 모임 정보에 있음)', () => {
    const { container } = render(h(SignHero, { m: OFFLINE }))
    expect((container.firstElementChild as HTMLElement).getAttribute('aria-hidden')).toBe('true')
  })
})

describe('SignHero small (모임 생성 완료 팝업 1)', () => {
  it('나무 판 + 이름만 (일시 · 장소 없음), 두더지 1마리', () => {
    const { container } = render(h(SignHero, { m: OFFLINE, small: true }))
    expect(board(container)?.getAttribute('src')).toMatch(/wood-sign/)
    expect(container.textContent).toBe('일요일 아침 드로잉')
    expect(moles(container)).toHaveLength(1)
  })
})

describe('옛 CSS 그림을 지움', () => {
  const css = fs.readFileSync(path.resolve(__dirname, '../screens/meetups/Meetups.module.css'), 'utf8')
  it('heroSign · heroHole · heroMoleA · heroMoleB 규칙이 없다', () => {
    expect(css).not.toMatch(/\.(heroSign|heroHole|heroMoleA|heroMoleB)\b/)
  })
  it('대표 이미지와 모임 카드가 같은 흙 바탕 토큰을 쓴다', () => {
    const card = fs.readFileSync(path.resolve(__dirname, '../components/MeetupCard.module.css'), 'utf8')
    for (const f of [css, card]) {
      expect(f).toContain('var(--meetup-soil-dots), var(--meetup-soil)')
      expect(f).toContain('var(--meetup-post)')
    }
  })
})
