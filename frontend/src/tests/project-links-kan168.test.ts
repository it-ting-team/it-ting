/**
 * 관통 프로젝트 링크 (KAN-168): 주소 검사 · 방노트의 칸(0 · 1 · 5개, 더 보기, 남의 땅굴에서 숨김) · 내 정보 수정(추가 · 잘못된 주소 · 순서 · 삭제) · 목 서버 규칙
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement as h, type ReactNode } from 'react'
import { MemoryRouter } from './memoryRouter'
import MyInfoEdit from '../screens/burrow/MyInfoEdit'
import { ProjectLinks } from '../screens/burrow/ProjectLinks'
import { RoomNoteBody } from '../screens/burrow/RoomNote'
import { blankProject, projectsValid } from '../screens/burrow/ProjectLinksEdit'
import { burrowApi, toMyBurrow, toProfileUpdate, type ProfileDraft, type ProfileUpdateRequest } from '../api/burrow'
import { exploreApi, toBurrow } from '../api/explore'
import { toDtoId } from '../api/common/ids'
import { getMyProjects, setMyProjects } from '../data/projectLinks'
import { USERS } from '../data/mock'
import type { ProjectLink, User } from '../data/types'
import { PROJECT_LINKS_MAX, domainOf, isHttpUrl, projectUrlMessage } from '../lib/validation'

beforeAll(() => { sessionStorage.setItem('digul.api.knobs', 'fast') })
beforeEach(() => { setMyProjects([]) })
afterEach(() => { cleanup() })

const link = (n: number, over: Partial<ProjectLink> = {}): ProjectLink => ({ id: `p${n}`, title: `프로젝트 ${n}`, summary: `소개 ${n}`, url: `https://example.com/${n}`, ...over })
const links = (n: number) => Array.from({ length: n }, (_, i) => link(i + 1))
const codeOf = async (p: Promise<unknown>) => { try { await p; return null } catch (e) { return e as { code: string; fields?: { field: string }[] } } }

describe('주소 검사', () => {
  it('http · https 만 받음', () => {
    for (const ok of ['https://github.com/a/b', 'http://localhost:3000', 'HTTPS://Example.com', 'https://한글.kr/길']) expect(isHttpUrl(ok), ok).toBe(true)
    for (const bad of ['', 'github.com/a', 'ftp://a.com', 'javascript:alert(1)', 'https://', 'https://a b.com', 'https://a.com/\nx', ' data:text/html,x']) expect(isHttpUrl(bad), bad).toBe(false)
  })
  it('안내 문구: 앞이 빠진 주소 · 형식이 틀린 주소', () => {
    expect(projectUrlMessage('')).toBeNull()
    expect(projectUrlMessage('https://github.com/a')).toBeNull()
    expect(projectUrlMessage('github.com/a')).toBe('http:// 또는 https://로 시작하는 주소를 적어 주세요')
    expect(projectUrlMessage('javascript:alert(1)')).toBe('http:// 또는 https://로 시작하는 주소를 적어 주세요')
    expect(projectUrlMessage('https://a b')).toBe('주소 형식을 확인해 주세요')
  })
  it('도메인: www. 는 떼고, 주소가 아니면 빈 글자', () => {
    expect(domainOf('https://www.github.com/a/b?x=1')).toBe('github.com')
    expect(domainOf('https://lab.ssafy.com/x')).toBe('lab.ssafy.com')
    expect(domainOf('javascript:alert(1)')).toBe('')
  })
})

describe('"관통 프로젝트" 칸', () => {
  it('남의 땅굴: 없으면 칸을 그리지 않음', () => {
    const { container } = render(h(ProjectLinks, { projects: [] }))
    expect(container.innerHTML).toBe('')
  })
  it('내 땅굴: 없으면 안내 + [추가]', () => {
    const onAdd = vi.fn()
    render(h(ProjectLinks, { projects: [], onAdd }))
    expect(screen.getByRole('heading', { name: '관통 프로젝트' })).toBeTruthy()
    expect(screen.getByText('관통 프로젝트를 올려 보세요.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /추가/ }))
    expect(onAdd).toHaveBeenCalledTimes(1)
  })
  it('카드: 제목 · 소개 · 도메인, 새 탭으로 열고 rel 을 붙임. 소개가 없으면 그 줄을 뺌', () => {
    render(h(ProjectLinks, { projects: [link(1, { url: 'https://www.github.com/a/b' }), link(2, { summary: '' })] }))
    const [a, b] = screen.getAllByRole('link') as HTMLAnchorElement[]
    expect(a.getAttribute('href')).toBe('https://www.github.com/a/b')
    expect(a.target).toBe('_blank')
    expect(a.rel).toBe('noopener noreferrer')
    expect(within(a).getByText('프로젝트 1').tagName).toBe('STRONG')
    expect(within(a).getByText('소개 1')).toBeTruthy()
    expect(within(a).getByText('github.com')).toBeTruthy()
    expect(within(b).queryByText(/소개/)).toBeNull()
    expect(screen.queryByRole('button')).toBeNull() // 3개 이하면 더 보기 없음
  })
  it('5개: 3개만 보이고 "더 보기 (2)" → 모두 → "접기" → 다시 3개', () => {
    render(h(ProjectLinks, { projects: links(5) }))
    expect(screen.getAllByRole('link')).toHaveLength(3)
    const more = screen.getByRole('button', { name: '더 보기 (2)' })
    expect(more.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(more)
    expect(screen.getAllByRole('link')).toHaveLength(5)
    const fold = screen.getByRole('button', { name: '접기' })
    expect(fold.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(fold)
    expect(screen.getAllByRole('link')).toHaveLength(3)
  })
  it('http(s) 가 아닌 주소는 링크로 그리지 않음', () => {
    render(h(ProjectLinks, { projects: [link(1, { url: 'javascript:alert(1)' })] }))
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('프로젝트 1')).toBeTruthy()
  })
  it('방노트: Q&A 바로 위에 놓이고, 프로젝트가 없는 주인은 칸이 없음', () => {
    const owner: User = { id: 'u1', nickname: '새벽산책', affiliation: 'SSAFY 14기 · 서울 · 2층', intro: '', interests: ['러닝'], qna: [{ q: 'Q1. 질문', a: '답' }], projects: links(1) }
    const { container, rerender } = render(h(RoomNoteBody, { owner, shared: [] }))
    const heads = [...container.querySelectorAll('h3')].map((x) => x.textContent)
    expect(heads).toEqual(['관통 프로젝트', 'Q&A'])
    rerender(h(RoomNoteBody, { owner: { ...owner, projects: [] }, shared: [] }))
    expect([...container.querySelectorAll('h3')].map((x) => x.textContent)).toEqual(['Q&A'])
  })
})

function wrap(children: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(h(QueryClientProvider, { client: qc }, h(MemoryRouter, null, children)))
}
async function openEdit(props: { focusProjects?: boolean } = {}) {
  const initial = toMyBurrow(await burrowApi.myBurrow())
  const onSaved = vi.fn()
  wrap(h(MyInfoEdit, { initial, onCancel: () => {}, onSaved, ...props }))
  const save = screen.getByRole('button', { name: /저장하기/ }) as HTMLButtonElement
  await waitFor(() => expect(save.disabled).toBe(false))
  return { save, onSaved }
}
const type = (label: RegExp | string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

describe('내 정보 수정 · 관통 프로젝트', () => {
  it('추가 → 잘못된 주소는 바로 안내하고 저장을 막음 → 고치면 저장되고 응답에 담김', async () => {
    const { save, onSaved } = await openEdit()
    fireEvent.click(screen.getByRole('button', { name: /프로젝트 추가/ }))
    // 아무것도 적지 않은 새 줄은 저장을 막지 않음
    expect(save.disabled).toBe(false)
    type(/^제목/, '오늘 뭐 먹지')
    expect(screen.getByText('7 / 30')).toBeTruthy()
    type(/^한 줄 소개/, '점심 메뉴 투표')
    type(/^주소/, 'github.com/ssafy/lunch')
    expect(screen.getByRole('alert').textContent).toBe('http:// 또는 https://로 시작하는 주소를 적어 주세요')
    expect(save.disabled).toBe(true)
    type(/^주소/, 'https://github.com/ssafy/lunch')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(save.disabled).toBe(false)
    await act(async () => { fireEvent.click(save) })
    await waitFor(() => expect(onSaved).toHaveBeenCalled(), { timeout: 3000 })
    const [b] = onSaved.mock.calls[0]
    expect(b.projects).toHaveLength(1)
    expect(b.projects[0]).toMatchObject({ title: '오늘 뭐 먹지', summary: '점심 메뉴 투표', url: 'https://github.com/ssafy/lunch' })
    expect(getMyProjects()).toHaveLength(1)
  })
  it('제목은 30자, 소개는 60자에서 잘림', async () => {
    await openEdit()
    fireEvent.click(screen.getByRole('button', { name: /프로젝트 추가/ }))
    type(/^제목/, '가'.repeat(40))
    expect((screen.getByLabelText(/^제목/) as HTMLInputElement).value).toHaveLength(30)
    type(/^한 줄 소개/, '나'.repeat(70))
    expect((screen.getByLabelText(/^한 줄 소개/) as HTMLInputElement).value).toHaveLength(60)
  })
  it('순서 바꾸기(↑ ↓)와 삭제가 저장에 반영되고, 남은 줄의 id 는 그대로', async () => {
    setMyProjects(links(3))
    const { save, onSaved } = await openEdit()
    expect((screen.getByRole('button', { name: '프로젝트 1 위로' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: '프로젝트 3 아래로' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: '프로젝트 3 위로' }))
    fireEvent.click(screen.getByRole('button', { name: '프로젝트 1 삭제' }))
    expect(screen.getByRole('status').textContent).toBe('프로젝트 1을(를) 지웠어요')
    await act(async () => { fireEvent.click(save) })
    await waitFor(() => expect(onSaved).toHaveBeenCalled(), { timeout: 3000 })
    expect(getMyProjects().map((x) => x.id)).toEqual(['p3', 'p2'])
  })
  it('수정: 펜을 누르면 그 자리에서 칸이 펼쳐지고, 제목을 비우면 접히지 않고 저장이 막힘', async () => {
    setMyProjects(links(1))
    const { save } = await openEdit()
    expect(screen.queryByLabelText(/^제목/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '프로젝트 1 수정' }))
    const title = screen.getByLabelText(/^제목/) as HTMLInputElement
    expect(title.value).toBe('프로젝트 1')
    fireEvent.change(title, { target: { value: '' } })
    fireEvent.blur(title)
    expect(screen.getByRole('alert').textContent).toBe('제목을 입력해 주세요')
    expect(screen.queryByRole('button', { name: '접기' })).toBeNull()
    expect(save.disabled).toBe(true)
  })
  it('내 땅굴의 빈 칸 [추가]로 들어오면 새 줄이 펼쳐져 제목 칸에 초점. 그대로 두면 바뀐 것이 없는 것으로 봄', async () => {
    const initial = toMyBurrow(await burrowApi.myBurrow())
    const onDirtyChange = vi.fn()
    wrap(h(MyInfoEdit, { initial, focusProjects: true, onCancel: () => {}, onSaved: () => {}, onDirtyChange }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(/^제목/)))
    expect(onDirtyChange).not.toHaveBeenCalledWith(true)
    type(/^제목/, '새 프로젝트 이름')
    await waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(true))
  })
  it(`${PROJECT_LINKS_MAX}개가 되면 추가를 끄고 까닭을 보여 줌`, async () => {
    setMyProjects(links(PROJECT_LINKS_MAX))
    await openEdit()
    expect((screen.getByRole('button', { name: /프로젝트 추가/ }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(`${PROJECT_LINKS_MAX}개까지 올릴 수 있어요.`)).toBeTruthy()
  })
})

describe('요청 본문 · 목 서버', () => {
  const base = async (): Promise<ProfileUpdateRequest> => {
    const d = await burrowApi.myBurrow()
    return { nickname: d.owner.nickname!, campusFloorId: d.campusFloorId, interestIds: d.interests.map((i) => i.id), answers: d.answers.map((a) => ({ introQuestionId: a.introQuestionId, answer: a.answer })), intro: d.intro }
  }
  it('화면 값 → 본문: 빈 새 줄은 빼고, 저장된 줄만 id 를 담고, 앞뒤 공백을 지우고, 빈 소개는 null', async () => {
    const d: ProfileDraft = {
      nickname: 'a', intro: '', campus: '서울', floor: 2, interests: [], qna: [],
      projects: [{ key: 'p1', id: 'p1', title: ' 하나 ', summary: '  ', url: ' https://a.com ' }, blankProject(), { key: 'new-x', id: null, title: '둘', summary: '소개', url: 'https://b.com' }],
    }
    const body = toProfileUpdate(d, { categories: [], byName: new Map() } as never, '서울|2')
    expect(body.projects).toEqual([{ id: toDtoId('p1'), title: '하나', summary: null, url: 'https://a.com' }, { title: '둘', summary: '소개', url: 'https://b.com' }])
    expect('projects' in toProfileUpdate({ ...d, projects: undefined }, { categories: [], byName: new Map() } as never, '서울|2')).toBe(false)
    expect(projectsValid(d.projects)).toBe(true)
    expect(projectsValid([{ key: 'k', id: null, title: '제목만', summary: '', url: '' }])).toBe(false)
  })
  it('projects 키가 없으면 그대로 두고, 빈 목록이면 모두 지움', async () => {
    setMyProjects(links(2))
    const b = await base()
    expect((await burrowApi.updateProfile(b)).projects).toHaveLength(2)
    expect((await burrowApi.updateProfile({ ...b, projects: [] })).projects).toEqual([])
  })
  it('서버 규칙: 31개 · http(s) 가 아닌 주소 · 긴 제목 · 내 것이 아닌 id 는 400 INVALID_INPUT', async () => {
    setMyProjects(links(1))
    const b = await base()
    const item = { title: '제목', summary: null, url: 'https://a.com' }
    const many = await codeOf(burrowApi.updateProfile({ ...b, projects: Array.from({ length: PROJECT_LINKS_MAX + 1 }, () => item) }))
    expect(many).toMatchObject({ code: 'INVALID_INPUT', fields: [{ field: 'projects' }] })
    const bad = await codeOf(burrowApi.updateProfile({ ...b, projects: [{ ...item, url: 'ftp://a.com' }, { ...item, title: '가'.repeat(31) }, { ...item, id: toDtoId('pl-someone-1') }] }))
    expect(bad?.code).toBe('INVALID_INPUT')
    expect(bad?.fields?.map((f) => f.field)).toEqual(['projects[0].url', 'projects[1].title', 'projects[2].id'])
    expect(getMyProjects().map((x) => x.id)).toEqual(['p1']) // 실패하면 그대로
  })
  it('남의 땅굴 조회에도 주인의 프로젝트가 담김', async () => {
    const someone = Object.keys(USERS).find((id) => id !== 'me')!
    const dto = await exploreApi.userBurrow(toDtoId(someone))
    expect(Array.isArray(dto.projects)).toBe(true)
    expect(toBurrow(dto).owner.projects).toHaveLength(dto.projects.length)
  })
})
