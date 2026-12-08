/**
 * 관리자 – 공지 화면: 올리기 → 목록 · 공지 알림, 고치기, 지우기
 * 목 서버를 그대로 써서 화면 → 훅 → 목 서버 → 응답 → 화면까지 한 번에 본다 (?api=fast)
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from './memoryRouter'
import { createElement as h } from 'react'
import NoticeManage from '../screens/admin/NoticeManage'
import { Link } from '../lib/nav'
import { serviceNoticeStore } from '../data/serviceNotices'

beforeAll(() => { sessionStorage.setItem('digul.api.knobs', 'fast') })
afterEach(cleanup)

const titles = () => [...document.querySelectorAll('tbody tr td:nth-child(2)')].map((td) => td.textContent)

describe('공지', () => {
  it('올리면 목록 맨 위에 보이고, 고치고, 지움', async () => {
    serviceNoticeStore.set({ list: [{ id: 'sn1', cat: '공지', title: '서비스 점검 안내', date: '2026.11.10', body: ['점검합니다.'] }] })
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(h(QueryClientProvider, { client: qc }, h(MemoryRouter, { initialEntries: ['/admin?m=notice'] }, h(Link, { to: '/home' }, '다른 화면'), h(NoticeManage))))
    await waitFor(() => expect(titles()).toEqual(['서비스 점검 안내']))

    // 올리기: 제목과 본문이 있어야 올릴 수 있다
    fireEvent.click(screen.getByRole('button', { name: '+ 공지 쓰기' }))
    let dialog = await screen.findByRole('dialog')
    const submit = within(dialog).getByRole('button', { name: '올리기' }) as HTMLButtonElement
    expect(submit.disabled).toBe(true)
    fireEvent.change(within(dialog).getByLabelText('분류'), { target: { value: 'UPDATE' } })
    fireEvent.change(within(dialog).getByLabelText(/^제목/), { target: { value: '모임 캘린더가 새로 생겼어요' } })
    fireEvent.change(within(dialog).getByLabelText(/^본문/), { target: { value: '첫 줄\n둘째 줄' } })
    expect(submit.disabled).toBe(false)
    fireEvent.click(submit)
    await waitFor(() => expect(titles()).toEqual(['모임 캘린더가 새로 생겼어요', '서비스 점검 안내']))
    expect(serviceNoticeStore.get().list[0]).toMatchObject({ cat: '업데이트', body: ['첫 줄', '둘째 줄'] })

    // 고치기: 지금 내용이 채워져 있고, 바꾸지 않으면 저장할 수 없다
    fireEvent.click(screen.getAllByRole('button', { name: '수정' })[0])
    dialog = await screen.findByRole('dialog')
    const title = await within(dialog).findByLabelText(/^제목/) as HTMLInputElement
    expect(title.value).toBe('모임 캘린더가 새로 생겼어요')
    expect((within(dialog).getByLabelText(/^본문/) as HTMLTextAreaElement).value).toBe('첫 줄\n둘째 줄')
    const saveButton = within(dialog).getByRole('button', { name: '저장' }) as HTMLButtonElement
    expect(saveButton.disabled).toBe(true)
    fireEvent.change(title, { target: { value: '모임 캘린더 안내' } })
    // 저장 전 취소: 바꾼 것이 있으면 한 번 더 묻는다
    fireEvent.click(within(dialog).getByRole('button', { name: '취소' }))
    expect(within(dialog).getByText('쓰던 내용이 사라져요. 닫을까요?')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: '계속 쓰기' }))
    // 계속 쓰기는 저장하지 않는다 (버튼이 submit 버튼으로 재사용되면 여기서 저장돼 창이 닫힌다)
    await new Promise((r) => setTimeout(r, 50))
    expect(titles()).toEqual(['모임 캘린더가 새로 생겼어요', '서비스 점검 안내'])
    expect((within(dialog).getByLabelText(/^제목/) as HTMLInputElement).value).toBe('모임 캘린더 안내')
    // ESC 로 닫을 때도 묻고, 묻는 중의 ESC 는 내용을 둔 채 물음만 닫는다
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(within(dialog).getByText('쓰던 내용이 사라져요. 닫을까요?')).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(within(dialog).queryByText('쓰던 내용이 사라져요. 닫을까요?')).toBeNull()
    expect((within(dialog).getByLabelText(/^제목/) as HTMLInputElement).value).toBe('모임 캘린더 안내')
    // 다른 화면으로 가려 해도 (링크 · 브라우저 뒤로 가기) 같은 물음을 띄우고, 계속 쓰면 이동하지 않는다
    fireEvent.click(screen.getByText('다른 화면'))
    expect(within(dialog).getByText('쓰던 내용이 사라져요. 닫을까요?')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: '계속 쓰기' }))
    expect(within(dialog).queryByText('쓰던 내용이 사라져요. 닫을까요?')).toBeNull()
    expect((within(dialog).getByLabelText(/^제목/) as HTMLInputElement).value).toBe('모임 캘린더 안내')
    fireEvent.click(within(dialog).getByRole('button', { name: '저장' }))
    await waitFor(() => expect(titles()).toEqual(['모임 캘린더 안내', '서비스 점검 안내']))

    // 지우기: 삭제 확인을 거친다
    fireEvent.click(screen.getAllByRole('button', { name: '삭제' })[0])
    dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('“모임 캘린더 안내”')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: '삭제' }))
    await waitFor(() => expect(titles()).toEqual(['서비스 점검 안내']))
  })
})
