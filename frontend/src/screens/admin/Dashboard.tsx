import { ErrorState, SkeletonRows } from '../../components/AsyncState'
import { useAdminDashboard } from '../../api/admin'
import s from './Admin.module.css'

const n = (v: number) => v.toLocaleString()

/**
 * 관리자 – 현황 (명세 11 "현황"): 가입자, 방문자, 처리 안 된 신고 수, 캠퍼스 · 기수별 가입자.
 * - 숫자는 GET /admin/dashboard 하나로 받는다. 날짜는 서버가 한국 시간으로 자른다
 * - 처리 안 된 신고 수를 누르면 신고 처리로 간다
 * - 서버 상태(CPU · 메모리 · 응답 시간)는 두지 않는다 (GCP 모니터링에서 본다)
 */
export default function Dashboard({ onOpenReports }: { onOpenReports: () => void }) {
  const q = useAdminDashboard()
  const d = q.data
  return (
    <>
      <div className={s.head}>
        <h2 className="display">현황</h2>
        <button className={s.ghost} onClick={() => void q.refetch()} disabled={q.isFetching}>새로 고침</button>
      </div>
      {q.isPending ? <SkeletonRows count={4} avatar={false} label="현황을 불러오는 중" />
        : q.isError || !d ? <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isRefetching} />
        : (
          <>
            <div className={s.stats}>
              <div className={s.stat}><small>가입자</small><strong>{n(d.totalUsers)}명</strong><span>오늘 +{n(d.newUsersToday)}명</span></div>
              <div className={s.stat}><small>오늘 방문자</small><strong>{n(d.visitorsToday)}명</strong><span>이번 주 {n(d.visitorsThisWeek)}명</span></div>
              <button className={s.stat} onClick={onOpenReports} aria-label={`처리 안 된 신고 ${n(d.openReportTargets)}건, 신고 처리로 가기`}>
                <small>처리 안 된 신고</small><strong>{n(d.openReportTargets)}건</strong><span>신고 처리로 가기</span>
              </button>
            </div>
            <div className={s.split}>
              <section aria-label="캠퍼스별 가입자">
                <div className={s.genHead}><h3 className="display">캠퍼스별 가입자</h3></div>
                <table className={s.table}>
                  <thead><tr><th>캠퍼스</th><th>가입자</th></tr></thead>
                  <tbody>{d.campuses.map((c) => <tr key={c.campusId}><td>{c.name}</td><td>{n(c.userCount)}명</td></tr>)}</tbody>
                </table>
              </section>
              <section aria-label="기수별 가입자">
                <div className={s.genHead}><h3 className="display">기수별 가입자</h3></div>
                <table className={s.table}>
                  <thead><tr><th>기수</th><th>가입자</th></tr></thead>
                  <tbody>{d.generations.map((g) => <tr key={g.generation}><td>{g.generation}기</td><td>{n(g.userCount)}명</td></tr>)}</tbody>
                </table>
              </section>
            </div>
            <p className={s.caption}>
              가입자는 탈퇴하지 않은 계정이에요(온보딩 중인 계정 포함). 방문자는 로그인한 채로 그 날 한 번이라도 들어온 계정이에요. 관리자 계정은 세지 않아요.
              날짜는 한국 시간이고 이번 주는 월요일부터예요.
            </p>
          </>
        )}
    </>
  )
}
