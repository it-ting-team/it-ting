import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CloseIcon } from './Icons'
import { focusablesIn } from '../lib/a11y'
import styles from './Modal.module.css'

interface Props {
  open: boolean
  onClose: () => void
  width?: number
  labelledBy?: string
  children: ReactNode
  hideClose?: boolean
  /** 제목 요소가 없을 때 화면 읽기용 이름 */
  label?: string
  /** 모양을 바꿀 때 (사진 보기처럼 어두운 바탕, components/ImageViewer). 포커스 가두기 · Esc · inert 는 그대로 */
  backdropClassName?: string
  boxClassName?: string
  /** 기본 상자 · 닫기 버튼 모양은 두고 클래스만 더할 때 (예: 모임 생성 완료 팝업의 여백 · 모서리 · 닫기 버튼, KAN-124) */
  className?: string
  closeClassName?: string
}

/**
 * 열린 팝업 쌓임 (팝업 위에 확인 팝업이 또 뜨는 경우). 맨 위 것만 Esc·Tab 을 받음.
 * 하나라도 열려 있으면 앱 바탕(#root)에 inert → 뒤 화면은 Tab·클릭·화면 읽기 프로그램에서 빠짐
 */
const stack: HTMLElement[] = []
/**
 * 팝업 위에 떠서 팝업이 열려 있어도 누를 수 있는 영역 (새 알림 카드, components/NoticeCards.tsx — #root 밖에 그린다).
 * 초점이 여기로 가도 팝업으로 되돌리지 않고, Tab 이 팝업 안을 돈 뒤 이 영역으로 이어진다
 */
const OVER_MODAL = '[data-over-modal]'
const overModal = () => Array.from(document.querySelectorAll<HTMLElement>(OVER_MODAL))
function setBackgroundInert(on: boolean) {
  const root = document.getElementById('root')
  if (!root) return
  if (on) root.setAttribute('inert', '')
  else root.removeAttribute('inert')
}

/**
 * 공용 팝업. 배경 클릭·Esc로 닫힌다. 접근성 (docs/frontend-hardening.md "접근성"):
 * - 열면 팝업 상자에 초점 (안에 autoFocus 칸이 있으면 그 칸). 제목(labelledBy)을 읽어 줌
 * - Tab · Shift+Tab 은 팝업 안에서만 돎 (포커스 가두기), 뒤 화면은 inert. 팝업 위에 뜬 새 알림 카드가 있으면 그 카드까지 돎
 * - 닫으면 열기 전에 초점이 있던 버튼으로 돌아감
 * - 팝업 위에 팝업이 뜨면 맨 위 것만 Esc 로 닫힘
 */
export default function Modal({ open, onClose, width = 480, labelledBy, children, hideClose, label, backdropClassName, boxClassName, className, closeClassName }: Props) {
  const box = useRef<HTMLDivElement>(null)
  // onClose 는 부를 때마다 새 함수일 수 있음 → ref 로 (예전에는 effect 가 다시 돌면서 상자에 초점을 다시 줘서 안의 입력칸 초점을 뺏었음)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    if (!open) return
    const el = box.current
    if (!el) return
    const returnTo = document.activeElement as HTMLElement | null
    stack.push(el)
    setBackgroundInert(true)
    // autoFocus 칸이 이미 초점을 받았으면 그대로, 아니면 상자
    if (!el.contains(document.activeElement)) (el.querySelector<HTMLElement>('[data-autofocus]') ?? el).focus()

    const top = () => stack[stack.length - 1] === el
    const onKey = (e: KeyboardEvent) => {
      if (!top()) return
      if (e.key === 'Escape') {
        // 입력 중 한글 조합을 끝내는 Esc 는 넘김
        if (e.isComposing) return
        e.stopPropagation()
        closeRef.current()
        return
      }
      if (e.key !== 'Tab') return
      // 팝업 안을 돌고, 팝업 위에 뜬 영역(새 알림 카드)이 있으면 그 뒤에 이어서 돈다
      const mine = focusablesIn(el)
      const over = overModal()
      const extra = over.flatMap(focusablesIn)
      const items = [...mine, ...extra]
      if (items.length === 0) { e.preventDefault(); el.focus(); return }
      const first = items[0], last = items[items.length - 1]
      const at = document.activeElement
      const inside = !!at && (el.contains(at) || over.some((x) => x.contains(at)))
      if (e.shiftKey) {
        if (at === first || at === el || !inside) { e.preventDefault(); last.focus() }
        else if (extra.length > 0 && at === extra[0]) { e.preventDefault(); (mine[mine.length - 1] ?? el).focus() }
      } else if (at === last || !inside) { e.preventDefault(); first.focus() }
      else if (extra.length > 0 && (at === mine[mine.length - 1] || (mine.length === 0 && at === el))) { e.preventDefault(); extra[0].focus() }
    }
    // 초점이 어떻게든 밖으로 나가면(스크립트·브라우저 UI) 다시 안으로
    const onFocusIn = (e: FocusEvent) => {
      if (!top()) return
      const t = e.target as Node | null
      if (t && !el.contains(t) && !(t as HTMLElement).closest?.(`[role="dialog"], ${OVER_MODAL}`)) el.focus()
    }
    document.addEventListener('keydown', onKey, true)
    document.addEventListener('focusin', onFocusIn)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      document.removeEventListener('focusin', onFocusIn)
      const i = stack.lastIndexOf(el)
      if (i >= 0) stack.splice(i, 1)
      if (stack.length === 0) setBackgroundInert(false)
      // 연 버튼으로 초점 돌려주기 (그 버튼이 아직 화면에 있고, 초점이 다른 데로 옮겨지지 않았을 때)
      const now = document.activeElement
      const lost = !now || now === document.body || el.contains(now)
      if (lost && returnTo && returnTo.isConnected && typeof returnTo.focus === 'function') {
        // inert 가 풀린 다음 틱에 (풀리기 전에는 초점을 못 받음)
        setTimeout(() => { if (returnTo.isConnected && !returnTo.closest('[inert]')) returnTo.focus({ preventScroll: true }) }, 0)
      }
    }
  }, [open])

  if (!open) return null
  return createPortal(
    <div className={backdropClassName ?? styles.backdrop} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={box} className={[boxClassName ?? styles.box, className].filter(Boolean).join(' ')} style={boxClassName ? undefined : { width }} role="dialog" aria-modal="true" aria-labelledby={labelledBy} aria-label={label} tabIndex={-1}>
        {!hideClose && (
          <button className={[styles.close, closeClassName].filter(Boolean).join(' ')} onClick={onClose} aria-label="닫기"><CloseIcon size={20} /></button>
        )}
        {children}
      </div>
    </div>,
    document.body,
  )
}
