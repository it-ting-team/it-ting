import { useState, type FormEvent } from 'react'
import Modal from '../../components/Modal'
import { ErrorState, SkeletonRows } from '../../components/AsyncState'
import { Toast } from '../../components/Feedback'
import {
  ADMIN_ERRORS, useAdminReportTarget, useAdminReportTargets, useHandleReportTarget,
  type AdminReportTargetDto, type ReportAdminDto, type ReportHandling as Handling, type ReportTargetStatus,
} from '../../api/admin'
import { errorText, fieldErrorText } from '../../api/common'
import type { UserDisplayDto } from '../../api/common/types'
import type { ReportReason, ReportTargetType } from '../../api/community'
import { clock, dotDate, parseIso } from '../../lib/time'
import UserAction from './UserAction'
import s from './Admin.module.css'

const REASON_MAX = 200
const TYPE_KO: Record<ReportTargetType, string> = { POST: '글', COMMENT: '댓글', MEMBER: '사용자', GUESTBOOK: '방명록 글' }
const REASON_KO: Record<ReportReason, string> = { SPAM: '스팸·홍보', ABUSE: '욕설·비하·괴롭힘', OBSCENE: '음란물', ETC: '기타' }
const ACTION_KO: Record<Handling, string> = { RESTORE: '복구', DELETE: '삭제', DISMISS: '문제없음' }
const ACTION_DESC: Record<Handling, string> = {
  RESTORE: '다시 보이게 하고 이 대상의 신고를 모두 닫아요. 신고 수는 0부터 다시 세요.',
  DELETE: '대상을 지우고 이 대상의 신고를 모두 닫아요. 되돌릴 수 없어요.',
  DISMISS: '대상을 그대로 두고 이 대상의 신고를 모두 닫아요. 신고 수는 0부터 다시 세요.',
}
const DONE_KO: Record<Handling, string> = { RESTORE: '복구했어요', DELETE: '삭제했어요', DISMISS: '문제없음으로 닫았어요' }
const when = (iso: string) => { const ms = parseIso(iso); return `${dotDate(ms)} ${clock(ms)}` }
const adminName = (a: ReportAdminDto) => a.nickname ?? '탈퇴한 관리자'
const ownerName = (t: AdminReportTargetDto) => (!t.owner ? '알 수 없음' : t.owner.isWithdrawn ? '탈퇴한 사용자' : t.owner.nickname ?? '알 수 없음')
/** 신고한 사람: 닉네임, 탈퇴했으면 "탈퇴한 사용자" (신고당한 사람과 같은 표기) */
const reporterName = (u: UserDisplayDto) => (u.isWithdrawn ? '탈퇴한 사용자' : u.nickname ?? '알 수 없음')
/** 소속 "SSAFY 16기 · 서울 · 2층" (사용자 조치 화면과 같은 표기). 탈퇴한 사람은 없다 */
const affOf = (u: UserDisplayDto) => (!u.isWithdrawn && u.generation !== null ? `SSAFY ${u.generation}기 · ${u.campusName} · ${u.floor}층` : null)
/** 표의 "내용" 한 줄: 글은 제목, 댓글 · 방명록 글은 본문, 사용자는 닉네임 */
const summary = (t: AdminReportTargetDto) => (t.targetType === 'MEMBER' ? ownerName(t) : t.title ?? t.content ?? '지워져서 내용이 없어요')

type Key = { targetType: ReportTargetType; targetId: number }

/**
 * 관리자 – 신고 처리 (명세 11): 신고를 대상별로 묶은 목록, 자세히 보기(고치기 전 버전 · 신고 하나하나와 신고한 사람 · 처리 기록), 복구 · 삭제 · 문제없음.
 * - 무엇을 할 수 있는지는 서버가 준다(allowedActions): 가려진 대상은 복구 · 삭제, 가려지지 않은 대상은 문제없음 · 삭제, 사용자는 문제없음만
 * - 한 번 처리하면 그 대상의 신고가 모두 닫힌다. 이메일 같은 계정 정보는 서버가 주지 않는다
 * - 신고한 사람은 자세히 보기의 신고마다 닉네임과 소속으로 보인다 (명세 신고 처리 6, KAN-160). 목록에는 없다.
 *   내가 신고당한 대상이면 서버가 주지 않는다 (신고당한 사람에게는 누가 신고했는지 알리지 않는다).
 *   신고당한 사람을 알 수 없는 대상(쓴 사람이나 땅굴 주인이 지운 방명록 글)도 주지 않는다: 내가 쓴 글일 수 있어서다
 * - 신고당한 사람(대상을 쓴 사람, 사용자 신고면 그 사용자)이나 신고한 사람을 누르면 사용자 조치(이력 · 정지 · 해제)가 열린다. 사용자 조치로 가는 길은 여기뿐이다
 */
export default function ReportHandling() {
  const [status, setStatus] = useState<ReportTargetStatus>('OPEN')
  const [page, setPage] = useState(1)
  const q = useAdminReportTargets(status, page)
  // 마지막 페이지의 대상을 모두 처리하면 페이지 수가 준다. 빈 페이지에 남지 않게 마지막 페이지로 내린다.
  // 이 페이지의 응답으로만 판단하고 내리기만 하므로, 다른 페이지의 옛 캐시(totalPages 가 더 큼)와 엇갈려도 되돌아가지 않는다
  const lastPage = q.data && !q.isPlaceholderData ? Math.max(1, q.data.totalPages) : null
  if (lastPage !== null && page > lastPage) setPage(lastPage)
  const [detail, setDetail] = useState<Key | null>(null)
  const [acting, setActing] = useState<{ target: AdminReportTargetDto; action: Handling } | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [userId, setUserId] = useState<number | null>(null)
  const tab = (next: ReportTargetStatus) => { setStatus(next); setPage(1) }

  return (
    <>
      <div className={s.head}><h2 className="display">신고 처리</h2></div>
      <div className={s.chips} role="tablist" aria-label="처리 상태">
        <button role="tab" aria-selected={status === 'OPEN'} className={status === 'OPEN' ? s.chipOn : s.chip} onClick={() => tab('OPEN')}>처리할 것</button>
        <button role="tab" aria-selected={status === 'CLOSED'} className={status === 'CLOSED' ? s.chipOn : s.chip} onClick={() => tab('CLOSED')}>처리한 것</button>
        {q.data && <span className={s.ratio}>{q.data.totalItems}개</span>}
      </div>
      <p className={s.caption}>한 줄이 신고받은 대상 하나예요. 처리하면 그 대상에 쌓인 신고가 한꺼번에 닫혀요.</p>

      {q.isPending ? <SkeletonRows count={4} avatar={false} label="신고를 불러오는 중" />
        : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isRefetching} />
        : !q.data.items.length ? <p className={s.caption}>{status === 'OPEN' ? '처리할 신고가 없어요.' : '처리한 신고가 없어요.'}</p>
        : (
          <table className={s.table}>
            <thead><tr><th>종류</th><th>내용</th><th>사유</th><th>신고 수</th><th>신고당한 사람</th><th>{status === 'OPEN' ? '최근 신고' : '처리'}</th><th>작업</th></tr></thead>
            <tbody>
              {q.data.items.map((t) => (
                <tr key={`${t.targetType}-${t.targetId}`}>
                  <td>
                    {TYPE_KO[t.targetType]}
                    {t.targetState === 'HIDDEN' && <small className={s.memo}><span className={s.badgeWait}>가려짐</span></small>}
                    {t.targetState === 'DELETED' && <small className={s.memo}><span className={s.badge}>지워짐</span></small>}
                  </td>
                  <td>{summary(t)}</td>
                  <td>{t.reasons.map((r) => REASON_KO[r]).join(', ')}</td>
                  <td>{t.reportCount}</td>
                  <td>
                    {t.owner
                      ? <button className={s.link} title="사용자 조치 열기" onClick={() => setUserId(t.owner!.id)}>{ownerName(t)}</button>
                      : ownerName(t)}
                    {t.ownerHistory && (t.ownerHistory.actionedCount > 0 || t.ownerHistory.suspensionCount > 0) && (
                      <small className={s.memo}>신고로 삭제 {t.ownerHistory.actionedCount}번 · 정지 {t.ownerHistory.suspensionCount}번</small>
                    )}
                  </td>
                  <td>
                    {status === 'OPEN' || !t.lastAction ? when(t.lastReportedAt) : (
                      <>
                        <span className={s.badge}>{ACTION_KO[t.lastAction.action]}</span>
                        <small className={s.memo}>{adminName(t.lastAction.admin)} · {when(t.lastAction.createdAt)}</small>
                        <small className={s.memo}>{t.lastAction.reason}</small>
                      </>
                    )}
                  </td>
                  <td className={s.acts}>
                    <button className={s.link} onClick={() => setDetail({ targetType: t.targetType, targetId: t.targetId })}>자세히</button>
                    {t.allowedActions.map((a) => <button key={a} className={s.link} onClick={() => setActing({ target: t, action: a })}>{ACTION_KO[a]}</button>)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      {q.data && q.data.totalPages > 1 && (
        <div className={s.formActions}>
          <button className={s.ghost} disabled={page <= 1} onClick={() => setPage(page - 1)}>이전</button>
          <span className={s.caption}>{q.data.page} / {q.data.totalPages}</span>
          <button className={s.ghost} disabled={page >= q.data.totalPages} onClick={() => setPage(page + 1)}>다음</button>
        </div>
      )}

      <DetailModal target={detail} onClose={() => setDetail(null)} onOpenUser={(id) => { setDetail(null); setUserId(id) }} />
      <UserAction userId={userId} onClose={() => setUserId(null)} onDone={setToast} onOpenReport={(target) => { setUserId(null); setDetail(target) }} />
      <ActionModal acting={acting} onClose={() => setActing(null)} onDone={(a) => setToast(DONE_KO[a])} />
      <Toast open={!!toast} title={toast ?? ''} onClose={() => setToast(null)} />
    </>
  )
}

/**
 * 자세히: 지금 내용, 고치기 전 버전, 신고 하나하나(신고한 사람 · 사유 · 기타 내용 · 어느 버전을 보고 신고했는지), 처리 기록.
 * 신고한 사람을 누르면 이 팝업을 닫고 그 사람의 사용자 조치를 연다
 */
function DetailModal({ target, onClose, onOpenUser }: { target: Key | null; onClose: () => void; onOpenUser: (userId: number) => void }) {
  const q = useAdminReportTarget(target)
  return (
    <Modal open={!!target} onClose={onClose} width={640} labelledBy="report-detail-title">
      <div className={s.form}>
        <h3 id="report-detail-title" className="display">신고 자세히</h3>
        {q.isPending ? <SkeletonRows count={3} avatar={false} label="신고를 불러오는 중" />
          : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isRefetching} />
          : (
            <>
              <p className={s.caption}>
                {TYPE_KO[q.data.target.targetType]} · 신고당한 사람 {ownerName(q.data.target)}
                {q.data.target.targetState === 'HIDDEN' && ' · 신고로 가려짐'}
                {q.data.target.targetState === 'DELETED' && ' · 지워짐'}
              </p>
              {q.data.versions.length > 0 ? (
                <table className={s.table}>
                  <thead><tr><th>버전</th><th>내용</th><th>쓴 때</th></tr></thead>
                  <tbody>
                    {q.data.versions.map((v) => (
                      <tr key={v.version}>
                        <td>{v.version}{v.version === q.data.versions.length && <small className={s.memo}>지금</small>}</td>
                        <td>{v.title && <strong>{v.title}</strong>}{v.title && <br />}{v.content}</td>
                        <td>{when(v.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : q.data.target.content ? <p>{q.data.target.content}</p>
                : q.data.target.targetType !== 'MEMBER' && <p className={s.caption}>지워져서 내용이 없어요.</p>}
              <table className={s.table}>
                <thead><tr><th>신고한 때</th><th>신고한 사람</th><th>사유</th><th>본 버전</th><th>처리</th></tr></thead>
                <tbody>
                  {q.data.reports.map((r) => (
                    <tr key={r.id}>
                      <td>{when(r.createdAt)}</td>
                      <td>
                        {!r.reporter ? <>볼 수 없어요<small className={s.memo}>{q.data.target.owner ? '내가 신고당한 대상이에요' : '신고당한 사람을 알 수 없는 대상이에요'}</small></> : (
                          <>
                            <button type="button" className={s.link} title="신고한 사람의 사용자 조치 열기" onClick={() => onOpenUser(r.reporter!.id)}>{reporterName(r.reporter)}</button>
                            {affOf(r.reporter) && <small className={s.memo}>{affOf(r.reporter)}</small>}
                          </>
                        )}
                      </td>
                      <td>{REASON_KO[r.reason]}{r.detail && <small className={s.memo}>{r.detail}</small>}</td>
                      <td>{r.targetVersion ?? '—'}</td>
                      <td>
                        {!r.closing ? <span className={s.badgeWait}>처리 전</span> : (
                          <>
                            <span className={s.badge}>{r.closing.result === 'ACTIONED' ? '삭제' : '닫음'}</span>
                            <small className={s.memo}>{adminName(r.closing.admin)} · {when(r.closing.createdAt)}</small>
                            <small className={s.memo}>{r.closing.reason}</small>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {q.data.restores.length > 0 && (
                <p className={s.caption}>복구 기록: {q.data.restores.map((x) => `${when(x.createdAt)} ${adminName(x.admin)} “${x.reason}”`).join(' · ')}</p>
              )}
            </>
          )}
        <div className={s.formActions}><button type="button" className={s.ghost} onClick={onClose}>닫기</button></div>
      </div>
    </Modal>
  )
}

/** 처리: 사유를 한 줄 남겨야 한다 (1 ~ 200자) */
function ActionModal({ acting, onClose, onDone }: { acting: { target: AdminReportTargetDto; action: Handling } | null; onClose: () => void; onDone: (action: Handling) => void }) {
  const handle = useHandleReportTarget()
  const [reason, setReason] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const close = () => { setReason(''); setErr(null); onClose() }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!acting || !reason.trim() || handle.isPending) return
    const { target, action } = acting
    handle.mutate({ targetType: target.targetType, targetId: target.targetId, req: { action, reason: reason.trim() } }, {
      onSuccess: () => { onDone(action); close() },
      onError: (x) => setErr(fieldErrorText(x, 'reason') ?? errorText(x, ADMIN_ERRORS)),
    })
  }
  return (
    <Modal open={!!acting} onClose={close} width={460} labelledBy="report-action-title">
      {acting && (
        <form className={s.form} onSubmit={submit}>
          <h3 id="report-action-title" className="display">{ACTION_KO[acting.action]}</h3>
          <p className={s.caption}>{TYPE_KO[acting.target.targetType]} “{summary(acting.target)}” · 신고 {acting.target.reportCount}건</p>
          <p className={s.caption}>{ACTION_DESC[acting.action]}</p>
          <label>사유 ({REASON_MAX}자까지)
            <input value={reason} maxLength={REASON_MAX} placeholder="예: 외부 판매 링크 반복" onChange={(e) => { setReason(e.target.value); setErr(null) }} />
          </label>
          {err && <p className={s.formError} role="alert">{err}</p>}
          <div className={s.formActions}>
            <button type="button" className={s.ghost} onClick={close}>취소</button>
            <button type="submit" className={s.primary} disabled={!reason.trim() || handle.isPending}>{ACTION_KO[acting.action]}</button>
          </div>
        </form>
      )}
    </Modal>
  )
}
