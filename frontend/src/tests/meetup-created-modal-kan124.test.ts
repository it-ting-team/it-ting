/**
 * 모임 생성 완료 팝업 여백 · 모서리 · 닫기 버튼 (KAN-124 후속, 예진 2026-12-10)
 * - 안쪽 여백: Figma 1075:11079 값 위 26 · 좌우 28 (흙 그림 · 버튼 좌우 같게), 아래 24
 * - 모서리: 팝업 12(--radius-lg) · 흙 그림 8 (안쪽이 바깥보다 작게)
 * - 닫기: 크림색 반투명 원(지름 36) + 진한 갈색 아이콘, 누르는 곳 40×40, hover 에 원이 진해짐
 * - 이 팝업만: Modal 은 className · closeClassName 을 더할 뿐이고, 다른 팝업 · 모임 상세 대표 이미지는 그대로
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import fs from 'node:fs'
import path from 'node:path'
import Modal from '../components/Modal'

afterEach(cleanup)

const read = (p: string) => fs.readFileSync(path.join(__dirname, p), 'utf8')
const rule = (css: string, sel: string) => {
  const i = css.indexOf(`${sel} {`)
  expect(i, sel).toBeGreaterThanOrEqual(0)
  return css.slice(i, css.indexOf('}', i))
}

describe('Modal className · closeClassName', () => {
  it('기본 상자 · 닫기 클래스에 더해 붙음', () => {
    render(h(Modal, { open: true, onClose: () => {}, label: '완료', className: 'extraBox', closeClassName: 'extraClose', children: 'x' }))
    const box = screen.getByRole('dialog')
    expect(box.className.split(' ')).toHaveLength(2)
    expect(box.className).toContain('extraBox')
    expect(box.style.width).toBe('480px')
    const close = screen.getByRole('button', { name: '닫기' })
    expect(close.className.split(' ')).toHaveLength(2)
    expect(close.className).toContain('extraClose')
  })

  it('안 넘기면 예전과 같음 (클래스 하나)', () => {
    render(h(Modal, { open: true, onClose: () => {}, label: '다른 팝업', children: 'x' }))
    expect(screen.getByRole('dialog').className.split(' ')).toHaveLength(1)
    expect(screen.getByRole('button', { name: '닫기' }).className.split(' ')).toHaveLength(1)
  })
})

describe('완료 팝업 스타일 (Meetups.module.css)', () => {
  const css = read('../screens/meetups/Meetups.module.css')

  it('안쪽 여백 위 26 · 좌우 28 (Figma) · 아래 24', () => {
    expect(rule(css, '.done')).toMatch(/padding: 26px 28px 24px;/)
  })

  it('모서리: 팝업 12 · 흙 그림 8, 모임 상세 대표 이미지는 그대로 12', () => {
    expect(rule(css, '.doneBox.doneBox')).toMatch(/border-radius: var\(--radius-lg\)/)
    expect(rule(css, '.done .hero')).toMatch(/border-radius: 8px/)
    expect(rule(css, '.hero')).toMatch(/border-radius: var\(--radius-lg\)/)
  })

  it('닫기: 40×40, 지름 36 크림 원, 진한 갈색 아이콘, hover 에 진해짐', () => {
    const btn = rule(css, '.doneBox .doneClose')
    expect(btn).toMatch(/width: 40px; height: 40px;/)
    expect(btn).toMatch(/color: var\(--ink-900\)/)
    const circle = rule(css, '.doneBox .doneClose::before')
    expect(circle).toMatch(/inset: 2px;/)
    expect(circle).toMatch(/rgba\(251, 244, 236, \.86\)/)
    expect(rule(css, '.doneBox .doneClose:hover::before')).toMatch(/rgba\(236, 214, 190, \.94\)/)
    expect(btn).not.toMatch(/outline/)
  })

  it('완료 팝업이 그 클래스를 씀', () => {
    expect(read('../screens/meetups/MeetupNew.tsx')).toMatch(/labelledBy="created-title" className=\{s\.doneBox\} closeClassName=\{s\.doneClose\}/)
  })
})
