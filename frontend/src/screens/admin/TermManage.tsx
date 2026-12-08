import { useState } from 'react'
import { ErrorState, SkeletonRows } from '../../components/AsyncState'
import { ConfirmDialog, Toast } from '../../components/Feedback'
import { ADMIN_ERRORS, nextTermOf, useOpenTerm } from '../../api/admin'
import { errorText } from '../../api/common'
import { termLabel, useTerms } from '../../api/explore'
import s from './Admin.module.css'

/**
 * 관리자 – 새 학기 (명세 11 "새 학기"): 지금 학기 보기, 다음 학기 열기.
 * - 학기 목록은 사용자와 같은 GET /terms 를 쓴다 (첫 번째가 지금 학기). 여는 것만 관리자 API다
 * - 열려는 학기(지금 학기의 다음 반기)를 요청에 보낸다. 다른 관리자가 먼저 열었으면 409 TERM_NOT_NEXT → 목록을 다시 읽는다
 * - 열면 땅굴이 있는 사용자는 다음 접속 때 캠퍼스 · 층을 다시 고른다. 나(관리자)도 같다. 되돌릴 수 없다
 */
export default function TermManage() {
  const q = useTerms()
  const open = useOpenTerm()
  const [asking, setAsking] = useState(false)
  const [toast, setToast] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const terms = q.data ?? []
  const current = terms.find((t) => t.isCurrent) ?? terms[0] ?? null
  const next = current ? nextTermOf(current) : null
  const nextLabel = next ? termLabel(next.year, next.half) : ''
  const submit = () => {
    if (!next || open.isPending) return
    setErr(null)
    open.mutate(next, {
      onSuccess: (t) => setToast(`${termLabel(t.year, t.half)}를 열었어요`),
      onError: (x) => setErr(errorText(x, ADMIN_ERRORS)),
    })
  }
  return (
    <>
      <div className={s.head}><h2 className="display">새 학기</h2></div>
      {q.isPending ? <SkeletonRows count={2} avatar={false} label="학기를 불러오는 중" />
        : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isRefetching} />
        : !current || !next ? <p className={s.caption}>열린 학기가 없어요.</p>
        : (
          <>
            <div className={s.stats}>
              <div className={s.stat}><small>지금 학기</small><strong>{current.label}</strong><span>열려 있어요</span></div>
              <div className={s.stat}><small>다음 학기</small><strong>{nextLabel}</strong><span>아직 열지 않았어요</span></div>
            </div>
            <p className={s.caption}>
              새 학기를 열면 캠퍼스-층마다 새 들판이 생기고, 사용자는 다음에 접속할 때 캠퍼스 · 층을 다시 골라요. 지난 학기 들판은 그대로 남아요.
              정해 둔 날짜에 저절로 열리지 않고, 연 학기는 되돌릴 수 없어요.
            </p>
            {err && <p className={s.formError} role="alert">{err}</p>}
            <div className={s.formActions}>
              <button className={s.primary} disabled={open.isPending} onClick={() => setAsking(true)}>{nextLabel} 열기</button>
            </div>
            <div className={s.genHead} style={{ marginTop: 28 }}><h3 className="display">열린 학기</h3></div>
            <table className={s.table}>
              <thead><tr><th>학기</th><th>상태</th></tr></thead>
              <tbody>{terms.map((t) => <tr key={t.id}><td>{t.label}</td><td>{t.id === current.id ? <span className={s.badge}>지금 학기</span> : '지난 학기'}</td></tr>)}</tbody>
            </table>
          </>
        )}
      <ConfirmDialog open={asking} onClose={() => setAsking(false)} title={`${nextLabel}를 열까요?`} tone="primary" confirmLabel="열기"
        desc="모든 사용자가 다음 접속 때 캠퍼스 · 층을 다시 골라요. 나도 다시 골라야 관리자 화면을 쓸 수 있어요. 되돌릴 수 없어요."
        onConfirm={() => { setAsking(false); submit() }} />
      <Toast open={!!toast} title={toast} onClose={() => setToast('')} />
    </>
  )
}
