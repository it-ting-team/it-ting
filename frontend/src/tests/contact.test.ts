/**
 * 문의 창구 (00 공통 22, KAN-107): 문의 메일 주소는 빌드 값 하나에서 오고, 비어 있으면 문의 안내를 모두 숨긴다
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { contactEmailOf } from '@/lib/env'

describe('문의 메일 주소 읽기', () => {
  it('앞뒤 공백을 떼고 주소를 그대로 씀', () => {
    expect(contactEmailOf(' help@example.com ')).toBe('help@example.com')
  })
  it('없거나 비었거나 주소 모양이 아니면 빈 값', () => {
    for (const v of [undefined, '', '   ', 'help', 'help@', '@example.com', 'help@example', 'a b@example.com', '"><script>@example.com'])
      expect(contactEmailOf(v)).toBe('')
  })
})

describe('문의 안내', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules() })
  const load = async (email: string) => {
    vi.resetModules()
    vi.stubEnv('NEXT_PUBLIC_CONTACT_EMAIL', email)
    return import('../components/Contact')
  }

  it('주소가 있으면 메일 링크와 문구를 그림', async () => {
    const { ContactHint, ContactLink } = await load('help@example.com')
    expect(renderToStaticMarkup(createElement(ContactLink))).toBe('<a href="mailto:help@example.com">help@example.com</a>')
    expect(renderToStaticMarkup(createElement(ContactHint, { text: '정지에 이의가 있으면 메일로 문의해 주세요.' })))
      .toBe('<span>정지에 이의가 있으면 메일로 문의해 주세요. <a href="mailto:help@example.com">help@example.com</a></span>')
  })

  it('주소가 비어 있으면 아무것도 그리지 않음', async () => {
    const { CONTACT_EMAIL, ContactHint, ContactLink } = await load('')
    expect(CONTACT_EMAIL).toBe('')
    expect(renderToStaticMarkup(createElement(ContactLink))).toBe('')
    expect(renderToStaticMarkup(createElement(ContactHint, { text: '정지에 이의가 있으면 메일로 문의해 주세요.' }))).toBe('')
  })
})
