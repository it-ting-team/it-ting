/**
 * 약관 전문 화면 (00 공통 23, KAN-106): 이용약관 · 개인정보처리방침의 글과 화면.
 * 글의 내용이 맞는지는 사람이 읽고 확인한다. 여기서는 빠지면 안 되는 것만 본다
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { LEGAL_EFFECTIVE, LEGAL_OPERATOR, privacyDoc, termsDoc, type LegalDoc } from '../data/legal'

vi.mock('@/lib/nav', () => ({
  Link: ({ to, children, ...rest }: { to: string; children: unknown }) => createElement('a', { href: to, ...rest }, children as never),
}))

const textOf = (d: LegalDoc) => d.sections.flatMap((s) => [s.title, ...s.blocks.flatMap((b) => ('p' in b ? [b.p] : 'ul' in b ? b.ul : [...b.table.head, ...b.table.rows.flat()]))]).join('\n')

describe('약관 글', () => {
  const EMAIL = 'help@example.com'
  it('두 글 모두 시행일이 있고, 빈 절 · 빈 문장이 없음', () => {
    for (const d of [termsDoc(EMAIL), privacyDoc(EMAIL)]) {
      expect(d.effective).toBe(LEGAL_EFFECTIVE)
      expect(d.sections.length).toBeGreaterThan(5)
      for (const s of d.sections) {
        expect(s.title.trim()).not.toBe('')
        expect(s.blocks.length).toBeGreaterThan(0)
        for (const b of s.blocks) {
          const cells = 'p' in b ? [b.p] : 'ul' in b ? b.ul : b.table.head
          expect(cells.length).toBeGreaterThan(0)
          for (const c of cells) expect(c.trim()).not.toBe('')
          if ('table' in b) for (const r of b.table.rows) expect(r.length).toBe(b.table.head.length)
        }
      }
      expect(textOf(d)).toContain(LEGAL_EFFECTIVE)
    }
  })

  it('문의 메일 주소가 두 글에 들어가고, 없으면 준비 중이라고 적음', () => {
    expect(textOf(termsDoc(EMAIL))).toContain(EMAIL)
    expect(textOf(privacyDoc(EMAIL))).toContain(EMAIL)
    expect(textOf(termsDoc(''))).toContain('준비 중')
    expect(textOf(privacyDoc(''))).toContain('준비 중')
  })

  it('개인정보처리방침에 꼭 있어야 하는 절: 모으는 항목, 보관 기간, 탈퇴, 바깥 서비스, 권리, 보호책임자', () => {
    const titles = privacyDoc(EMAIL).sections.map((s) => s.title).join('\n')
    for (const k of ['모으는 개인정보', '보관 기간', '탈퇴하면', '바깥 서비스', '회원의 권리', '보호책임자']) expect(titles).toContain(k)
    expect(textOf(privacyDoc(EMAIL))).toContain(LEGAL_OPERATOR)
  })
})

describe('지원 기기 안내에서 빼는 화면 (00 공통 20 · 23)', () => {
  it('약관 전문만 어느 기기에서나 보여줌', async () => {
    const { isAnyDevicePath } = await import('../components/DeviceGate')
    for (const p of ['/terms', '/privacy', '/terms/']) expect(isAnyDevicePath(p)).toBe(true)
    for (const p of ['/', '/login', '/signup/ssafy', '/terms/old', '/privacy-policy', null, undefined]) expect(isAnyDevicePath(p)).toBe(false)
  })
})

describe('약관 전문 화면', () => {
  it('제목 · 시행일 · 절 제목을 그리고, 두 글을 오가는 링크가 있음', async () => {
    const { LegalView } = await import('../screens/legal/Legal')
    const html = renderToStaticMarkup(createElement(LegalView, { doc: termsDoc('help@example.com') }))
    expect(html).toContain('<h1 class="display">이용약관</h1>')
    expect(html).toContain(`시행일 ${LEGAL_EFFECTIVE}`)
    expect(html).toContain('제1조 (목적)')
    expect(html).toContain('href="/privacy"')
    expect(html).toMatch(/href="\/terms"[^>]*aria-current="page"/)
  })
})
