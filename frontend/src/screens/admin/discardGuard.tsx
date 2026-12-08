import { useRef, useState, type ReactNode } from 'react'
import { useBlocker } from '@/lib/nav'
import s from './Admin.module.css'

/**
 * 관리자 화면의 창(Modal) 안 폼이 함께 쓰는 저장 전 취소 (00 공통 6 · 18).
 * - 취소 버튼, 창의 × · 배경 · ESC, 다른 화면으로 가기(링크 · 브라우저 뒤로 가기)를 모두 같은 물음으로 모은다
 * - 바꾼 것이 없으면 바로 닫는다. 묻는 중의 × · 배경 · ESC 는 내용을 둔 채 물음만 닫는다
 * - 버리기로 하면 창을 닫고, 막아 둔 이동이 있으면 이어서 간다
 * 쓰는 법: 창의 onClose 에 requestClose, 폼의 취소 버튼에 requestClose, 저장에 성공하면 close,
 * 값이 바뀔 때마다 setDirty, 버튼 줄은 <DiscardActions guard={guard}> 로 감싼다
 */
export interface DiscardGuard {
  /** 묻지 않고 닫는다 (저장에 성공했을 때, 바꾼 것이 없을 때) */
  close: () => void
  /** 닫아 달라는 요청. 바꾼 것이 있으면 한 번 더 묻는다 */
  requestClose: () => void
  keepWriting: () => void
  discard: () => void
  asking: boolean
  setDirty: (dirty: boolean) => void
}

export function useDiscardGuard(onClose: () => void): DiscardGuard {
  const dirty = useRef(false)
  const [asking, setAsking] = useState(false)
  const blocker = useBlocker(() => dirty.current)
  const leaving = blocker.state === 'blocked'
  const close = () => { dirty.current = false; setAsking(false); onClose() }
  const keepWriting = () => { setAsking(false); blocker.reset?.() }
  return {
    close,
    requestClose: () => {
      if (asking || leaving) keepWriting()
      else if (dirty.current) setAsking(true)
      else close()
    },
    keepWriting,
    discard: () => { close(); blocker.proceed?.() },
    asking: asking || leaving,
    setDirty: (d) => { dirty.current = d },
  }
}

/** 폼의 버튼 줄. 묻는 중이면 물음을, 아니면 children(취소 · 저장 버튼)을 보여 준다 */
export function DiscardActions({ guard, children }: { guard: DiscardGuard; children: ReactNode }) {
  // key: 두 줄의 버튼을 React가 재사용하면 "계속 쓰기"를 누른 클릭이 submit 버튼의 클릭이 되어 저장된다
  return guard.asking ? (
    <div key="discard" className={s.formActions} role="alertdialog" aria-label="쓰던 내용 버리기">
      <span className={s.caption}>쓰던 내용이 사라져요. 닫을까요?</span>
      <button type="button" className={s.ghost} onClick={guard.keepWriting}>계속 쓰기</button>
      <button type="button" className={s.primary} onClick={guard.discard}>닫기</button>
    </div>
  ) : (
    <div key="actions" className={s.formActions}>{children}</div>
  )
}
