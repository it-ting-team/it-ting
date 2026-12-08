/**
 * 행동 기록 보내기 (lib/activity.ts, docs/api/12-activity.md): 경로 틀, 방문 식별자, 모아 보내기, 목 모드에서는 보내지 않음
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ACTIVITY_ENABLED, BATCH, createTracker, routePattern, visitId, VISIT_HEADER, type ActivityEvent } from '../lib/activity'
import { http } from '../api/client'

afterEach(() => { vi.unstubAllGlobals() })

describe('경로 틀', () => {
  it('주소의 실제 id 를 이름으로 바꿈', () => {
    expect(routePattern('/meetups/12', { id: '12' })).toBe('/meetups/[id]')
    expect(routePattern('/board/7', { postId: '7' })).toBe('/board/[postid]')
    expect(routePattern('/', {})).toBe('/')
    expect(routePattern('/chat', {})).toBe('/chat')
  })
  it('비밀번호 재설정 토큰처럼 주소에 든 값도 남지 않음', () => {
    expect(routePattern('/password-reset/AbC123_secret', { token: 'AbC123_secret' })).toBe('/password-reset/[token]')
  })
  it('틀로 바꾸지 못한 글자(한글 · 대문자)가 남으면 보내지 않음', () => {
    expect(routePattern('/burrow/두더지', {})).toBeNull()
    expect(routePattern('/password-reset/AbC123', {})).toBeNull()
  })
})

describe('방문 식별자', () => {
  it('소문자 UUID 이고 같은 탭에서는 같은 값', () => {
    const v = visitId()
    expect(v).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
    expect(visitId()).toBe(v)
    expect(sessionStorage.getItem('digul.visit')).toBe(v)
  })
  it('모든 API 요청의 헤더에 실림', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ success: true, data: null, error: null }), { status: 200 }))
    vi.stubGlobal('fetch', f)
    await http.get('/me')
    const [, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect((init.headers as Record<string, string>)[VISIT_HEADER]).toBe(visitId())
  })
})

describe('모아 보내기', () => {
  const setup = (enabled = true) => {
    const sent: { events: ActivityEvent[]; leaving: boolean }[] = []
    let timerFn: (() => void) | null = null
    const tracker = createTracker({
      enabled,
      send: (events, leaving) => { sent.push({ events, leaving }) },
      setTimer: (fn) => { timerFn = fn; return 1 },
      clearTimer: () => { timerFn = null },
    })
    return { tracker, sent, fire: () => { const fn = timerFn; timerFn = null; fn?.() } }
  }

  it('바로 보내지 않고 모았다가 시간이 되면 한 번에 보냄', () => {
    const { tracker, sent, fire } = setup()
    tracker.screen('/')
    tracker.track('CLICK', 'landing.signup')
    expect(sent).toHaveLength(0)
    fire()
    expect(sent).toEqual([{ events: [{ name: 'SCREEN_VIEW', target: '/' }, { name: 'CLICK', target: 'landing.signup' }], leaving: false }])
    expect(tracker.size()).toBe(0)
  })
  it(`${BATCH}개가 되면 기다리지 않고 보냄`, () => {
    const { tracker, sent } = setup()
    for (let i = 0; i < BATCH; i++) tracker.track('CLICK', `b${i}`)
    expect(sent).toHaveLength(1)
    expect(sent[0].events).toHaveLength(BATCH)
  })
  it('같은 화면에서 같은 노출은 한 번, 화면이 바뀌면 다시 셈. 같은 화면을 다시 알려도 진입은 한 번', () => {
    const { tracker, sent } = setup()
    tracker.screen('/meetups/[id]')
    tracker.screen('/meetups/[id]')
    tracker.impression('meetup.apply')
    tracker.impression('meetup.apply')
    tracker.screen('/meetups')
    tracker.impression('meetup.apply')
    tracker.flush(true)
    expect(sent[0].leaving).toBe(true)
    expect(sent[0].events.map((e) => `${e.name}:${e.target}`)).toEqual([
      'SCREEN_VIEW:/meetups/[id]', 'IMPRESSION:meetup.apply', 'SCREEN_VIEW:/meetups', 'IMPRESSION:meetup.apply',
    ])
  })
  it('경로 틀이 같아도 실제 주소가 다르면 다른 화면: 진입도 노출도 다시 셈. 보내는 것은 경로 틀뿐', () => {
    const { tracker, sent } = setup()
    tracker.screen('/meetups/[id]', '/meetups/12')
    tracker.impression('meetup.apply')
    tracker.screen('/meetups/[id]', '/meetups/12')
    tracker.screen('/meetups/[id]', '/meetups/13')
    tracker.impression('meetup.apply')
    tracker.flush()
    expect(sent[0].events.map((e) => `${e.name}:${e.target}`)).toEqual([
      'SCREEN_VIEW:/meetups/[id]', 'IMPRESSION:meetup.apply', 'SCREEN_VIEW:/meetups/[id]', 'IMPRESSION:meetup.apply',
    ])
    expect(JSON.stringify(sent)).not.toMatch(/12|13/)
  })
  it('서버가 받지 않는 글자의 이름은 버림', () => {
    const { tracker, sent } = setup()
    tracker.track('CLICK', '두더지@example.com')
    tracker.track('CLICK', 'Landing Signup')
    tracker.flush()
    expect(sent).toHaveLength(0)
  })
  it('꺼져 있으면(목 모드) 아무것도 모으지 않음. 테스트와 목 사이트의 기본값이 꺼짐', () => {
    const { tracker, sent } = setup(false)
    tracker.screen('/')
    tracker.track('CLICK', 'landing.signup')
    tracker.flush()
    expect(sent).toHaveLength(0)
    expect(ACTIVITY_ENABLED).toBe(false)
  })
  it('보내다 예외가 나도 호출한 쪽으로 새지 않음', () => {
    const tracker = createTracker({ enabled: true, send: () => { throw new Error('x') } })
    tracker.track('CLICK', 'a')
    expect(() => tracker.flush()).not.toThrow()
  })
})
