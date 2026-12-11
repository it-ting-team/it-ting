import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import s from './Dropdown.module.css'

export type DropdownOption<T> = { value: T; label: string }

/** 메뉴 최대 높이(px): 항목 약 6개. CSS .menu 의 max-height 와 같은 값 */
export const MENU_MAX = 280
/** 버튼과 메뉴 사이(CSS top · bottom 의 6px), 메뉴와 화면 · 패널 끝 사이 여유 */
const GAP = 6
const EDGE = 8

/** 버튼 위 · 아래에 메뉴를 펼 수 있는 공간. 화면과, 넘치는 것을 잘라 내는(overflow 가 visible 이 아닌) 조상의 보이는 영역이 겹치는 곳 */
function roomAround(el: HTMLElement) {
  let top = 0
  let bottom = window.innerHeight
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    if (getComputedStyle(p).overflowY !== 'visible') {
      const r = p.getBoundingClientRect()
      top = Math.max(top, r.top)
      bottom = Math.min(bottom, r.bottom)
    }
  }
  const r = el.getBoundingClientRect()
  return { above: r.top - top - GAP - EDGE, below: bottom - r.bottom - GAP - EDGE }
}

/** 항목이 메뉴의 보이는 곳에 들도록 메뉴만 스크롤 (center: 가운데쯤에, 아니면 가장 적게 움직여 끝에 맞춤). 바깥 패널 · 페이지는 움직이지 않음 */
function scrollIntoMenu(menu: HTMLElement, item: HTMLElement, center: boolean) {
  const view = menu.clientHeight
  const top = item.offsetTop
  const bottom = top + item.offsetHeight
  if (center) menu.scrollTop = Math.max(0, top - (view - item.offsetHeight) / 2)
  else if (top < menu.scrollTop) menu.scrollTop = Math.max(0, top - GAP)
  else if (bottom > menu.scrollTop + view) menu.scrollTop = bottom - view + GAP
}

/**
 * 디굴디굴 드롭다운 (브라우저 기본 select 대신, KAN-134)
 * - 닫힘: 지금 값 + 꺾쇠 버튼. 열림: 버튼 아래 크림색 메뉴, 고른 항목은 진한 글자 + 왼쪽 ✓
 * - 누르면 열고 닫음. 바깥을 누르거나 Esc · Tab 으로 나가면 닫힘. 고르면 바로 닫히고 onChange
 * - 열면 지금 항목에 포커스. ↑↓ 이동 · Home/End 처음/끝 · Enter(또는 Space) 고르기. 닫힌 버튼에서 ↑↓ 를 눌러도 열림
 * - 메뉴는 최대 MENU_MAX(항목 약 6개)까지. 넘치면 메뉴 안에서만 스크롤하고, 열 때 지금 항목을 메뉴 가운데쯤에, ↑↓ 로 옮긴 항목은 보이는 곳에 둔다
 * - 아래 공간이 모자라면 위 · 아래 가운데 넓은 쪽으로 열고, 그쪽 공간(화면과 잘라 내는 조상 패널 안)에 맞게 높이를 줄인다
 * - 버튼 aria-haspopup="listbox" · aria-expanded, 메뉴 role="listbox", 항목 role="option" · aria-selected
 * variant: pill = 게시판 정렬처럼 필터 줄의 둥근 버튼, field = 입력칸과 같은 모양(내 정보 수정 캠퍼스 · 층)
 * 이름: labelId 를 주면 그 글자(눈에 보이는 이름표)를, 없으면 label 을 화면에 안 보이게 붙임. 둘 다 지금 값과 함께 읽힘
 */
export default function Dropdown<T extends string | number>({ value, options, onChange, label, labelId, placeholder = '선택', variant = 'pill', disabled, invalid, className }: {
  value: T | null
  options: readonly DropdownOption<T>[]
  onChange: (v: T) => void
  label: string
  labelId?: string
  placeholder?: string
  variant?: 'pill' | 'field'
  disabled?: boolean
  invalid?: boolean
  className?: string
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLUListElement>(null)
  const items = useRef<(HTMLLIElement | null)[]>([])
  const cur = options.findIndex((o) => o.value === value)
  const nameId = labelId ?? `${id}-name`

  const close = (focusButton: boolean) => {
    setOpen(false)
    if (focusButton) btn.current?.focus()
  }
  const pick = (v: T) => {
    if (v !== value) onChange(v)
    close(true)
  }
  /** i 번째 항목에 포커스하고 메뉴 안에서 보이게. 포커스가 페이지나 바깥 패널을 스크롤하지 않게 막는다 */
  const focusAt = (i: number, center = false) => {
    const el = items.current[Math.max(0, Math.min(options.length - 1, i))]
    if (!el) return
    el.focus({ preventScroll: true })
    if (menu.current) scrollIntoMenu(menu.current, el, center)
  }

  // 열면: 위 · 아래 어느 쪽에 얼마나 펼지 정하고(그리기 전에), 지금 항목(없으면 첫 항목)을 가운데쯤에 두고 포커스
  useLayoutEffect(() => {
    const m = menu.current
    if (!open || !m || !wrap.current) return
    const place = () => {
      m.style.maxHeight = ''
      const need = Math.min(MENU_MAX, m.scrollHeight)
      const { above, below } = roomAround(wrap.current!)
      const up = need > below && above > below
      m.dataset.place = up ? 'up' : 'down'
      const fit = up ? above : below
      if (fit < need) m.style.maxHeight = `${Math.max(fit, 0)}px`
    }
    place()
    focusAt(cur < 0 ? 0 : cur, true)
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 열 때 한 번만
  }, [open])

  // 바깥을 누르면 닫힘 (포커스는 누른 곳으로 가게 둠)
  useEffect(() => {
    if (!open) return
    const down = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', down)
    return () => document.removeEventListener('mousedown', down)
  }, [open])

  const onButtonKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen(true) }
  }
  const onListKey = (e: KeyboardEvent<HTMLUListElement>) => {
    const at = items.current.findIndex((el) => el === document.activeElement)
    if (e.key === 'ArrowDown') { e.preventDefault(); focusAt(at + 1) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); focusAt(at - 1) }
    else if (e.key === 'Home') { e.preventDefault(); focusAt(0) }
    else if (e.key === 'End') { e.preventDefault(); focusAt(options.length - 1) }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (at >= 0) pick(options[at].value) }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true) }
    else if (e.key === 'Tab' && e.shiftKey) { e.preventDefault(); close(true) }
    // Tab(앞으로)은 브라우저가 다음 칸으로 옮기게 두고, 아래 onBlur 에서 닫음
  }

  return (
    <div ref={wrap} className={`${s.dd} ${s[variant]} ${className ?? ''}`}
      onBlur={(e) => { if (open && !wrap.current?.contains(e.relatedTarget as Node | null)) setOpen(false) }}>
      {!labelId && <span id={nameId} className="sr-only">{label}</span>}
      <button ref={btn} type="button" className={s.btn} disabled={disabled}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? `${id}-list` : undefined}
        aria-labelledby={`${nameId} ${id}-value`} data-invalid={invalid || undefined}
        onClick={() => setOpen((v) => !v)} onKeyDown={onButtonKey}>
        <span id={`${id}-value`} className={cur < 0 ? s.placeholder : undefined}>{cur < 0 ? placeholder : options[cur].label}</span>
        <svg className={s.chevron} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {open && (
        <ul ref={menu} id={`${id}-list`} className={s.menu} role="listbox" aria-labelledby={nameId} onKeyDown={onListKey}
          onMouseDown={(e) => e.preventDefault()} /* 메뉴 여백을 눌러도 포커스가 빠져 닫히지 않게 (항목 포커스는 마우스를 올릴 때 옮김) */>
          {options.map((o, i) => {
            const on = i === cur
            return (
              <li key={String(o.value)} ref={(el) => { items.current[i] = el }} role="option" aria-selected={on} tabIndex={-1}
                className={on ? s.on : undefined} onClick={() => pick(o.value)} onMouseEnter={(e) => e.currentTarget.focus({ preventScroll: true })}>
                <span className={s.check} aria-hidden>{on ? '✓' : ''}</span>{o.label}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
