import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { focusablesIn } from '../../lib/a11y'
import { captionPlace, footCenterX, padBox, sameBoxes, TOUR_STEPS, unionBox, type Box, type TourStep, type TourTarget } from '../../lib/burrowTour'
import s from './BurrowTour.module.css'

/** 강조 테두리와 버튼 사이 여백 · 둥근 모서리 (px) */
const PAD = 8
const RADIUS = 14
/** 설명 한 줄의 절반 폭 (화면 끝에서 잘리지 않게 가운데를 이만큼 안쪽에 둠). CSS .caption max-width 의 절반 */
const CAPTION_HALF = 210

export type TourEnd = 'finished' | 'skipped'

/** data-tour 표시가 붙은 요소들을 재서 한 덩어리로 (없거나 숨어 있으면 null) */
function measure(target: TourTarget): Box | null {
  const els = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`))
  const u = unionBox(els.map((el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } }))
  return u && padBox(u, PAD)
}

const viewNow = () => ({ w: window.innerWidth, h: window.innerHeight })

/**
 * 내 땅굴 처음 방문 둘러보기 (KAN-115, lib/burrowTour.ts).
 * - 화면 전체를 어둡게 덮고(SVG 마스크) 강조할 곳만 둥근 사각형으로 뚫어 테두리를 두름. 옆에 설명 한 줄
 * - 어두운 곳(강조한 곳 포함)을 누르면 다음 단계, 마지막 단계 뒤엔 끝. 아래 "1 / 3 · 건너뛰기". Esc = 건너뛰기
 * - 강조할 곳은 열려 있는 동안 프레임마다 다시 재고, 바뀌었을 때만 다시 그림 (창 크기 · 카메라 이동 · 3D 우체통이 화면에서 움직임)
 * - 화면 읽기: 대화상자(aria-modal), 뒤 화면은 inert. 단계가 바뀌면 설명을 읽어 줌(aria-live). 덮개 전체가 "다음 안내" 버튼, Tab 은 그 버튼과 "건너뛰기" 사이만
 */
export default function BurrowTour({ onEnd, steps = TOUR_STEPS }: { onEnd: (how: TourEnd) => void; steps?: readonly TourStep[] }) {
  const [step, setStep] = useState(0)
  const spots = steps[step].spots
  const [boxes, setBoxes] = useState<(Box | null)[]>([])
  const [view, setView] = useState(viewNow)
  const root = useRef<HTMLDivElement>(null)
  const nextBtn = useRef<HTMLButtonElement>(null)
  const ids = useId()
  const maskId = `${ids}-mask`, titleId = `${ids}-title`, liveId = `${ids}-live`
  const endRef = useRef(onEnd)
  endRef.current = onEnd
  const ended = useRef(false)
  const end = (how: TourEnd) => { if (ended.current) return; ended.current = true; endRef.current(how) }
  const last = step === steps.length - 1
  const next = () => { if (last) end('finished'); else setStep((n) => n + 1) }

  // 재기: 처음엔 그리기 전에 한 번(깜빡임 없게), 그 뒤 열려 있는 동안 프레임마다. 바뀌었을 때만 상태를 바꿈
  const boxesRef = useRef<(Box | null)[]>([])
  useLayoutEffect(() => {
    let raf = 0
    const tick = () => {
      const nb = spots.map((sp) => measure(sp.target))
      if (!sameBoxes(nb, boxesRef.current)) { boxesRef.current = nb; setBoxes(nb) }
      const v = viewNow()
      setView((o) => (o.w === v.w && o.h === v.h ? o : v))
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [spots])

  // 대화상자: 뒤 화면 inert, 열 때 "다음 안내"에 초점, Esc = 건너뛰기, Tab 가두기, 닫으면 초점 돌려주기 (components/Modal.tsx 와 같은 방식)
  useEffect(() => {
    const el = root.current
    if (!el) return
    const app = document.getElementById('root')
    app?.setAttribute('inert', '')
    const returnTo = document.activeElement as HTMLElement | null
    nextBtn.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (e.isComposing) return
        e.preventDefault(); e.stopPropagation()
        end('skipped')
        return
      }
      if (e.key !== 'Tab') return
      const items = focusablesIn(el)
      if (items.length === 0) return
      const first = items[0], lastEl = items[items.length - 1], at = document.activeElement
      if (e.shiftKey && (at === first || !el.contains(at))) { e.preventDefault(); lastEl.focus() }
      else if (!e.shiftKey && (at === lastEl || !el.contains(at))) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      // 다른 팝업이 떠 있지 않을 때만 inert 를 풂 (그 팝업이 다시 걸어 둔 것일 수 있음)
      if (!document.querySelector('[aria-modal="true"]:not([data-burrow-tour])')) app?.removeAttribute('inert')
      if (returnTo && returnTo.isConnected && returnTo !== document.body) setTimeout(() => { if (returnTo.isConnected && !returnTo.closest('[inert]')) returnTo.focus({ preventScroll: true }) }, 0)
    }
  }, [])

  const shown = spots.map((sp, i) => ({ ...sp, box: boxes[i] ?? null })).filter((x): x is typeof x & { box: Box } => !!x.box)
  const live = `${step + 1} / ${steps.length}. ${spots.map((sp) => sp.text).join(' ')}`

  return createPortal(
    <div ref={root} className={s.tour} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={liveId} data-burrow-tour="">
      <h2 id={titleId} className="sr-only">내 땅굴 둘러보기</h2>
      <svg className={s.shade} width={view.w} height={view.h} viewBox={`0 0 ${view.w} ${view.h}`} aria-hidden>
        <defs>
          <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width={view.w} height={view.h}>
            <rect x="0" y="0" width={view.w} height={view.h} fill="white" />
            {shown.map(({ target, box: b }) => <rect key={target} x={b.x} y={b.y} width={b.w} height={b.h} rx={RADIUS} fill="black" />)}
          </mask>
        </defs>
        <rect className={s.dim} x="0" y="0" width={view.w} height={view.h} mask={`url(#${maskId})`} />
        {shown.map(({ target, box: b }) => <rect key={target} className={s.ring} x={b.x} y={b.y} width={b.w} height={b.h} rx={RADIUS} data-spot={target} />)}
      </svg>
      {/* 덮개 전체 = 다음 단계 버튼 (어두운 곳 · 강조한 곳을 눌러도 뒤의 버튼은 눌리지 않음) */}
      <button ref={nextBtn} type="button" className={s.next} onClick={next} aria-label={last ? '둘러보기 마치기' : '다음 안내'} />
      {shown.map(({ target, text, box: b }) => {
        const c = captionPlace(b, view, { halfWidth: CAPTION_HALF })
        return (
          <p key={target} className={`${s.caption} ${c.below ? s.below : s.above}`} style={{ left: c.cx, top: c.y }} aria-hidden>{text}</p>
        )
      })}
      <div className={s.foot} style={{ left: footCenterX(shown.map((x) => x.box), view) }}>
        <span aria-hidden>{step + 1} / {steps.length}</span>
        <span aria-hidden className={s.dot}>·</span>
        <button type="button" className={s.skip} onClick={() => end('skipped')}>건너뛰기</button>
      </div>
      <p id={liveId} className="sr-only" aria-live="polite">{live}</p>
    </div>,
    document.body,
  )
}
