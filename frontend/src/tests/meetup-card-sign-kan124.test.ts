/**
 * 모임 카드 표지판 · 모임 만들기 제목 두더지 · 흙 색 (KAN-124 추가 작업)
 * - 카드 표지판 = 대표 이미지와 같은 나무 판 그림(assets/wood-sign.png) 위에 모임 이름 전체, 두 줄까지 · 넘치면 …
 *   (예전에는 m.sign = 이름 앞 8글자라 잘렸음)
 * - 모임 만들기 · 수정 제목 옆 = 옛 2D 두더지(MoleAvatar) 대신 MoundMole
 * - 흙 2단계(#ba7c55, 예진 2026-12-10)
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { createElement as h } from 'react'
import fs from 'node:fs'
import path from 'node:path'
import MeetupCard from '../components/MeetupCard'
import type { Meetup } from '../data/types'
import { MemoryRouter } from './memoryRouter'

afterEach(cleanup)

const LONG = '토요일 오후 성수동 카페에서 함께 읽는 작은 독서 모임'
const M: Meetup = {
  id: 'x1', title: LONG, category: '식사/카페', date: '2026-11-22', start: '오후 2:00', end: '오후 4:00',
  area: '성수동', place: '성수동 카페', mode: '오프라인', capacity: 6, memberIds: ['u1'], hostId: 'u1', intro: '',
  sign: LONG.slice(0, 8),
}

const draw = (props: Parameters<typeof MeetupCard>[0]) =>
  render(h(MemoryRouter, { initialEntries: ['/meetups'] }, h(MeetupCard, props))).container
const signText = (el: HTMLElement) => el.querySelector('[class*="signText"]')
const read = (p: string) => fs.readFileSync(path.join(__dirname, p), 'utf8')

describe('모임 카드 표지판', () => {
  it('나무 판 그림 위에 모임 이름 전체 (앞 8글자로 자르지 않음)', () => {
    const el = draw({ m: M })
    const img = el.querySelector('img')
    expect(img?.getAttribute('src')).toMatch(/wood-sign/)
    expect(img?.getAttribute('alt')).toBe('')
    expect(signText(el)?.textContent).toBe(LONG)
    // 아래 제목과 겹치므로 화면 읽기에서는 뺌
    expect(signText(el)?.closest('[aria-hidden]')).not.toBeNull()
  })

  it('모집 완료면 판에 "모집 완료"', () => {
    const el = draw({ m: { ...M, memberIds: ['u1', 'u2', 'u3', 'u4', 'u5', 'u6'] } })
    expect(signText(el)?.textContent).toBe('모집 완료')
  })

  it('이름은 두 줄까지, 넘치면 말줄임 (CSS)', () => {
    const css = read('../components/MeetupCard.module.css')
    const rule = css.slice(css.indexOf('.signText {'), css.indexOf('}', css.indexOf('.signText {')))
    expect(rule).toMatch(/-webkit-line-clamp:\s*2/)
    expect(rule).toMatch(/overflow:\s*hidden/)
  })
})

describe('모임 만들기 · 수정 제목 옆 두더지', () => {
  it('옛 MoleAvatar 대신 MoundMole', () => {
    const src = read('../screens/meetups/MeetupNew.tsx')
    expect(src).not.toMatch(/components\/MoleAvatar'/)
    expect(src).toMatch(/<MoundMole /)
  })
})

describe('기둥 굵기 post-14 (예진 2026-12-10)', () => {
  it('카드 14 · 대표 이미지 큰 것 21 · small 11 (모두 1.75배)', () => {
    expect(read('../components/MeetupCard.module.css')).toMatch(/\.post \{ width: 14px;/)
    const hero = read('../screens/meetups/Meetups.module.css')
    expect(hero).toMatch(/\.heroPost \{ width: 21px;/)
    expect(hero).toMatch(/\.heroSmall \.heroPost \{ width: 11px;/)
  })
})

describe('흙 색 2단계', () => {
  it('tokens.css 흙 · 기둥', () => {
    const css = read('../styles/tokens.css')
    expect(css).toMatch(/--meetup-soil:\s*#ba7c55;/)
    expect(css).toMatch(/--meetup-post:\s*#70452f;/)
  })
})
