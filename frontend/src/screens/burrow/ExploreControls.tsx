import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { CloseIcon } from '../../components/Icons'
import c from './ExploreControls.module.css'

/*
 * 탐색 두 보기(마을 탐험 ExploreBurrow · 마을지도 ExploreMap)가 같이 쓰는 조작 (KAN-140)
 * - 오른쪽 아래 세로 줄: 확대 알약(+ · 단계 점 · −) → (마을지도만) 나 → ?
 * - 아래 조작 안내 바: 오른쪽 끝 × 로 닫음. 보기마다 처음 3번 들어올 때만 저절로 보이고, × 를 누르면 그 뒤로는 안 보임. ? 로 다시 띄움
 */

/** 안내 바가 저절로 보이는 방문 수 (보기마다) */
export const HINT_AUTO_VISITS = 3

type HintRecord = { seen: number; closed: boolean }
const hintKey = (view: string) => `digul.exploreHint.${view}`
// localStorage 가 막힌 곳(사생활 모드 등)에서도 한 페이지 안에서는 이어지게 메모리에도 둠
const memHint = new Map<string, HintRecord>()

function readHint(view: string): HintRecord {
  try {
    const raw = localStorage.getItem(hintKey(view))
    if (raw) {
      const v = JSON.parse(raw) as Partial<HintRecord>
      return { seen: Number.isFinite(v.seen) ? Math.max(0, Number(v.seen)) : 0, closed: v.closed === true }
    }
  } catch { /* 저장소 없음 · 깨진 값: 메모리 값으로 */ }
  return memHint.get(view) ?? { seen: 0, closed: false }
}
function writeHint(view: string, r: HintRecord) {
  memHint.set(view, r)
  try { localStorage.setItem(hintKey(view), JSON.stringify(r)) } catch { /* 저장소 없음: 메모리에만 */ }
}

/**
 * 조작 안내 바를 보일지. 이 화면에 그 보기로 처음 들어올 때 방문 1번을 세고(같은 화면에서 보기를 오가도 보기마다 한 번),
 * 닫은 적이 없고 HINT_AUTO_VISITS 번째 방문까지면 보임. close = 닫고 기억, show = [?] 로 다시 띄움(기억은 그대로)
 */
export function useExploreHint(view: string) {
  const counted = useRef(new Set<string>())
  const [open, setOpen] = useState<Record<string, boolean>>({})
  useEffect(() => {
    if (counted.current.has(view)) return
    counted.current.add(view)
    const r = readHint(view)
    const seen = r.seen + 1
    writeHint(view, { ...r, seen })
    setOpen((o) => ({ ...o, [view]: !r.closed && seen <= HINT_AUTO_VISITS }))
  }, [view])
  const close = useCallback(() => {
    writeHint(view, { ...readHint(view), closed: true })
    setOpen((o) => ({ ...o, [view]: false }))
  }, [view])
  const show = useCallback(() => setOpen((o) => ({ ...o, [view]: true })), [view])
  return { open: !!open[view], close, show }
}
export type ExploreHint = ReturnType<typeof useExploreHint>

/** 조작 안내 바가 보일 때 토스트를 띄울 높이: 바(아래 88px, 높이 약 32px) 위로 12px (KAN-147). 안 보이면 토스트 기본 자리 */
export const toastBottom = (hint: ExploreHint) => (hint.open ? 132 : undefined)

/** 아래 조작 안내 바. 모양 · 투명도 · 글꼴은 보기마다의 className 그대로, 오른쪽 끝에 × */
export function ControlHint({ hint, className, style, children }: { hint: ExploreHint; className: string; style?: React.CSSProperties; children: ReactNode }) {
  if (!hint.open) return null
  return (
    <div className={`${className} ${c.hintRow}`} style={style} role="note" aria-label="조작 안내">
      <p>{children}</p>
      <button type="button" className={c.hintClose} onClick={hint.close} aria-label="안내 닫기" title="안내 닫기">
        <CloseIcon size={12} />
      </button>
    </div>
  )
}

/** 오른쪽 아래 세로 줄 (알약 → 동그란 버튼들). right 는 방노트를 따라 style 로 */
export function RightControls({ style, children }: { style?: React.CSSProperties; children: ReactNode }) {
  return <div className={c.right} style={style}>{children}</div>
}

/** 확대 알약: + (가까이) · 단계 점 · − (멀리). 마을 탐험 · 마을지도 같은 모양 */
export function ZoomPill<L extends string>({ levels, names, value, onIn, onOut, onPick, canIn, canOut, label, inLabel, outLabel }: {
  /** 가까이 → 멀리 순서 */
  levels: readonly L[]
  names: Record<L, string>
  value: L
  onIn: () => void
  onOut: () => void
  onPick: (lv: L) => void
  canIn: boolean
  canOut: boolean
  label: string
  inLabel: string
  outLabel: string
}) {
  return (
    <div className={c.zoom} role="group" aria-label={label}>
      <button type="button" className={c.zoomStep} onClick={onIn} disabled={!canIn} aria-label={inLabel} title="가까이 (+)">+</button>
      {levels.map((lv) => (
        <button key={lv} type="button" className={c.zoomDot} onClick={() => onPick(lv)} aria-pressed={value === lv} aria-label={`${names[lv]} 보기`} title={names[lv]}><i /></button>
      ))}
      <button type="button" className={c.zoomStep} onClick={onOut} disabled={!canOut} aria-label={outLabel} title="멀리 (−)">−</button>
    </div>
  )
}

/** 알약 아래 동그란 버튼 (나 · ?) */
export function RoundButton({ children, className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={className ? `${c.round} ${className}` : c.round} {...p}>{children}</button>
}

/** [?] 조작 안내 다시 보기 */
export function HelpButton({ hint }: { hint: ExploreHint }) {
  return <RoundButton onClick={hint.show} aria-label="조작 안내 보기" title="조작 안내 보기">?</RoundButton>
}
