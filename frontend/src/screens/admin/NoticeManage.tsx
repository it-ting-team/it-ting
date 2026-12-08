import { useRef, useState, type FormEvent } from 'react'
import { useBlocker } from '@/lib/nav'
import Modal from '../../components/Modal'
import { ErrorState, SkeletonRows } from '../../components/AsyncState'
import { Toast } from '../../components/Feedback'
import { ADMIN_ERRORS, useAdminNotice, useDeleteNotice, useSaveNotice } from '../../api/admin'
import { errorText, fieldErrorText } from '../../api/common'
import { toDtoId } from '../../api/common/ids'
import { useNotices, type NoticeCategory, type NoticeDetailDto, type NoticeRowVM } from '../../api/settings'
import { RULES } from '../../lib/validation'
import s from './Admin.module.css'

const CATEGORIES: { id: NoticeCategory; label: string }[] = [
  { id: 'NOTICE', label: '공지' },
  { id: 'UPDATE', label: '업데이트' },
  { id: 'EVENT', label: '이벤트' },
]
type Draft = { category: NoticeCategory; title: string; content: string }
const EMPTY: Draft = { category: 'NOTICE', title: '', content: '' }
/** 고치는 공지: id 는 화면의 글자 id (서버에는 toDtoId 로) */
type Editing = { id: string | null }

/**
 * 관리자 – 공지 (명세 11): 올린 공지의 목록(분류 · 제목 · 올린 날짜, 최신순), 작성 · 수정, 삭제.
 * - 목록과 고칠 공지 읽기는 사용자와 같은 GET /notices 를 쓴다. 올리기 · 고치기 · 지우기만 관리자 API다
 * - 올리면 모든 사용자에게 공지 알림이 간다. 고칠 때는 다시 가지 않는다
 * - 본문은 줄바꿈만 있는 글이다 (꾸미는 문법 없음)
 */
export default function NoticeManage() {
  const [page, setPage] = useState(1)
  const q = useNotices(page)
  // 마지막 페이지의 공지를 모두 지우면 페이지 수가 준다. 이 페이지의 응답으로만 판단해 내리기만 한다
  const lastPage = q.data && !q.isPlaceholderData ? Math.max(1, q.data.totalPages) : null
  if (lastPage !== null && page > lastPage) setPage(lastPage)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [removing, setRemoving] = useState<NoticeRowVM | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  return (
    <>
      <div className={s.head}>
        <h2 className="display">공지</h2>
        <button className={s.primary} onClick={() => setEditing({ id: null })}>+ 공지 쓰기</button>
      </div>
      <p className={s.caption}>공지를 올리면 모든 사용자에게 공지 알림이 가요. 고칠 때는 알림이 다시 가지 않아요.</p>

      {q.isPending ? <SkeletonRows count={4} avatar={false} label="공지를 불러오는 중" />
        : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isRefetching} />
        : !q.data.rows.length ? <p className={s.caption}>올린 공지가 없어요.</p>
        : (
          <table className={s.table}>
            <thead><tr><th>분류</th><th>제목</th><th>올린 날짜</th><th>작업</th></tr></thead>
            <tbody>
              {q.data.rows.map((n) => (
                <tr key={n.id}>
                  <td>{n.cat}</td>
                  <td>{n.title}</td>
                  <td>{n.date}</td>
                  <td className={s.acts}>
                    <button className={s.link} onClick={() => setEditing({ id: n.id })}>수정</button>
                    <button className={s.link} onClick={() => setRemoving(n)}>삭제</button>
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

      <EditModal editing={editing} onClose={() => setEditing(null)} onDone={setToast} />
      <DeleteModal notice={removing} onClose={() => setRemoving(null)} onDone={() => setToast('공지를 지웠어요')} />
      <Toast open={!!toast} title={toast ?? ''} onClose={() => setToast(null)} />
    </>
  )
}

/** 작성 · 수정. 고칠 때는 지금 내용을 받아 채운다 */
function EditModal({ editing, onClose, onDone }: { editing: Editing | null; onClose: () => void; onDone: (message: string) => void }) {
  const noticeId = editing?.id ? toDtoId(editing.id) : null
  const q = useAdminNotice(noticeId)
  // 저장 전 취소 (00 공통 6 · 18): 취소 버튼뿐 아니라 × · 배경 · ESC 로 닫을 때도 바꾼 것이 있으면 한 번 더 묻는다.
  // 묻는 중의 × · 배경 · ESC 는 내용을 둔 채 물음만 닫는다
  const dirty = useRef(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  // 바꾼 것이 있는데 다른 화면으로 가면(브라우저 뒤로 가기 등) 같은 물음을 띄운다. 버리기로 하면 그때 이동한다
  const blocker = useBlocker(() => dirty.current)
  const leaving = blocker.state === 'blocked'
  const close = () => { dirty.current = false; setConfirmDiscard(false); onClose() }
  const keepWriting = () => { setConfirmDiscard(false); blocker.reset?.() }
  const discard = () => { close(); blocker.proceed?.() }
  const requestClose = () => {
    if (confirmDiscard || leaving) keepWriting()
    else if (dirty.current) setConfirmDiscard(true)
    else close()
  }
  const form = { onClose: close, onDone, onRequestClose: requestClose, onDirty: (d: boolean) => { dirty.current = d }, confirmDiscard: confirmDiscard || leaving, onKeepWriting: keepWriting, onDiscard: discard }
  return (
    <Modal open={!!editing} onClose={requestClose} width={620} labelledBy="notice-edit-title">
      {editing && (
        noticeId === null ? <NoticeForm key="new" noticeId={null} initial={EMPTY} {...form} />
          : q.isPending ? <div className={s.form}><SkeletonRows count={3} avatar={false} label="공지를 불러오는 중" /></div>
          : q.isError ? (
            <div className={s.form}>
              <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isRefetching} />
              <div className={s.formActions}><button type="button" className={s.ghost} onClick={close}>닫기</button></div>
            </div>
          )
          : <NoticeForm key={noticeId} noticeId={noticeId} initial={toDraft(q.data)} {...form} />
      )}
    </Modal>
  )
}
const toDraft = (d: NoticeDetailDto): Draft => ({ category: d.category, title: d.title, content: d.content })

function NoticeForm({ noticeId, initial, onClose, onDone, onRequestClose, onDirty, confirmDiscard, onKeepWriting, onDiscard }: {
  noticeId: number | null; initial: Draft; onClose: () => void; onDone: (message: string) => void
  /** 닫아 달라는 요청. 바꾼 것이 있으면 창이 한 번 더 묻는다 */
  onRequestClose: () => void; onDirty: (dirty: boolean) => void; confirmDiscard: boolean; onKeepWriting: () => void
  /** 쓰던 내용을 버리고 닫는다. 막아 둔 이동이 있으면 이어서 간다 */
  onDiscard: () => void
}) {
  const save = useSaveNotice()
  const [draft, setDraft] = useState(initial)
  const [err, setErr] = useState<string | null>(null)
  const isDirty = (d: Draft) => d.category !== initial.category || d.title !== initial.title || d.content !== initial.content
  const dirty = isDirty(draft)
  const ready = !!draft.title.trim() && !!draft.content.trim()
  const patch = (next: Partial<Draft>) => { const d = { ...draft, ...next }; setDraft(d); onDirty(isDirty(d)); setErr(null) }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!ready || save.isPending) return
    save.mutate({ noticeId, req: { category: draft.category, title: draft.title.trim(), content: draft.content.trim() } }, {
      onSuccess: () => { onDone(noticeId === null ? '공지를 올렸어요' : '공지를 고쳤어요'); onClose() },
      onError: (x) => setErr(fieldErrorText(x, 'title') ?? fieldErrorText(x, 'content') ?? fieldErrorText(x, 'category') ?? errorText(x, ADMIN_ERRORS)),
    })
  }
  return (
    <form className={s.form} onSubmit={submit}>
      <h3 id="notice-edit-title" className="display">{noticeId === null ? '공지 쓰기' : '공지 고치기'}</h3>
      <label>분류
        <select value={draft.category} onChange={(e) => patch({ category: e.target.value as NoticeCategory })}>
          {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </label>
      <label>제목 ({RULES.noticeTitle.max}자까지)
        <input value={draft.title} maxLength={RULES.noticeTitle.max} onChange={(e) => patch({ title: e.target.value })} />
      </label>
      <label>본문 ({RULES.noticeContent.max.toLocaleString()}자까지)
        <textarea value={draft.content} rows={10} maxLength={RULES.noticeContent.max} onChange={(e) => patch({ content: e.target.value })} />
      </label>
      <p className={s.caption}>
        {noticeId === null
          ? '서비스 버전이 바뀐 소식은 “업데이트” 분류로 올려요. 올리면 모든 사용자에게 공지 알림이 가요.'
          : '고쳐도 올린 날짜는 바뀌지 않고, 알림도 다시 가지 않아요.'}
      </p>
      {err && <p className={s.formError} role="alert">{err}</p>}
      {confirmDiscard ? (
        // key: 두 줄의 버튼을 React가 재사용하면 "계속 쓰기"를 누른 클릭이 submit 버튼의 클릭이 되어 저장된다
        <div key="discard" className={s.formActions} role="alertdialog" aria-label="쓰던 내용 버리기">
          <span className={s.caption}>쓰던 내용이 사라져요. 닫을까요?</span>
          <button type="button" className={s.ghost} onClick={onKeepWriting}>계속 쓰기</button>
          <button type="button" className={s.primary} onClick={onDiscard}>닫기</button>
        </div>
      ) : (
        <div key="actions" className={s.formActions}>
          <button type="button" className={s.ghost} onClick={onRequestClose}>취소</button>
          <button type="submit" className={s.primary} disabled={!ready || save.isPending || (noticeId !== null && !dirty)}>{noticeId === null ? '올리기' : '저장'}</button>
        </div>
      )}
    </form>
  )
}

/** 삭제 확인 (00 공통 17) */
function DeleteModal({ notice, onClose, onDone }: { notice: NoticeRowVM | null; onClose: () => void; onDone: () => void }) {
  const remove = useDeleteNotice()
  const [err, setErr] = useState<string | null>(null)
  const close = () => { setErr(null); onClose() }
  return (
    <Modal open={!!notice} onClose={close} width={420} labelledBy="notice-delete-title">
      {notice && (
        <div className={s.form}>
          <h3 id="notice-delete-title" className="display">공지를 지울까요?</h3>
          <p className={s.caption}>“{notice.title}”</p>
          <p className={s.caption}>지우면 공지사항 목록에서 사라지고, 공지 알림을 눌러도 안내 화면이 보여요. 되돌릴 수 없어요.</p>
          {err && <p className={s.formError} role="alert">{err}</p>}
          <div className={s.formActions}>
            <button type="button" className={s.ghost} onClick={close}>취소</button>
            <button type="button" className={s.primary} disabled={remove.isPending} onClick={() => remove.mutate(toDtoId(notice.id), {
              onSuccess: () => { onDone(); close() },
              onError: (x) => setErr(errorText(x, ADMIN_ERRORS)),
            })}>삭제</button>
          </div>
        </div>
      )}
    </Modal>
  )
}
