import { useState, type FormEvent } from 'react'
import Modal from '../../components/Modal'
import { ErrorState, SkeletonRows } from '../../components/AsyncState'
import { ConfirmDialog, Toast } from '../../components/Feedback'
import {
  ADMIN_ERRORS, useFindOperatorCandidate, useGrantOperator, useOperators, useRevokeOperator,
  type OperatorCandidateDto, type OperatorDto,
} from '../../api/admin'
import { errorText, fieldErrorText } from '../../api/common'
import type { UserDisplayDto } from '../../api/common/types'
import { dotDate, parseIso } from '../../lib/time'
import s from './Admin.module.css'

const EMAIL_MAX = 254
const nameOf = (u: UserDisplayDto | null) => (u && !u.isWithdrawn ? u.nickname ?? '알 수 없음' : '닉네임 없음')
const affOf = (u: UserDisplayDto | null) => (u && !u.isWithdrawn && u.generation !== null ? `SSAFY ${u.generation}기 · ${u.campusName} · ${u.floor}층` : null)

/**
 * 관리자 – 운영자 (명세 11, KAN-112): 운영자 목록, 이메일로 계정을 찾아 지정, 빼기.
 * - 운영자는 관리자 역할이 있는 계정이다. 운영자 누구나 다른 운영자를 지정하고 뺄 수 있다
 * - 이메일 전체를 정확히 적은 계정 하나만 찾는다 (일부로 여러 명을 찾는 검색은 없다)
 * - 지정은 그 사람이 다시 로그인하면 적용된다. 빼면 그 사람은 모든 기기에서 바로 로그아웃된다
 * - 나는 뺄 수 없다 (버튼이 없고 서버도 409 로 막는다). 그래서 빼기로는 운영자가 0명이 되지 않는다
 */
export default function OperatorManage() {
  const q = useOperators()
  const revoke = useRevokeOperator()
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<OperatorDto | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  return (
    <>
      <div className={s.head}>
        <h2 className="display">운영자</h2>
        <button className={s.primary} onClick={() => setAdding(true)}>운영자 추가</button>
      </div>
      <p className={s.caption}>운영자는 관리자 화면의 모든 메뉴를 써요. 지정한 사람은 다시 로그인하면 운영자가 되고, 뺀 사람은 바로 로그아웃돼요.</p>

      {q.isPending ? <SkeletonRows count={3} avatar={false} label="운영자를 불러오는 중" />
        : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isRefetching} />
        : (
          <table className={s.table}>
            <thead><tr><th>운영자</th><th>이메일</th><th>지정한 사람</th><th>지정한 날</th><th>작업</th></tr></thead>
            <tbody>
              {q.data.map((o) => (
                <tr key={o.user.id}>
                  <td>
                    {nameOf(o.user)} {o.isMe && <span className={s.badge}>나</span>}
                    {affOf(o.user) && <small className={s.memo}>{affOf(o.user)}</small>}
                  </td>
                  <td>{o.email ?? '-'}</td>
                  <td>{o.grantedBy ? o.grantedBy.nickname ?? '탈퇴한 관리자' : '-'}</td>
                  <td>{o.grantedAt ? dotDate(parseIso(o.grantedAt)) : '-'}</td>
                  <td className={s.acts}>
                    {!o.isMe && <button className={s.link} disabled={revoke.isPending} onClick={() => setRemoving(o)}>빼기</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      <p className={s.caption}>지정한 사람이 비어 있는 운영자는 이 화면이 아니라 DB에서 직접 지정한 운영자예요. 나는 스스로 뺄 수 없어요.</p>

      <AddOperatorModal open={adding} onClose={() => setAdding(false)} onDone={(name) => setToast(`${name} 님을 운영자로 지정했어요. 그분이 다시 로그인하면 적용돼요`)} />
      <ConfirmDialog
        open={!!removing}
        title={removing ? `${nameOf(removing.user)} 님을 운영자에서 뺄까요?` : ''}
        desc="그 사람은 모든 기기에서 로그아웃되고, 다시 로그인하면 일반 계정이에요."
        confirmLabel="빼기"
        onConfirm={() => {
          if (!removing) return
          const name = nameOf(removing.user)
          revoke.mutate(removing.user.id, { onSuccess: () => setToast(`${name} 님을 운영자에서 뺐어요`), onError: (e) => setToast(errorText(e, ADMIN_ERRORS)) })
        }}
        onClose={() => setRemoving(null)}
      />
      <Toast open={!!toast} title={toast ?? ''} onClose={() => setToast(null)} />
    </>
  )
}

/** 운영자 추가: 이메일로 계정을 찾고(1단계), 찾은 계정이 맞는지 보고 지정한다(2단계) */
function AddOperatorModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (name: string) => void }) {
  const find = useFindOperatorCandidate()
  const grant = useGrantOperator()
  const [email, setEmail] = useState('')
  const [found, setFound] = useState<OperatorCandidateDto | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const valid = /^[^\s@]+@[^\s@]+$/.test(email.trim())
  const close = () => { setEmail(''); setFound(null); setErr(null); onClose() }
  const search = (e: FormEvent) => {
    e.preventDefault()
    if (!valid || find.isPending) return
    setFound(null)
    find.mutate(email.trim(), { onSuccess: setFound, onError: (x) => setErr(fieldErrorText(x, 'email') ?? errorText(x, ADMIN_ERRORS)) })
  }
  const confirm = () => {
    if (!found || !found.canGrant || grant.isPending) return
    const name = nameOf(found.user)
    grant.mutate(found.userId, { onSuccess: () => { onDone(name); close() }, onError: (x) => setErr(errorText(x, ADMIN_ERRORS)) })
  }
  return (
    <Modal open={open} onClose={close} width={460} labelledBy="operator-add-title">
      <form className={s.form} onSubmit={search} autoComplete="off">
        <h3 id="operator-add-title" className="display">운영자 추가</h3>
        <label>가입한 계정의 이메일 (가입 이메일 또는 Google 이메일, 전체를 정확히)
          <input type="email" value={email} maxLength={EMAIL_MAX} placeholder="예: mole@example.com" spellCheck={false} autoComplete="off"
            onChange={(e) => { setEmail(e.target.value); setFound(null); setErr(null) }} />
        </label>
        {found && (
          <div role="status">
            <p><b>{nameOf(found.user)}</b> · {found.email}</p>
            {affOf(found.user) && <p className={s.caption}>{affOf(found.user)}</p>}
            <p className={found.canGrant ? s.caption : s.formError}>
              {found.isOperator ? '이미 운영자예요.'
                : !found.canGrant ? '운영자로 지정할 수 없는 계정이에요. 온보딩을 마치지 않았거나 정지 중이에요.'
                : '이 계정이 맞으면 "운영자로 지정"을 눌러 주세요.'}
            </p>
          </div>
        )}
        {err && <p className={s.formError} role="alert">{err}</p>}
        <div className={s.formActions}>
          <button type="button" className={s.ghost} onClick={close}>취소</button>
          {found?.canGrant
            ? <button type="button" className={s.primary} disabled={grant.isPending} onClick={confirm}>운영자로 지정</button>
            : <button type="submit" className={s.primary} disabled={!valid || find.isPending}>{find.isPending ? '찾는 중' : '계정 찾기'}</button>}
        </div>
      </form>
    </Modal>
  )
}
