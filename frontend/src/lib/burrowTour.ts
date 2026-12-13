/**
 * 내 땅굴 처음 방문 둘러보기 (KAN-115, docs/work/KAN-115.md). 화면은 screens/burrow/BurrowTour.tsx
 * - 처음 한 번만: 이 브라우저의 localStorage 에 사용자 id 별로 "봤음" (이펙트 · 미니맵 설정과 같은 방식. 서버에는 저장하지 않음)
 * - 주소 ?tour=1 이면 봤어도 다시 (설정의 "디굴디굴 사용법 다시보기", KAN-158)
 * - 강조할 곳은 화면 요소의 data-tour 표시로 찾음. 같은 표시가 여럿이면 한 덩어리로 합침 (1단계: 메뉴 + 알림 · 설정)
 */

/** data-tour 표시 이름 */
export type TourTarget = 'gnb' | 'mode-toggle' | 'mailbox' | 'regulars' | 'roomnote' | 'mole'

export interface TourSpot { target: TourTarget; text: string }
export interface TourStep { spots: TourSpot[] }

/** 단계와 설명 (테스트 서버 확인 목록 2026-12 · 단골 문구는 명세 04 "숫자만"에 맞춤, 2026-12-09 사용자 · 3단계 내 두더지는 KAN-118) */
export const TOUR_STEPS: readonly TourStep[] = [
  { spots: [{ target: 'gnb', text: '게시판·모임·채팅에서 친구들과 이야기를 나눌 수 있어요' }] },
  { spots: [{ target: 'mode-toggle', text: '탐색에서 다른 두더지의 땅굴로 놀러 갈 수 있어요' }] },
  {
    spots: [
      { target: 'mailbox', text: '친구들이 남긴 방명록을 볼 수 있어요' },
      { target: 'regulars', text: '내 땅굴을 단골로 담은 친구가 몇 명인지 볼 수 있어요' },
      { target: 'roomnote', text: '방노트를 접었다 펼 수 있어요' },
      // 내 두더지: 행동 휠(KAN-118)의 두더지 버튼(components/MoleActions.tsx). 천장에서 떨어지는 중 · 화면 밖이면 크기 0 이라 빠짐
      { target: 'mole', text: '두더지를 누르면 인사·두리번 같은 행동을 할 수 있어요' },
    ],
  },
]

/** 둘러보기가 끝난 뒤 꾸미기 안내 말풍선을 보여 줄 시간 (2026-12-09 사용자) */
export const DECOR_HINT_MS = 4000

const KEY = 'digul.burrowTour.v1'

/** 지금 저장된 "봤음" 사용자 id 목록. 저장소가 막혀 있으면 이 탭 메모리에만 */
let mem: string[] = []
function readSeen(): string[] {
  try {
    const raw = localStorage.getItem(KEY)
    const v: unknown = raw ? JSON.parse(raw) : []
    if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string')
  } catch { /* 저장소 없음 · 깨진 값 */ }
  return mem
}

export function tourSeen(userId: string): boolean {
  return readSeen().includes(userId) || mem.includes(userId)
}

export function markTourSeen(userId: string): void {
  if (!mem.includes(userId)) mem = [...mem, userId]
  const list = readSeen()
  if (list.includes(userId)) return
  try { localStorage.setItem(KEY, JSON.stringify([...list, userId])) } catch { /* 이 탭에서만 */ }
}

/** 둘러보기를 띄울지: ?tour=1 이면 늘, 아니면 이 사용자가 아직 안 봤을 때 */
export function shouldShowTour(userId: string, tourParam: string | null): boolean {
  return tourParam === '1' || !tourSeen(userId)
}

/* ---------- 사각형 ---------- */
/** 화면(뷰포트) 기준 px 사각형 */
export interface Box { x: number; y: number; w: number; h: number }

/** 여러 사각형을 감싸는 하나. 크기 0 인 것(display:none · hidden)은 뺌. 남는 게 없으면 null */
export function unionBox(boxes: readonly Box[]): Box | null {
  const real = boxes.filter((b) => b.w > 0 && b.h > 0)
  if (real.length === 0) return null
  const x0 = Math.min(...real.map((b) => b.x)), y0 = Math.min(...real.map((b) => b.y))
  const x1 = Math.max(...real.map((b) => b.x + b.w)), y1 = Math.max(...real.map((b) => b.y + b.h))
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/** 사방으로 pad 만큼 넓힘 (강조 테두리가 버튼에 붙지 않게) */
export function padBox(b: Box, pad: number): Box {
  return { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 }
}

/** 두 목록이 0.5px 안으로 같은지 (같으면 다시 그리지 않음) */
export function sameBoxes(a: readonly (Box | null)[], b: readonly (Box | null)[]): boolean {
  if (a.length !== b.length) return false
  return a.every((x, i) => {
    const y = b[i]
    if (!x || !y) return x === y
    return Math.abs(x.x - y.x) < .5 && Math.abs(x.y - y.y) < .5 && Math.abs(x.w - y.w) < .5 && Math.abs(x.h - y.h) < .5
  })
}

/**
 * 설명 한 줄을 놓을 자리: 강조한 곳이 화면 위쪽 절반이면 아래에, 아니면 위에. 가로는 강조한 곳 가운데에 맞추되 화면 밖으로 나가지 않게 (가운데 기준 x).
 * 돌려주는 값: 설명 상자의 가운데 x, 위 · 아래 기준 y, 위/아래
 */
export function captionPlace(b: Box, view: { w: number; h: number }, o: { gap?: number; halfWidth?: number; margin?: number } = {}): { cx: number; y: number; below: boolean } {
  const gap = o.gap ?? 14, half = o.halfWidth ?? 150, margin = o.margin ?? 16
  const below = b.y + b.h / 2 < view.h / 2
  const lo = margin + half, hi = view.w - margin - half
  const cx = lo > hi ? view.w / 2 : Math.min(hi, Math.max(lo, b.x + b.w / 2))
  return { cx, y: below ? b.y + b.h + gap : b.y - gap, below }
}

/**
 * 아래 "1 / 3 · 건너뛰기"의 가운데 x. 기본은 화면 가운데, 강조한 곳(2단계 토글처럼 아래쪽에 있는 것)과 겹치면 그 오른쪽으로 비켜남.
 * foot = 그 줄의 반폭 · 아래에서 띄운 거리 · 높이
 */
export function footCenterX(holes: readonly Box[], view: { w: number; h: number }, foot = { half: 70, bottom: 28, h: 26 }): number {
  const top = view.h - foot.bottom - foot.h, bottom = view.h - foot.bottom
  let cx = view.w / 2
  for (let i = 0; i < holes.length + 1; i++) {
    const hit = holes.find((b) => b.y < bottom && b.y + b.h > top && b.x < cx + foot.half && b.x + b.w > cx - foot.half)
    if (!hit) return cx
    cx = hit.x + hit.w + 20 + foot.half
  }
  return cx
}
