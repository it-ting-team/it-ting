import { useState, type FormEvent } from 'react'
import Modal from '../../components/Modal'
import { ErrorState, SkeletonRows } from '../../components/AsyncState'
import { Toast } from '../../components/Feedback'
import { ADMIN_ERRORS, useAdminInterestCategories, useAdminIntroQuestions, useSaveIntroQuestion } from '../../api/admin'
import { errorText, fieldErrorText } from '../../api/common'
import type { InterestCategoryDto, IntroQuestionDto, IntroQuestionType } from '../../api/onboarding'
import { RULES } from '../../lib/validation'
import { DiscardActions, useDiscardGuard, type DiscardGuard } from './discardGuard'
import s from './Admin.module.css'

const TYPE_KO: Record<IntroQuestionType, string> = { INTEREST: '관심사', TMI: 'TMI' }
type Filter = 'ALL' | IntroQuestionType
const FILTERS: { id: Filter; label: string }[] = [{ id: 'ALL', label: '전체' }, { id: 'TMI', label: 'TMI' }, { id: 'INTEREST', label: '관심사' }]
type Draft = { type: IntroQuestionType; interestCategoryId: number | null; content: string }
/** id 가 null 이면 새 질문 */
type Editing = { id: number | null; draft: Draft }

/**
 * 관리자 – 자기소개 질문 (명세 11 기능 목록 2 ~ 4): 필터(전체 / TMI / 관심사), 목록(질문 · 종류 · 연결 대분류), 추가 · 수정.
 * - 목록은 사용자와 같은 GET /intro-questions 를 쓴다. 더하기 · 고치기만 관리자 API다
 * - 관심사 질문은 대분류가 꼭 있고 TMI 질문은 없다. 숨기거나 지우지 않는다
 * - 고쳐도 이미 그 질문에 답한 사람의 답은 그대로다
 */
export default function QuestionManage() {
  const q = useAdminIntroQuestions()
  const cats = useAdminInterestCategories()
  const [filter, setFilter] = useState<Filter>('ALL')
  const [editing, setEditing] = useState<Editing | null>(null)
  const [toast, setToast] = useState('')
  const list = q.data?.items ?? []
  const categories = cats.data?.items ?? []
  const nameOf = (id: number | null) => (id == null ? '—' : categories.find((c) => c.id === id)?.name ?? `대분류 ${id}`)
  const shown = list.filter((x) => filter === 'ALL' || x.type === filter)
  const interest = list.filter((x) => x.type === 'INTEREST').length
  const pct = list.length ? Math.round((interest / list.length) * 100) : 0
  const pending = q.isPending || cats.isPending
  const error = q.error ?? cats.error
  const toDraft = (x: IntroQuestionDto): Draft => ({ type: x.type, interestCategoryId: x.interestCategoryId, content: x.content })
  return (
    <>
      <div className={s.head}>
        <h2 className="display">자기소개 질문 관리</h2>
        <button className={s.primary} disabled={pending || !!error}
          onClick={() => setEditing({ id: null, draft: { type: 'INTEREST', interestCategoryId: categories[0]?.id ?? null, content: '' } })}>+ 질문 추가</button>
      </div>
      <div className={s.chips}>
        {FILTERS.map((f) => <button key={f.id} className={filter === f.id ? s.chipOn : s.chip} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>)}
        {!!list.length && <span className={s.ratio}>관심사 {pct}% · TMI {100 - pct}% (목표 60% : 40%)</span>}
      </div>
      {pending ? <SkeletonRows count={6} avatar={false} label="질문을 불러오는 중" />
        : error ? <ErrorState error={error} onRetry={() => { void q.refetch(); void cats.refetch() }} retrying={q.isRefetching || cats.isRefetching} />
        : (
          <table className={s.table}>
            <thead><tr><th>질문</th><th>종류</th><th>연결 대분류</th><th>작업</th></tr></thead>
            <tbody>
              {shown.map((x) => (
                <tr key={x.id}>
                  <td>{x.content}</td><td>{TYPE_KO[x.type]}</td><td>{nameOf(x.interestCategoryId)}</td>
                  <td className={s.acts}><button className={s.link} onClick={() => setEditing({ id: x.id, draft: toDraft(x) })}>수정</button></td>
                </tr>
              ))}
              {!shown.length && <tr><td colSpan={4}>질문이 없어요.</td></tr>}
            </tbody>
          </table>
        )}
      <p className={s.caption}>질문은 숨기거나 지울 수 없어요. 고쳐도 이미 답한 사람의 답은 그대로예요.</p>
      <EditModal editing={editing} categories={categories} onClose={() => setEditing(null)} onDone={setToast} />
      <Toast open={!!toast} title={toast} onClose={() => setToast('')} />
    </>
  )
}

function EditModal({ editing, categories, onClose, onDone }: { editing: Editing | null; categories: InterestCategoryDto[]; onClose: () => void; onDone: (message: string) => void }) {
  const guard = useDiscardGuard(onClose)
  return (
    <Modal open={!!editing} onClose={guard.requestClose} width={480} labelledBy="question-edit-title">
      {editing && <QuestionForm key={editing.id ?? 'new'} editing={editing} categories={categories} guard={guard} onDone={onDone} />}
    </Modal>
  )
}

function QuestionForm({ editing, categories, guard, onDone }: { editing: Editing; categories: InterestCategoryDto[]; guard: DiscardGuard; onDone: (message: string) => void }) {
  const save = useSaveIntroQuestion()
  const initial = editing.draft
  const [draft, setDraft] = useState(initial)
  const [err, setErr] = useState<string | null>(null)
  const isNew = editing.id === null
  /** 보낼 값: TMI 면 대분류를 뺀다 */
  const normalized = (d: Draft): Draft => ({ ...d, content: d.content.trim(), interestCategoryId: d.type === 'TMI' ? null : d.interestCategoryId })
  const isDirty = (d: Draft) => {
    const a = normalized(d), b = normalized(initial)
    return a.type !== b.type || a.interestCategoryId !== b.interestCategoryId || a.content !== b.content
  }
  const next = normalized(draft)
  const ready = !!next.content && (next.type === 'TMI' || next.interestCategoryId != null)
  const patch = (p: Partial<Draft>) => {
    const d = { ...draft, ...p }
    // 관심사 질문으로 바꾸면 대분류가 꼭 있어야 한다
    if (d.type === 'INTEREST' && d.interestCategoryId == null) d.interestCategoryId = categories[0]?.id ?? null
    setDraft(d); guard.setDirty(isDirty(d)); setErr(null)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!ready || save.isPending) return
    save.mutate({ introQuestionId: editing.id, req: next }, {
      onSuccess: () => { onDone(isNew ? '질문을 더했어요' : '질문을 고쳤어요'); guard.close() },
      onError: (x) => setErr(fieldErrorText(x, 'content') ?? fieldErrorText(x, 'interestCategoryId') ?? fieldErrorText(x, 'type') ?? errorText(x, ADMIN_ERRORS)),
    })
  }
  return (
    <form className={s.form} onSubmit={submit}>
      <h3 id="question-edit-title" className="display">{isNew ? '질문 추가' : '질문 수정'}</h3>
      <label>질문 문구 ({RULES.introQuestion.max}자까지)
        <input value={draft.content} maxLength={RULES.introQuestion.max} placeholder="예: 요즘 가장 자주 듣는 노래는?" onChange={(e) => patch({ content: e.target.value })} />
      </label>
      <label>종류
        <select value={draft.type} onChange={(e) => patch({ type: e.target.value as IntroQuestionType })}>
          <option value="INTEREST">관심사</option><option value="TMI">TMI</option>
        </select>
      </label>
      {draft.type === 'INTEREST' && (
        <label>연결할 관심사 대분류
          <select value={draft.interestCategoryId ?? ''} onChange={(e) => patch({ interestCategoryId: Number(e.target.value) })}>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      )}
      {err && <p className={s.formError} role="alert">{err}</p>}
      <DiscardActions guard={guard}>
        <button type="button" className={s.ghost} onClick={guard.requestClose}>취소</button>
        <button type="submit" className={s.primary} disabled={!ready || save.isPending || (!isNew && !isDirty(draft))}>{isNew ? '추가' : '저장'}</button>
      </DiscardActions>
    </form>
  )
}
