import { useEffect, useState } from 'react'
import { Link, Navigate, NavLink, Outlet, useNavigate, useSearchParams } from '@/lib/nav'
import { CONTACT_EMAIL, ContactCopy } from '../../components/Contact'
import { ChevronRight } from '../../components/Icons'
import { ConfirmDialog, Toast } from '../../components/Feedback'
import { errorText } from '../../api/common'
import { settingsHomePath, settingsMockDemo, SETTINGS_IS_MOCK, useAccount } from '../../api/settings'
import { AUTH_IS_MOCK, useMe } from '../../api/auth'
import { useAccount as useLocalAccount } from '../../data/account'
import { afterSignOut, logout } from '../../lib/signOut'
import { PageHead } from './SettingsParts'
import s from './Settings.module.css'
import PageSign from '../../components/PageSign'

export { PasswordPage, GooglePage } from './SettingsAccount'
export { NotifSettingsPage, NoticeListPage, NoticeDetailPage } from './SettingsInfo'
export { LeavePage } from './SettingsLeave'

/**
 * 설정 (Desktop) — 명세 10 설정 · 계정 (API v1 10-settings.md)
 * 왼쪽 메뉴: 계정(비밀번호 변경 · Google 연동하기) / 알림(알림 설정) / 정보(공지사항 · 버전 정보 · 3D 모델 크레딧)
 * 맨 아래 로그아웃(확인 팝업 → 푸시 등록 지우기 → DELETE /sessions/current → 랜딩) · 회원 탈퇴. 지금 보는 항목 강조. 버전 정보는 숫자만, 누를 수 없음.
 * 메뉴 · 첫 화면은 GET /me/account 의 hasPassword: "비밀번호 변경"은 비밀번호가 있는 계정에만, Google로만 가입한 계정은 "Google 연동하기"가 첫 화면.
 * 차단 기능은 명세에 없어(spec/README "이번 범위에 없는 것") 화면과 API 를 지웠다. 언어 설정 · 다크 모드도 이번 범위에 없음.
 * 3D 모델 크레딧은 명세 메뉴에 없지만 CC-BY 표기 의무라 "정보" 아래에 남김.
 * 데모용 쿼리 (목 서버만): ?account=google (Google로만 가입한 계정으로 보기) · ?account=email, ?modal=logout
 */
const APP_VERSION = '1.0.0'

export default function Settings() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const account = useAccount()
  // 관리자에게만 "관리자 화면"을 보여 준다 (명세 11 기능 목록 1). 실제 로그인은 GET /me 의 role, 목 로그인은 브라우저에 켜 둔 역할
  const me = useMe(!AUTH_IS_MOCK)
  const localAdmin = useLocalAccount().admin
  const isAdmin = AUTH_IS_MOCK ? localAdmin : !!me.data?.isAdmin
  const [logoutOpen, setLogoutOpen] = useState(params.get('modal') === 'logout')
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    const a = params.get('account')
    if (a === 'google' || a === 'email') {
      if (SETTINGS_IS_MOCK) settingsMockDemo.setAccountKind(a)
      params.delete('account'); setParams(params, { replace: true })
      if (a === 'google') navigate('/settings/google', { replace: true })
    }
  }, [params, setParams, navigate])

  const doLogout = async () => {
    try {
      await logout()
      navigate('/start', { replace: true })
      afterSignOut()
    } catch (e) { setToast(errorText(e)) }
  }

  const item = (to: string, label: string, end = true) => (
    <NavLink to={to} end={end} className={({ isActive }) => (isActive ? s.menuItemOn : s.menuItem)}>
      {label}<ChevronRight size={16} />
    </NavLink>
  )

  return (
    <main className={s.page}>
      <PageSign>설정</PageSign>
      <div className={s.wrap}>
        <nav className={s.menu} aria-label="설정 메뉴">
          <div className={s.menuGroup}>
            <h2>계정</h2>
            {account.data?.hasPassword && item('/settings/password', '비밀번호 변경')}
            {item('/settings/google', 'Google 연동하기')}
          </div>
          <div className={s.menuGroup}>
            <h2>알림</h2>
            {item('/settings/notifications', '알림 설정')}
          </div>
          <div className={s.menuGroup}>
            <h2>정보</h2>
            {item('/settings/notices', '공지사항', false)}
            {/* 처음 방문 둘러보기 다시 보기 (KAN-158, 명세 10 설정 메뉴 1 · 04 내 땅굴 11) */}
            <Link to="/burrow?tour=1" className={s.menuItem}>디굴디굴 사용법 다시보기<ChevronRight size={16} /></Link>
            <div className={s.menuStatic}>버전 정보<span>{APP_VERSION}</span></div>
            {item('/settings/credits', '3D 모델 크레딧')}
            <Link to="/terms" className={s.menuItem}>이용약관<ChevronRight size={16} /></Link>
            <Link to="/privacy" className={s.menuItem}>개인정보처리방침<ChevronRight size={16} /></Link>
            {CONTACT_EMAIL && <ContactCopy className={`${s.menuStatic} ${s.menuContact}`}>문의하기<span>{CONTACT_EMAIL}</span></ContactCopy>}
          </div>
          {isAdmin && (
            <div className={s.menuGroup}>
              <h2>관리</h2>
              <Link to="/admin" className={s.menuItem}>관리자 화면<ChevronRight size={16} /></Link>
            </div>
          )}
          <div className={s.menuBottom}>
            <button className={`${s.menuItem} ${s.logout}`} onClick={() => setLogoutOpen(true)}>로그아웃</button>
            <NavLink to="/settings/leave" className={({ isActive }) => `${isActive ? s.menuItemOn : s.menuItem} ${s.leave}`}>
              {({ isActive }) => <>회원 탈퇴{isActive && <ChevronRight size={16} />}</>}
            </NavLink>
          </div>
        </nav>
        <section className={s.main}>
          <Outlet />
        </section>
      </div>

      <ConfirmDialog open={logoutOpen} onClose={() => setLogoutOpen(false)} onConfirm={() => void doLogout()}
        title="로그아웃할까요?" desc="다시 들어오려면 로그인해야 해요." confirmLabel="로그아웃" tone="primary" />
      <Toast open={!!toast} title="로그아웃하지 못했어요" desc={toast ?? undefined} onClose={() => setToast(null)} />
    </main>
  )
}

/** /settings: 설정의 첫 화면 (비밀번호 있는 계정 → 비밀번호 변경, Google로만 가입 → Google 연동하기) */
export function SettingsHome() {
  const account = useAccount()
  if (account.isPending) return null
  return <Navigate to={account.data ? settingsHomePath(account.data) : '/settings/google'} replace />
}

/** 3D 모델 작가 표기 (CC-BY 3.0 의무, 3D 핸드오프 v3.2 docs/credits_app.md). 설정 › 정보 아래로 옮김 */
export function CreditsPage() {
  return (
    <>
      <PageHead title="3D 모델 크레딧" sub="디굴디굴에 쓴 3D 모델의 작가 표기예요." />
      <div className={s.card}>
        <div className={s.credits}>
          <ul>
            {CREDITS.map((c) => (
              <li key={c.url}>
                &quot;{c.title}&quot; by {c.author} (<a href={c.url} target="_blank" rel="noreferrer">{c.url}</a>), CC BY 3.0 — 색을 바꿔 사용
              </li>
            ))}
          </ul>
          <p>라이선스: <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">https://creativecommons.org/licenses/by/3.0/</a></p>
          <p>일부 3D 모델: Poly Pizza (CC0) — Kenney, Quaternius, Kay Lousberg, Isa Lousberg, CreativeTrio 외. 나머지 두더지·방·가구는 디굴디굴 3D 팀 제작</p>
        </div>
      </div>
    </>
  )
}

const CREDITS = [
  { title: 'Acoustic guitar', author: 'jeremy', url: 'https://poly.pizza/m/afr6GCpce_I' },
  { title: 'Arcade Machine', author: 'J-Toastie', url: 'https://poly.pizza/m/GLDkMhiynM' },
  { title: 'Bean Bag', author: 'J-Toastie', url: 'https://poly.pizza/m/nMZz79A5ru' },
]

