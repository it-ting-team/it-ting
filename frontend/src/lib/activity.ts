/**
 * 행동 기록 보내기 (docs/api/12-activity.md, docs/infra/monitoring-metrics.md "새로 기록할 것")
 *
 * - 화면 진입(SCREEN_VIEW), 버튼 · 카드가 보임(IMPRESSION), 누름(CLICK)을 모아 POST /api/v1/activity-events 로 보낸다
 * - 보내는 값은 종류와 이름뿐이다. 화면은 경로 틀('/meetups/[id]')만, 버튼은 data-track 에 적은 이름만 보낸다.
 *   주소의 실제 id, 입력한 글, 닉네임은 보내지 않는다
 * - 방문 식별자: 탭마다 임의의 UUID 하나 (sessionStorage). 탭을 닫으면 사라진다. 모든 API 요청의 X-Itting-Visit 헤더에도 실린다
 *   (api/client.ts) → 서버가 남기는 로그인 · 가입 인증 단계와 같은 흐름으로 이어진다
 * - 목 모드에서는 아무것도 보내지 않는다. 실패해도 사용자에게 알리지 않고 다시 보내지 않는다 (지표용이라 몇 줄 빠져도 된다)
 * - 버튼에 이름 붙이기: <button data-track="meetup.apply">. 이름은 영어 소문자 · 숫자 · _ . - 로 '화면.무엇'
 */
import { API_BASE, API_MODE } from '../api/config'

export type ActivityName = 'SCREEN_VIEW' | 'IMPRESSION' | 'CLICK'
export interface ActivityEvent { name: ActivityName; target: string }

export const VISIT_HEADER = 'X-Itting-Visit'
const VISIT_KEY = 'digul.visit'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
/** 서버가 받는 target 의 글자 (ActivityEventsRequest.TARGET_PATTERN 과 같게) */
const TARGET = /^[a-z0-9_./[\]-]{1,80}$/
/** 한 번에 보내는 개수 (서버 상한) */
export const BATCH = 20
/** 모으기 시작한 뒤 보내기까지 기다리는 시간 */
const FLUSH_MS = 5_000
/** 모아 두는 상한. 보내지 못하고 쌓이기만 하면 오래된 것부터 버린다 */
const QUEUE_MAX = 200

let memoryVisit: string | null = null

function newUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // randomUUID 가 없는 곳(http 로 연 개발 서버 등)
  const b = new Uint8Array(16)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(b)
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** 이 탭의 방문 식별자. 없으면 만든다. 저장소가 막힌 곳에서는 메모리에만 둔다 */
export function visitId(): string {
  if (memoryVisit) return memoryVisit
  try {
    const saved = sessionStorage.getItem(VISIT_KEY)
    if (saved && UUID.test(saved)) { memoryVisit = saved; return saved }
  } catch { /* 저장소가 막힌 곳 */ }
  const made = newUuid()
  memoryVisit = made
  try { sessionStorage.setItem(VISIT_KEY, made) } catch { /* 저장소가 막힌 곳 */ }
  return made
}

/**
 * 주소를 경로 틀로 바꾼다: ('/meetups/12', { id: '12' }) → '/meetups/[id]', ('/board/7', { postId: '7' }) → '/board/[postid]'
 * 주소에 든 실제 id 가 기록에 남지 않게 한다. 틀로 바꿀 수 없는 글자가 남으면 null (보내지 않음)
 */
export function routePattern(pathname: string, params: Record<string, string | string[] | undefined>): string | null {
  const byValue = new Map<string, string>()
  for (const [key, value] of Object.entries(params)) {
    for (const v of Array.isArray(value) ? value : value == null ? [] : [value]) {
      byValue.set(v, key)
      try { byValue.set(decodeURIComponent(v), key); byValue.set(encodeURIComponent(v), key) } catch { /* 깨진 인코딩 */ }
    }
  }
  const parts = pathname.split('/').map((seg) => {
    if (!seg) return seg
    const key = byValue.get(seg)
    // 이름은 소문자로 (서버가 받는 글자에 대문자가 없다): postId → [postid]
    return key ? `[${key.toLowerCase()}]` : seg
  })
  const pattern = parts.join('/') || '/'
  return TARGET.test(pattern) ? pattern : null
}

export interface Tracker {
  track(name: ActivityName, target: string): void
  /** 지금 모은 것을 보낸다. 탭을 떠날 때는 keepalive 로 */
  flush(leaving?: boolean): void
  /**
   * 화면 진입. 같은 화면에서 같은 이름의 노출은 한 번만 세고, 화면이 바뀌면 다시 센다.
   * key 는 같은 화면인지 가르는 값(실제 주소). 보내지 않고 메모리에서만 견준다:
   * '/meetups/12' → '/meetups/13' 은 경로 틀이 같아도 다른 화면이다
   */
  screen(pattern: string, key?: string): void
  impression(target: string): void
  /** 테스트용 */
  size(): number
}

export function createTracker(o: {
  enabled: boolean
  send: (events: ActivityEvent[], leaving: boolean) => void
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (t: unknown) => void
}): Tracker {
  const setTimer = o.setTimer ?? ((fn, ms) => setTimeout(fn, ms))
  const clearTimer = o.clearTimer ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>))
  let queue: ActivityEvent[] = []
  let timer: unknown = null
  let lastScreen: string | null = null
  const seen = new Set<string>()

  const flush = (leaving = false) => {
    if (timer != null) { clearTimer(timer); timer = null }
    while (queue.length) {
      const batch = queue.slice(0, BATCH)
      queue = queue.slice(BATCH)
      try { o.send(batch, leaving) } catch { /* 보내지 못해도 넘어감 */ }
    }
  }
  const track = (name: ActivityName, target: string) => {
    if (!o.enabled || !TARGET.test(target)) return
    queue.push({ name, target })
    if (queue.length > QUEUE_MAX) queue = queue.slice(queue.length - QUEUE_MAX)
    if (queue.length >= BATCH) { flush(); return }
    if (timer == null) timer = setTimer(() => { timer = null; flush() }, FLUSH_MS)
  }
  return {
    track,
    flush,
    screen(pattern, key = pattern) {
      if (key === lastScreen) return
      lastScreen = key
      seen.clear()
      track('SCREEN_VIEW', pattern)
    },
    impression(target) {
      if (seen.has(target)) return
      seen.add(target)
      track('IMPRESSION', target)
    },
    size: () => queue.length,
  }
}

function post(events: ActivityEvent[], leaving: boolean) {
  void fetch(`${API_BASE}/activity-events`, {
    method: 'POST',
    credentials: 'include',
    keepalive: leaving,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', [VISIT_HEADER]: visitId() },
    body: JSON.stringify({ visitId: visitId(), events }),
  }).catch(() => { /* 지표용 기록이라 실패는 알리지 않음 */ })
}

/** 실제 서버를 부르는 빌드에서만 보낸다 (목 사이트 · 로컬 목 모드는 보내지 않음) */
export const ACTIVITY_ENABLED = API_MODE === 'real'

export const activity: Tracker = createTracker({ enabled: ACTIVITY_ENABLED, send: post })
