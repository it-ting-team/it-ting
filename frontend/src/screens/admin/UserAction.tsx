import { useState, type FormEvent } from 'react'
import Modal from '../../components/Modal'
import { ErrorState, SkeletonRows } from '../../components/AsyncState'
import {
  ADMIN_ERRORS, useAdminUser, useAdminUserReportTargets, useLiftSuspension, useRemoveProfileImage, useSuspendUser,
  type AdminReportTargetDto, type AdminSuspensionDto, type AdminUserDto, type ReportAdminDto, type ReportHandling, type SuspensionReason,
} from '../../api/admin'
import { errorText, fieldErrorText } from '../../api/common'
import type { ReportReason, ReportTargetType } from '../../api/community'
import { clock, dotDate, parseIso } from '../../lib/time'
import s from './Admin.module.css'

const NOTE_MAX = 100
const LIFT_REASON_MAX = 200
const PHOTO_REASON_MAX = 200
/** 정지할 때 고르는 사유 (명세 사용자 조치 2) */
const SUSPENSION_REASONS: { id: SuspensionReason; label: string }[] = [
  { id: 'SPAM', label: '스팸·홍보' },
  { id: 'ABUSE', label: '욕설·비하·괴롭힘' },
  { id: 'OBSCENE', label: '음란물' },
  { id: 'SERVICE_ABUSE', label: '서비스 악용' },
  { id: 'PRIVACY_EXPOSURE', label: '개인정보 노출' },
  { id: 'ETC', label: '기타' },
]
const TYPE_KO: Record<ReportTargetType, string> = { POST: '글', COMMENT: '댓글', MEMBER: '사용자', GUESTBOOK: '방명록 글' }
const REASON_KO: Record<ReportReason, string> = { SPAM: '스팸·홍보', ABUSE: '욕설·비하·괴롭힘', OBSCENE: '음란물', ETC: '기타' }
const ACTION_KO: Record<ReportHandling, string> = { RESTORE: '복구', DELETE: '삭제', DISMISS: '문제없음' }
const when = (iso: string) => { const ms = parseIso(iso); return `${dotDate(ms)} ${clock(ms)}` }
const adminName = (a: ReportAdminDto) => a.nickname ?? '탈퇴한 관리자'
export type ReportTargetKey = { targetType: ReportTargetType; targetId: number }
const userName = (u: AdminUserDto) => (u.user.isWithdrawn ? '탈퇴한 사용자' : u.user.nickname ?? '알 수 없음')

/**
 * 관리자 – 사용자 조치 (명세 11): 한 사람의 지금 정지, 받은 신고와 처리 결과, 지난 정지 이력을 보고 7일 정지 · 해제를 한다.
 * - 신고 처리에서 신고당한 사람이나 신고한 사람을 눌러서만 연다 (KAN-160). 이름으로 찾는 길은 없다. 받은 신고 한 건을 누르면 그 신고의 자세히 보기로 간다
 * - 기간은 늘 7일이다. 사유는 목록에서 고르고 한 줄을 덧붙일 수 있고, 정지된 사람이 로그인할 때 그대로 보인다
 * - 프로필 사진이 있으면 보여 주고, 사유를 적어 지울 수 있다. 정지와는 따로다 (KAN-113)
 * - 계정 정보(이메일 …)는 서버가 주지 않는다
 */
export default function UserAction({ userId, onClose, onDone, onOpenReport }: {
  userId: number | null
  onClose: () => void
  onDone: (message: string) => void
  /** 받은 신고 한 건을 누르면: 신고 처리의 자세히 보기로 간다 (명세 사용자 조치의 나가는 곳) */
  onOpenReport: (target: ReportTargetKey) => void
}) {
  const q = useAdminUser(userId)
  return (
    <Modal open={userId !== null} onClose={onClose} width={680} labelledBy="user-action-title">
      <div className={s.form}>
        <h3 id="user-action-title" className="display">사용자 조치</h3>
        {q.isPending ? <SkeletonRows count={3} avatar={false} label="사용자를 불러오는 중" />
          : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isRefetching} />
          // 열 때마다 입력을 비우려고 사람마다 새로 만든다
          : <Body key={q.data.user.id} user={q.data} onDone={onDone} onOpenReport={onOpenReport} />}
        <div className={s.formActions}><button type="button" className={s.ghost} onClick={onClose}>닫기</button></div>
      </div>
    </Modal>
  )
}

function Body({ user, onDone, onOpenReport }: { user: AdminUserDto; onDone: (message: string) => void; onOpenReport: (target: ReportTargetKey) => void }) {
  const u = user.user
  const now = user.currentSuspension
  return (
    <>
      <p>
        <strong>{userName(user)}</strong>{' '}
        {now ? <span className={s.badgeWait}>정지 중 · {when(now.endsAt)}까지</span> : <span className={s.badge}>{u.isWithdrawn ? '탈퇴' : '정상'}</span>}
        {user.isAdmin && <> <span className={s.badge}>관리자</span></>}
        {!u.isWithdrawn && u.generation !== null && <small className={s.memo}>SSAFY {u.generation}기 · {u.campusName} · {u.floor}층</small>}
      </p>

      {now ? <LiftForm user={user} suspension={now} onDone={onDone} />
        : u.isWithdrawn ? <p className={s.caption}>탈퇴한 사용자는 정지할 수 없어요.</p>
        : user.isAdmin ? <p className={s.caption}>관리자는 정지할 수 없어요. 관리자 역할은 DB에서 빼요.</p>
        : <SuspendForm user={user} onDone={onDone} />}

      <h4 className="display">프로필 사진</h4>
      {u.profileImageUrl ? <PhotoRemoveForm user={user} onDone={onDone} /> : <p className={s.caption}>프로필 사진이 없어요.</p>}
      {user.profileImageRemovals.length > 0 && (
        <table className={s.table}>
          <thead><tr><th>지운 사유</th><th>지운 관리자</th><th>지운 때</th></tr></thead>
          <tbody>
            {user.profileImageRemovals.map((x) => (
              <tr key={x.id}><td>{x.reason}</td><td>{adminName(x.removedBy)}</td><td>{when(x.removedAt)}</td></tr>
            ))}
          </tbody>
        </table>
      )}

      <h4 className="display">정지 이력</h4>
      {!user.suspensions.length ? <p className={s.caption}>정지된 적이 없어요.</p> : (
        <table className={s.table}>
          <thead><tr><th>사유</th><th>기간</th><th>정지한 관리자</th><th>상태</th></tr></thead>
          <tbody>
            {user.suspensions.map((x) => (
              <tr key={x.id}>
                <td>{x.reason}</td>
                <td>{when(x.startsAt)}<small className={s.memo}>~ {when(x.endsAt)}</small></td>
                <td>{adminName(x.imposedBy)}</td>
                <td><SuspensionState x={x} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h4 className="display">받은 신고</h4>
      <ReceivedReports ownerId={u.id} onOpen={onOpenReport} />
    </>
  )
}

function SuspensionState({ x }: { x: AdminSuspensionDto }) {
  if (x.isActive) return <span className={s.badgeWait}>정지 중</span>
  if (!x.liftedAt) return <span className={s.badge}>끝남</span>
  return (
    <>
      <span className={s.badge}>해제</span>
      <small className={s.memo}>{x.liftedBy ? adminName(x.liftedBy) : '관리자'} · {when(x.liftedAt)}</small>
      <small className={s.memo}>{x.liftReason}</small>
    </>
  )
}

/** 정지: 사유를 고르고 한 줄을 덧붙인다. 기간은 고르지 않는다 (늘 7일) */
function SuspendForm({ user, onDone }: { user: AdminUserDto; onDone: (message: string) => void }) {
  const suspend = useSuspendUser()
  const [reason, setReason] = useState<SuspensionReason>('SPAM')
  const [note, setNote] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (suspend.isPending) return
    suspend.mutate({ userId: user.user.id, req: { reason, note: note.trim() || null } }, {
      onSuccess: () => { setNote(''); onDone(`${userName(user)}님을 7일 정지했어요`) },
      onError: (x) => setErr(fieldErrorText(x, 'note') ?? fieldErrorText(x, 'reason') ?? errorText(x, ADMIN_ERRORS)),
    })
  }
  return (
    <form className={`${s.form} ${s.formCard}`} onSubmit={submit}>
      <label>정지 사유
        <select value={reason} onChange={(e) => { setReason(e.target.value as SuspensionReason); setErr(null) }}>
          {SUSPENSION_REASONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
      </label>
      <label>덧붙이는 글 (없어도 돼요, {NOTE_MAX}자까지)
        <input value={note} maxLength={NOTE_MAX} placeholder="예: 외부 판매 링크 반복" onChange={(e) => { setNote(e.target.value); setErr(null) }} />
      </label>
      <p className={s.caption}>지금부터 7일 동안 정지해요. 모든 기기에서 바로 로그아웃되고, 로그인하려고 하면 사유와 끝나는 때가 보여요.</p>
      {err && <p className={s.formError} role="alert">{err}</p>}
      <div className={s.formActions}><button type="submit" className={s.primary} disabled={suspend.isPending}>7일 정지</button></div>
    </form>
  )
}

/** 프로필 사진 지우기: 사진을 보고 사유를 남겨 지운다 (1 ~ 200자). 그 사람은 두더지로만 보이고, 다시 올릴 수 있다 */
function PhotoRemoveForm({ user, onDone }: { user: AdminUserDto; onDone: (message: string) => void }) {
  const remove = useRemoveProfileImage()
  const [reason, setReason] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!reason.trim() || remove.isPending) return
    remove.mutate({ userId: user.user.id, reason: reason.trim() }, {
      onSuccess: () => { setReason(''); onDone(`${userName(user)}님의 프로필 사진을 지웠어요`) },
      onError: (x) => setErr(fieldErrorText(x, 'reason') ?? errorText(x, ADMIN_ERRORS)),
    })
  }
  return (
    <form className={`${s.form} ${s.formCard}`} onSubmit={submit}>
      <img src={user.user.profileImageUrl ?? undefined} alt={`${userName(user)}님의 프로필 사진`} width={96} height={96}
        style={{ width: 96, height: 96, borderRadius: '50%', objectFit: 'cover' }} />
      <label>지우는 사유 ({PHOTO_REASON_MAX}자까지)
        <input value={reason} maxLength={PHOTO_REASON_MAX} placeholder="예: 다른 사람의 사진을 올림" onChange={(e) => { setReason(e.target.value); setErr(null) }} />
      </label>
      <p className={s.caption}>지우면 바로 두더지로만 보여요. 사진은 되돌릴 수 없고, 그 사람은 다시 올릴 수 있어요.</p>
      {err && <p className={s.formError} role="alert">{err}</p>}
      <div className={s.formActions}><button type="submit" className={s.primary} disabled={!reason.trim() || remove.isPending}>프로필 사진 지우기</button></div>
    </form>
  )
}

/** 해제: 끝나기 전에 풀 때는 사유를 남긴다 (1 ~ 200자) */
function LiftForm({ user, suspension, onDone }: { user: AdminUserDto; suspension: AdminSuspensionDto; onDone: (message: string) => void }) {
  const lift = useLiftSuspension()
  const [reason, setReason] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!reason.trim() || lift.isPending) return
    lift.mutate({ userId: user.user.id, suspensionId: suspension.id, reason: reason.trim() }, {
      onSuccess: () => { setReason(''); onDone(`${userName(user)}님의 정지를 해제했어요`) },
      onError: (x) => setErr(fieldErrorText(x, 'reason') ?? errorText(x, ADMIN_ERRORS)),
    })
  }
  return (
    <form className={`${s.form} ${s.formCard}`} onSubmit={submit}>
      <p className={s.caption}>정지 사유: {suspension.reason} · {adminName(suspension.imposedBy)} · {when(suspension.startsAt)}부터</p>
      <label>해제 사유 ({LIFT_REASON_MAX}자까지)
        <input value={reason} maxLength={LIFT_REASON_MAX} placeholder="예: 신고 내용을 다시 확인함" onChange={(e) => { setReason(e.target.value); setErr(null) }} />
      </label>
      <p className={s.caption}>해제하면 바로 다시 로그인할 수 있어요. 그대로 두면 끝나는 때에 저절로 풀려요.</p>
      {err && <p className={s.formError} role="alert">{err}</p>}
      <div className={s.formActions}><button type="submit" className={s.primary} disabled={!reason.trim() || lift.isPending}>정지 해제</button></div>
    </form>
  )
}

/** 받은 신고: 이 사람이 쓴 대상과 이 사람을 신고한 것. 처리 전인 것을 먼저, 그다음 처리한 것 (각각 최근 20개) */
function ReceivedReports({ ownerId, onOpen }: { ownerId: number; onOpen: (target: ReportTargetKey) => void }) {
  const open = useAdminUserReportTargets(ownerId, 'OPEN')
  const closed = useAdminUserReportTargets(ownerId, 'CLOSED')
  if (open.isPending || closed.isPending) return <SkeletonRows count={2} avatar={false} label="신고를 불러오는 중" />
  const failed = open.isError ? open : closed.isError ? closed : null
  if (failed) return <ErrorState error={failed.error} onRetry={() => void failed.refetch()} retrying={failed.isRefetching} />
  const rows = [...open.data!.items, ...closed.data!.items]
  const total = open.data!.totalItems + closed.data!.totalItems
  if (!rows.length) return <p className={s.caption}>받은 신고가 없어요.</p>
  return (
    <>
      <table className={s.table}>
        <thead><tr><th>종류</th><th>내용</th><th>사유</th><th>신고 수</th><th>처리</th><th>작업</th></tr></thead>
        <tbody>
          {rows.map((t) => (
            <tr key={`${t.targetType}-${t.targetId}`}>
              <td>{TYPE_KO[t.targetType]}</td>
              <td>{content(t)}</td>
              <td>{t.reasons.map((r) => REASON_KO[r]).join(', ')}</td>
              <td>{t.reportCount}</td>
              <td>
                {t.status === 'OPEN' || !t.lastAction ? <span className={s.badgeWait}>처리 전</span> : (
                  <>
                    <span className={s.badge}>{ACTION_KO[t.lastAction.action]}</span>
                    <small className={s.memo}>{adminName(t.lastAction.admin)} · {when(t.lastAction.createdAt)}</small>
                    <small className={s.memo}>{t.lastAction.reason}</small>
                  </>
                )}
              </td>
              <td className={s.acts}>
                <button type="button" className={s.link} onClick={() => onOpen({ targetType: t.targetType, targetId: t.targetId })}>자세히</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {total > rows.length && <p className={s.caption}>모두 {total}개 가운데 최근 {rows.length}개예요.</p>}
    </>
  )
}
const content = (t: AdminReportTargetDto) => (t.targetType === 'MEMBER' ? '이 사용자를 신고함' : t.title ?? t.content ?? '지워져서 내용이 없어요')
