import { Link } from '@/lib/nav'
import { CONTACT_EMAIL, ContactLink } from './Contact'

/**
 * 00 공통 3 푸터: 서비스 정보, 이용약관 · 개인정보처리방침 링크(00 공통 23 약관 전문 화면), 문의 메일 주소(00 공통 22, 주소가 없으면 숨김).
 * 모임 · 커뮤니티 · 알림 · 채팅 화면 맨 아래에 둔다 (채팅은 화면을 채운 대화 영역 아래, hotfix-v1 26)
 */
export default function Footer() {
  return (
    <footer className="footer">
      <strong>디굴디굴</strong>
      <span>관심사로 이웃을 만나는 땅굴 커뮤니티 · 버전 1.0.0</span>
      <Link to="/terms">이용약관</Link>
      <Link to="/privacy"><b>개인정보처리방침</b></Link>
      {CONTACT_EMAIL && <span className="footer-contact">문의 <ContactLink /></span>}
    </footer>
  )
}
