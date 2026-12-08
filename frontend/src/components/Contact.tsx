import type { ReactNode } from 'react'
import { ENV } from '@/lib/env'

/**
 * 문의 창구 (00 공통 22): 운영팀에게 메일로 묻는다. 로그인하지 못하는 사람도 쓸 수 있게 서비스 안의 화면이 아니라 메일 주소를 안내한다.
 * 주소는 빌드 값 NEXT_PUBLIC_CONTACT_EMAIL. 비어 있으면 문의 안내를 모두 숨긴다 (KAN-107)
 */
export const CONTACT_EMAIL = ENV.contactEmail

/** 문의 메일 주소 링크. 주소가 없으면 아무것도 그리지 않는다 */
export function ContactLink({ className }: { className?: string }) {
  if (!CONTACT_EMAIL) return null
  return <a className={className} href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
}

/**
 * "<문구> <주소>" 한 줄. 주소가 없으면 줄 전체를 그리지 않는다.
 * 주소 뒤에 조사를 붙이지 않는다 (주소의 끝 글자에 따라 "로" · "으로"가 갈린다)
 */
export function ContactHint({ text, className }: { text: ReactNode; className?: string }) {
  if (!CONTACT_EMAIL) return null
  return <span className={className}>{text} <ContactLink /></span>
}
