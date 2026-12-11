/**
 * 회원가입 1 스팸함 안내 자리 (KAN-131, 명세 02 회원가입 1의 6)
 * "메일함에 코드가 없으면 스팸함도 확인해 주세요."는 이메일 칸 바로 아래. 인증 코드 칸 아래에는 없음
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from './memoryRouter'

beforeAll(() => { window.history.replaceState(null, '', '/signup?api=fast') })
afterEach(cleanup)

const HINT = '메일함에 코드가 없으면 스팸함도 확인해 주세요.'

describe('회원가입 1 스팸함 안내', () => {
  it('이메일 칸과 같은 칸에, 이메일 입력 바로 뒤에 있고 인증 코드 칸에는 없다', async () => {
    const { SignupEmail } = await import('../screens/start/Auth')
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(h(QueryClientProvider, { client: qc }, h(MemoryRouter, { initialEntries: ['/signup'] }, h(SignupEmail))))

    const hints = screen.getAllByText(HINT)
    expect(hints).toHaveLength(1)
    const hint = hints[0]
    const emailField = document.getElementById('su-email')!.closest('label + *')!.parentElement!
    const codeField = document.getElementById('su-code')!.closest('label + *')!.parentElement!
    expect(emailField.contains(hint)).toBe(true)
    expect(codeField.contains(hint)).toBe(false)
    // 이메일 입력 상자 다음, 같은 칸의 마지막
    expect(emailField.lastElementChild).toBe(hint)
  })
})
