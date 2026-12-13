import { useEffect } from 'react'
import { Link, useSearchParams } from '@/lib/nav'
import NotFound from '../../components/NotFound'
import { setAdmin, useAccount } from '../../data/account'
import { AUTH_IS_MOCK, useMe } from '../../api/auth'
import Dashboard from './Dashboard'
import InterestManage from './InterestManage'
import Metrics from './Metrics'
import NoticeManage from './NoticeManage'
import OperatorManage from './OperatorManage'
import QuestionManage from './QuestionManage'
import ReportHandling from './ReportHandling'
import SsafyVerification from './SsafyVerification'
import TermManage from './TermManage'
import s from './Admin.module.css'

type Menu = 'dashboard' | 'metrics' | 'reports' | 'notice' | 'interests' | 'questions' | 'term' | 'ssafy' | 'operators'
/**
 * 메뉴는 명세 11 기능 목록의 순서다. 들어오면 현황이 먼저 보인다. 모두 실제 서버 API 에 붙어 있다 (명세 11-admin.md).
 * 사용자 조치는 메뉴가 없다: 신고 처리에서 신고당한 사람이나 신고한 사람을 눌러 연다 (명세 사용자 조치 1).
 * 탈퇴 사유는 화면이 없다: 개발자가 DB 에서 본다 (명세 기능 목록)
 */
const MENUS: { id: Menu; title: string; sub: string }[] = [
  { id: 'dashboard', title: '현황', sub: '가입자, 방문자, 처리 안 된 신고' },
  { id: 'metrics', title: '지표', sub: '주간 활성 사용자, 재방문, 가입 단계, 기능별 이용' },
  { id: 'reports', title: '신고 처리', sub: '복구 · 삭제 · 문제없음, 사용자 정지 · 해제' },
  { id: 'notice', title: '공지', sub: '작성 · 수정 · 삭제' },
  { id: 'interests', title: '관심사', sub: '이름 고치기, 새 관심사' },
  { id: 'questions', title: '자기소개 질문 관리', sub: '추가 · 수정, 종류 지정, 대분류 연결' },
  { id: 'term', title: '새 학기', sub: '지금 학기, 다음 학기 열기' },
  { id: 'ssafy', title: 'SSAFY 인증', sub: '기수 추가, 인증 켜고 끄기, 웹후크' },
  { id: 'operators', title: '운영자', sub: '운영자 추가 · 빼기' },
]

/**
 * 관리자 – 기능 목록 (Desktop · 저충실도) F11
 * 관리자(운영자)는 관리자 역할이 있는 계정. 첫 운영자만 DB에서 직접 주고, 그다음은 '운영자' 메뉴에서 지정한다 (KAN-112). 서비스 메뉴에 드러나지 않는 별도 주소(/admin)로 들어오고,
 * 역할이 없는 계정에는 없는 주소처럼 보인다(00 공통 21 화면). 프로토타입은 /admin?as=admin 으로 역할을 켬(?as=user 로 끔).
 * 실제 로그인(auth 영역이 real)에서는 GET /me 의 role 이 ADMIN 인 계정만 본다. 역할을 방금 받았으면 다시 로그인해야 한다.
 * 세부 화면은 "추후 정한다"라 기능이 동작하는 최소 화면만 둔다. 캠퍼스-층 목록 관리는 넣지 않음(00 공통 19: 관리 화면 없음)
 */
export default function Admin() {
  const [params, setParams] = useSearchParams()
  const acc = useAccount()
  const me = useMe(!AUTH_IS_MOCK)
  useEffect(() => {
    const as = params.get('as')
    if (as === 'admin' || as === 'user') { setAdmin(as === 'admin'); params.delete('as'); setParams(params, { replace: true }) }
  }, [params, setParams])
  const menu = (MENUS.find((m) => m.id === params.get('m'))?.id ?? MENUS[0].id) as Menu
  if (AUTH_IS_MOCK) {
    if (!acc.admin && params.get('as') !== 'admin') return <NotFound />
  } else {
    // 역할을 확인하는 동안에는 아무것도 그리지 않는다 (관리자 화면이 있다는 것이 잠깐이라도 보이지 않게)
    if (me.isPending) return null
    if (!me.data?.isAdmin) return <NotFound />
  }

  // 새 학기가 열리면 땅굴이 있는 관리자도 캠퍼스 · 층을 고르기 전에는 관리자 API 가 403 NEW_TERM_INCOMPLETE 다 (명세 11 "새 학기").
  // 새 학기 안내는 앱 화면(내 땅굴) 위에 뜨므로 그리로 보낸다. 학기 목록은 그 전에도 읽을 수 있어 새 학기 메뉴는 그대로 보인다
  const mustChooseTerm = !AUTH_IS_MOCK && me.data?.nextStep === 'NEW_TERM'

  return (
    <div className={s.shell}>
      <nav className={s.side} aria-label="관리자 메뉴">
        <h1 className="display">디굴디굴 관리자</h1>
        {MENUS.map((m) => (
          <button key={m.id} className={menu === m.id ? s.navOn : s.nav} onClick={() => setParams({ m: m.id })}>
            <strong>{m.title}</strong><small>{m.sub}</small>
          </button>
        ))}
        {/* 서비스로 돌아가는 길 (KAN-116): 주소를 치지 않고 내 땅굴로 */}
        <Link to="/burrow" className={s.back}>← 서비스로 돌아가기</Link>
      </nav>
      <main className={s.main}>
        {mustChooseTerm && (
          <p className={s.notice} role="status">
            새 학기가 열렸어요. 내 캠퍼스 · 층을 고른 뒤에 관리자 화면을 쓸 수 있어요. <Link to="/burrow">고르러 가기</Link>
          </p>
        )}
        {menu === 'dashboard' && <Dashboard onOpenReports={() => setParams({ m: 'reports' })} />}
        {menu === 'metrics' && <Metrics />}
        {menu === 'term' && <TermManage />}
        {menu === 'interests' && <InterestManage />}
        {menu === 'questions' && <QuestionManage />}
        {menu === 'reports' && <ReportHandling />}
        {menu === 'notice' && <NoticeManage />}
        {menu === 'ssafy' && <SsafyVerification />}
        {menu === 'operators' && <OperatorManage />}
      </main>
    </div>
  )
}

