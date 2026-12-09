import { useCallback, useState, type ReactNode } from 'react'
import { ENV } from '@/lib/env'
import { Toast } from './Feedback'

/**
 * 문의 창구 (00 공통 22): 운영팀에게 메일로 묻는다. 로그인하지 못하는 사람도 쓸 수 있게 서비스 안의 화면이 아니라 메일 주소를 안내한다.
 * 주소는 빌드 값 NEXT_PUBLIC_CONTACT_EMAIL. 비어 있으면 문의 안내를 모두 숨긴다 (KAN-107)
 * 주소를 누르면 메일 앱을 여는 대신 주소를 복사하고 토스트로 알린다 (hotfix-v1 1)
 */
export const CONTACT_EMAIL = ENV.contactEmail

export const CONTACT_COPIED = '메일 주소를 복사했어요'
export const CONTACT_COPY_FAILED = '메일 주소를 복사하지 못했어요'

/** 클립보드에 글자 복사. 클립보드 API 가 없거나 막힌 곳(HTTP 등)은 옛 방식으로 한 번 더 시도 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true }
  } catch { /* 아래 옛 방식으로 */ }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    Object.assign(ta.style, { position: 'fixed', top: '0', left: '0', opacity: '0' })
    document.body.append(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  } catch {
    return false
  }
}

/** 누르면 문의 메일 주소를 복사하는 버튼. 주소가 없으면 아무것도 그리지 않는다. 안에 넣을 것이 없으면 주소를 그린다 */
export function ContactCopy({ className, children }: { className?: string; children?: ReactNode }) {
  const [toast, setToast] = useState<null | 'ok' | 'fail'>(null)
  const close = useCallback(() => setToast(null), [])
  if (!CONTACT_EMAIL) return null
  const copy = async () => setToast((await copyText(CONTACT_EMAIL)) ? 'ok' : 'fail')
  return (
    <>
      <button type="button" className={`contact-copy ${className ?? ''}`.trim()} onClick={() => void copy()} aria-label={`문의 메일 주소 ${CONTACT_EMAIL} 복사하기`}>
        {children ?? CONTACT_EMAIL}
      </button>
      <Toast open={toast === 'ok'} onClose={close} title={CONTACT_COPIED} />
      <Toast open={toast === 'fail'} onClose={close} tone="error" title={CONTACT_COPY_FAILED} desc={CONTACT_EMAIL} />
    </>
  )
}

/** 문의 메일 주소 (누르면 복사). 주소가 없으면 아무것도 그리지 않는다 */
export function ContactLink({ className }: { className?: string }) {
  return <ContactCopy className={className} />
}

/**
 * "<문구> <주소>" 한 줄. 주소가 없으면 줄 전체를 그리지 않는다.
 * 주소 뒤에 조사를 붙이지 않는다 (주소의 끝 글자에 따라 "로" · "으로"가 갈린다)
 */
export function ContactHint({ text, className }: { text: ReactNode; className?: string }) {
  if (!CONTACT_EMAIL) return null
  return <span className={className}>{text} <ContactLink /></span>
}
