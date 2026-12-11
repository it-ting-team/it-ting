/**
 * 자기소개 줄바꿈 (KAN-126)
 * - 저장은 줄바꿈을 그대로 둔다(api 04 PUT /me/profile intro "줄바꿈은 그대로 둔다").
 * - 보여 주는 문단 .introP 에 white-space 가 없으면 브라우저 기본값 normal 이 \n 을 공백 하나로 합쳐 한 줄로 보였음.
 * - .introP 는 내 땅굴 · 남의 방노트 · 탐험 방노트가 함께 씀. jsdom 은 CSS 모듈을 적용하지 않아서 규칙은 파일 글로 확인
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { createElement as h } from 'react'
import fs from 'node:fs'
import path from 'node:path'
import { RoomNoteBody } from '../screens/burrow/RoomNote'
import type { User } from '../data/types'

afterEach(cleanup)

const read = (p: string) => fs.readFileSync(path.join(__dirname, p), 'utf8')
const INTRO = '첫 줄 소개\n둘째 줄 소개\n\n넷째 줄'

describe('자기소개 줄바꿈', () => {
  it('.introP 가 줄바꿈을 살리고(pre-wrap) 긴 낱말은 줄을 넘김', () => {
    const css = read('../screens/burrow/Burrow.module.css')
    const rule = css.match(/^\.introP\s*\{([^}]*)\}/m)?.[1] ?? ''
    expect(rule).toMatch(/white-space:\s*pre-wrap/)
    expect(rule).toMatch(/overflow-wrap:\s*anywhere/)
  })

  it('방노트는 받은 자기소개의 줄바꿈을 지우지 않고 .introP 문단에 그대로 넣음', () => {
    const owner: User = { id: 'u-kan126', nickname: '두더지', affiliation: 'SSAFY 15기', intro: INTRO, interests: [] }
    const { container } = render(h(RoomNoteBody, { owner, shared: [] }))
    const p = [...container.querySelectorAll('p')].find((el) => /introP/.test(el.className))
    expect(p?.textContent).toBe(INTRO)
  })

  it('내 땅굴 · 탐험 방노트도 같은 .introP 로 자기소개를 그림', () => {
    expect(read('../screens/burrow/MyBurrow.tsx')).toMatch(/<p className=\{s\.introP\}>\{intro\}<\/p>/)
    // 탐험 방노트(마을 탐험 · 마을지도)는 KAN-125 부터 ExploreNote → RoomNoteBody(위 테스트의 .introP)로 그림
    expect(read('../screens/burrow/ExploreNote.tsx')).toMatch(/<RoomNoteBody\b/)
  })
})
