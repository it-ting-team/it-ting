import { useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type Ref } from 'react'
import { WHEEL, WHEEL_DIRS, WHEEL_LOW, wheelLayout, type MoleScreen } from '../lib/moleHit'
import styles from './MoleActions.module.css'

/*
 * 두더지 행동 휠 (KAN-118, 모양은 동물의 숲 리액션 휠처럼 크림색 구름 말풍선)
 * 내 두더지를 누르면 머리 위 반원으로 크림색 구름 말풍선 버튼이 톡톡 펼쳐진다. 고르면 닫히고 두더지가 그 동작.
 * - 자리: 3D 장면이 알려 주는 내 두더지 화면 자리(place, SceneHandle.onMoleScreen)를 ref 로 직접 옮김 → 매 프레임 React 렌더 없음
 * - 마우스: 3D 장면이 내 두더지 누름을 판정해(SceneHandle.onMoleTap) toggle 을 부름. 열린 동안은 투명한 막이 캔버스를 덮어
 *   바깥을 눌러도 두더지가 걷지 않고 닫히기만 함 (두더지를 다시 눌러도 이 막이 받아서 닫힘)
 * - 키보드: 두더지 위에 투명한 버튼(마우스는 통과)을 두어 Tab 으로 두더지에 포커스 → Enter 로 열기, 방향키로 고르기, Esc 로 닫기
 * - 포커스: 키보드로 열면 첫 버튼에 포커스(테두리 보임). 마우스로 열면 휠 자체에 포커스만 두고(방향키는 됨) 버튼은 강조하지 않음
 * - 닫기: 두더지 다시 누름 · 바깥 · Esc · 실행 모두 버튼이 두더지 머리 쪽으로 쏙 들어가며 사라짐(TUCK_MS). 움직임 줄이기면 바로.
 *   두더지가 숨거나 3D 가 꺼지면 바로 닫음
 */

/** 닫힐 때 한 버튼이 들어가는 시간과 버튼 사이 간격 (ms). CSS 는 --tuck · --tuck-step 으로 받음 */
const TUCK_MS = 180, TUCK_STEP = 30

/** 움직임 줄이기 (matchMedia 가 없는 환경도 애니메이션 없이) */
const calmMotion = () => typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches

export interface MoleActionsHandle {
  /** 내 두더지 화면 자리 (null = 숨김 → 열려 있으면 닫음) */
  place(p: MoleScreen | null): void
  /** 두더지를 누름: 닫혀 있으면 열고 열려 있으면 닫음 */
  toggle(): void
}

export interface MoleActionItem<K extends string> { kind: K; label: string; icon: string }

/** 구름 테두리: 둥근 혹 9개를 이은 모양 (지름 WHEEL.size) */
function cloudPath(size: number, bumps = 9): string {
  const c = size / 2, r = c - 7
  const at = (i: number) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / bumps
    return `${(c + r * Math.cos(a)).toFixed(2)} ${(c + r * Math.sin(a)).toFixed(2)}`
  }
  const br = (r * Math.sin(Math.PI / bumps) * 1.35).toFixed(2)
  let d = `M${at(0)}`
  for (let i = 1; i <= bumps; i++) d += `A${br} ${br} 0 0 1 ${at(i)}`
  return `${d}Z`
}
const CLOUD = cloudPath(WHEEL.size)

export default function MoleActions<K extends string>({ ref, actions, enabled, onPick }: {
  ref?: Ref<MoleActionsHandle>
  /** 버튼 (왼쪽부터). 4개까지 (lib/moleHit.ts WHEEL_ANGLES) */
  actions: readonly MoleActionItem<K>[]
  /** false 면 숨김 (3D 가 아직 안 보임) */
  enabled: boolean
  onPick: (kind: K) => void
}) {
  // 열림: 어떻게 열었는지 (키보드로 열었으면 닫을 때 두더지 버튼으로 포커스를 돌려줌)
  const [open, setOpenState] = useState<null | 'pointer' | 'key'>(null)
  // 닫히는 중 (버튼이 들어가는 애니메이션 동안만 휠을 남겨 둠)
  const [closing, setClosing] = useState(false)
  const [active, setActive] = useState(0)
  // 지금 열려 있는지 바로 알기 (같은 누름에 바깥 누름 · 막 누름이 겹쳐 와도 한 번만 닫게)
  const openNow = useRef<null | 'pointer' | 'key'>(null)
  const tuckTimer = useRef<number | undefined>(undefined)
  const setOpen = useCallback((v: null | 'pointer' | 'key') => { openNow.current = v; setOpenState(v) }, [])
  /** 바로 닫기 (애니메이션 없이) */
  const shut = useCallback(() => {
    window.clearTimeout(tuckTimer.current)
    setClosing(false)
    setOpen(null)
  }, [setOpen])
  const layer = useRef<HTMLDivElement>(null)
  const key = useRef<HTMLButtonElement>(null)
  const wheel = useRef<HTMLDivElement>(null)
  const items = useRef<(HTMLButtonElement | null)[]>([])
  const at = useRef<MoleScreen | null>(null)
  const enabledRef = useRef(enabled)
  const menuId = useId()
  // 3D 가 꺼지면(enabled false) 닫음 (렌더 중에 이전 값과 견주어 바로 맞춤)
  const [wasEnabled, setWasEnabled] = useState(enabled)
  if (enabled !== wasEnabled) {
    setWasEnabled(enabled)
    if (!enabled) { setOpenState(null); setClosing(false) }
  }
  // 렌더 중에 바뀐 열림(위)도 openNow 에 맞춤 (setOpen 은 바로 맞추고, 여기는 그 밖의 경우)
  useLayoutEffect(() => { openNow.current = open }, [open])

  /** 두더지 버튼과 휠을 지금 자리로 */
  const apply = useCallback(() => {
    const p = enabledRef.current ? at.current : null
    const k = key.current
    if (k) {
      if (p) {
        const b = p.box
        k.style.transform = `translate3d(${Math.round(b.x0)}px, ${Math.round(b.y0)}px, 0)`
        k.style.width = `${Math.round(b.x1 - b.x0)}px`; k.style.height = `${Math.round(b.y1 - b.y0)}px`
        k.dataset.on = ''
      } else { delete k.dataset.on; k.style.width = k.style.height = '0px' } // 크기 0: 둘러보기(data-tour)가 숨은 두더지를 강조하지 않게
    }
    const w = wheel.current, l = layer.current
    if (w && l && p) {
      const c = wheelLayout(p, l.clientWidth, l.clientHeight)
      w.style.transform = `translate3d(${Math.round(c.x)}px, ${Math.round(c.y)}px, 0)`
      w.style.setProperty('--r', `${c.r}px`)
    }
  }, [])

  /** 닫기: 버튼이 두더지 쪽으로 들어가며 사라짐 (움직임 줄이기면 바로). focusMole 이면 포커스를 두더지 버튼으로 */
  const close = useCallback((focusMole: boolean) => {
    if (!openNow.current) return
    const w = wheel.current
    if (focusMole) key.current?.focus({ preventScroll: true })
    else if (w && w.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
    if (!w || calmMotion()) { shut(); return }
    setOpen(null)
    setClosing(true)
    window.clearTimeout(tuckTimer.current)
    tuckTimer.current = window.setTimeout(() => setClosing(false), TUCK_MS + TUCK_STEP * (actions.length - 1) + 40)
  }, [actions.length, setOpen, shut])

  /** 두더지를 누름: 닫혀 있으면 열고(첫 버튼부터) 열려 있으면 닫음 */
  const flip = useCallback((via: 'pointer' | 'key') => {
    if (openNow.current) { close(via === 'key'); return }
    window.clearTimeout(tuckTimer.current)
    setClosing(false)
    setActive(0)
    setOpen(via)
  }, [close, setOpen])

  useEffect(() => () => window.clearTimeout(tuckTimer.current), [])

  useImperativeHandle(ref, () => ({
    place(p) {
      at.current = p
      apply()
      if (!p) shut()
    },
    toggle() {
      if (!enabledRef.current || !at.current) return
      flip('pointer')
    },
  }), [apply, flip, shut])

  useEffect(() => {
    enabledRef.current = enabled
    apply()
  }, [enabled, apply])

  // 열리면 자리를 잡고 포커스: 키보드로 열었으면 첫 버튼(테두리 보임), 마우스로 열었으면 휠 자체(방향키는 되고 버튼 강조는 없음)
  useLayoutEffect(() => {
    if (!open) return
    apply()
    if (open === 'key') items.current[0]?.focus({ preventScroll: true })
    else wheel.current?.focus({ preventScroll: true })
  }, [open, apply])

  // 열린 동안: 휠 바깥을 누르면 닫기, 포커스가 휠 밖에 있어도 Esc 로 닫기
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => { if (!wheel.current?.contains(e.target as Node)) close(false) }
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      close(true)
    }
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', down, true); document.removeEventListener('keydown', esc) }
  }, [open, close])

  const pick = (kind: K) => {
    close(true)
    onPick(kind)
  }

  // 방향키로 고르기. 막아 두지 않으면 방향키가 두더지를 움직임(three/keys.ts 는 defaultPrevented 면 쉼)
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const n = actions.length
    // 마우스로 열어 아직 버튼에 포커스가 없으면(-1) → 는 첫 버튼, ← 는 마지막 버튼
    const cur = items.current.findIndex((b) => b === document.activeElement)
    const move = (i: number) => { const j = (i + n) % n; setActive(j); items.current[j]?.focus({ preventScroll: true }) }
    switch (e.key) {
      case 'ArrowRight': case 'ArrowDown': move(cur + 1); break
      case 'ArrowLeft': case 'ArrowUp': move(cur < 0 ? n - 1 : cur - 1); break
      case 'Home': move(0); break
      case 'End': move(n - 1); break
      case 'Escape': case 'Tab': close(true); break
      default: return
    }
    e.preventDefault()
    e.stopPropagation()
  }

  return (
    <div ref={layer} className={styles.layer}>
      <button ref={key} type="button" className={styles.moleKey} data-tour="mole" aria-label="내 두더지: 눌러서 행동 고르기"
        aria-haspopup="menu" aria-expanded={!!open} aria-controls={open ? menuId : undefined}
        onClick={() => flip('key')} />
      {open && <div className={styles.backdrop} aria-hidden onPointerDown={(e) => { e.preventDefault(); close(false) }} />}
      {(open || closing) && (
        // 닫히는 중: 화면에만 남기고 보조기기 · 포인터 · 포커스에서는 뺌 (aria-hidden + inert)
        <div ref={wheel} id={menuId} role="menu" aria-label="두더지 행동" tabIndex={-1} className={styles.wheel} onKeyDown={onKey}
          data-closing={open ? undefined : ''} aria-hidden={open ? undefined : true} inert={!open}
          style={{ '--low': WHEEL_LOW, '--n': actions.length, '--tuck': `${TUCK_MS}ms`, '--tuck-step': `${TUCK_STEP}ms` } as CSSProperties}>
          {actions.map((a, i) => {
            const d = WHEEL_DIRS[i] ?? WHEEL_DIRS[WHEEL_DIRS.length - 1]
            return (
              <button key={a.kind} ref={(b) => { items.current[i] = b }} type="button" role="menuitem"
                tabIndex={i === active ? 0 : -1} className={styles.item}
                style={{ '--cx': d.x, '--cy': d.y, '--i': i } as CSSProperties}
                onFocus={() => setActive(i)} onClick={() => pick(a.kind)}>
                <span className={styles.cloud}>
                  <svg viewBox={`0 0 ${WHEEL.size} ${WHEEL.size}`} aria-hidden><path d={CLOUD} /></svg>
                  <img src={a.icon} alt="" width={36} height={36} draggable={false} />
                  <span className={styles.label}>{a.label}</span>
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
