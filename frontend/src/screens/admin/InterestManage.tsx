import { useMemo, useState, type FormEvent } from 'react'
import Modal from '../../components/Modal'
import { ErrorState, SkeletonRows } from '../../components/AsyncState'
import { Toast } from '../../components/Feedback'
import { ADMIN_ERRORS, useAdminInterestCategories, useCreateInterest, useRenameInterest } from '../../api/admin'
import { errorText, fieldErrorText } from '../../api/common'
import type { InterestCategoryDto, InterestDto } from '../../api/onboarding'
import { SUB_WORDS, wordsOfSub } from '../../data/interestWords'
import { RULES } from '../../lib/validation'
import { DiscardActions, useDiscardGuard, type DiscardGuard } from './discardGuard'
import s from './Admin.module.css'

/** 그 코드의 가구 이름들 (앱에 들어 있는 3D 모델). 앱에 없는 코드면 null */
function furnitureOf(code: string): string | null {
  const sub = wordsOfSub(code)
  if (!sub) return null
  const names = [...new Set((sub.words.length ? sub.words : sub.fallback ? [sub.fallback] : []).map((w) => w.name))]
  return names.length ? names.join(', ') : null
}

type Editing = { kind: 'rename'; interest: InterestDto } | { kind: 'create' }

/**
 * 관리자 – 관심사 (명세 11 "관심사"): 대분류별 세부 관심사와 그 가구, 이름 고치기, 새 관심사.
 * - 목록은 사용자와 같은 GET /interest-categories 를 쓴다. 고치기 · 더하기만 관리자 API다
 * - 이름을 고쳐도 코드는 그대로라 고른 사람의 관심사 · 가구 · 무드가 변하지 않는다
 * - 새 관심사의 가구는 앱에 들어 있는 가구 가운데 아직 관심사에 붙지 않은 것에서 고른다 (그 가구의 코드를 보낸다)
 * - 숨기기 · 지우기 · 순서 바꾸기는 없다
 */
export default function InterestManage() {
  const q = useAdminInterestCategories()
  const [editing, setEditing] = useState<Editing | null>(null)
  const [toast, setToast] = useState('')
  const categories = useMemo(() => q.data?.items ?? [], [q.data])
  // 앱에 들어 있지만 아직 서버 관심사에 붙지 않은 가구
  const freeFurniture = useMemo(() => {
    const used = new Set(categories.flatMap((c) => c.interests.map((i) => i.code)))
    return SUB_WORDS.filter((w) => !used.has(w.subId)).map((w) => ({ code: w.subId, label: `${furnitureOf(w.subId) ?? w.tag} (${w.subId})` }))
  }, [categories])
  return (
    <>
      <div className={s.head}>
        <h2 className="display">관심사</h2>
        <button className={s.primary} disabled={!q.data} onClick={() => setEditing({ kind: 'create' })}>+ 관심사 추가</button>
      </div>
      <p className={s.caption}>이름을 고쳐도 그 관심사를 고른 사람의 관심사와 가구는 그대로예요. 숨기거나 지우거나 순서를 바꿀 수는 없어요.</p>
      {q.isPending ? <SkeletonRows count={6} avatar={false} label="관심사를 불러오는 중" />
        : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isRefetching} />
        : categories.map((c) => (
          <section key={c.id} className={s.genCard} aria-label={c.name}>
            <div className={s.genHead}><h3 className="display">{c.name}</h3><span className={s.badge}>{c.interests.length}개</span></div>
            <table className={s.table}>
              <thead><tr><th>이름</th><th>가구</th><th>코드</th><th>고른 사람</th><th>작업</th></tr></thead>
              <tbody>
                {c.interests.map((i) => (
                  <tr key={i.id}>
                    <td>{i.name}</td>
                    <td>{furnitureOf(i.code) ?? <span className={s.badgeWait}>앱에 가구 없음</span>}</td>
                    <td>{i.code}</td>
                    <td>{i.userCount.toLocaleString()}명</td>
                    <td className={s.acts}><button className={s.link} onClick={() => setEditing({ kind: 'rename', interest: i })}>이름 고치기</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      <EditModal editing={editing} categories={categories} freeFurniture={freeFurniture} onClose={() => setEditing(null)} onDone={setToast} />
      <Toast open={!!toast} title={toast} onClose={() => setToast('')} />
    </>
  )
}

type Furniture = { code: string; label: string }

function EditModal({ editing, categories, freeFurniture, onClose, onDone }: {
  editing: Editing | null; categories: InterestCategoryDto[]; freeFurniture: Furniture[]; onClose: () => void; onDone: (message: string) => void
}) {
  const guard = useDiscardGuard(onClose)
  return (
    <Modal open={!!editing} onClose={guard.requestClose} width={480} labelledBy="interest-edit-title">
      {editing?.kind === 'rename' && <RenameForm key={editing.interest.id} interest={editing.interest} guard={guard} onDone={onDone} />}
      {editing?.kind === 'create' && <CreateForm categories={categories} freeFurniture={freeFurniture} guard={guard} onDone={onDone} />}
    </Modal>
  )
}

function RenameForm({ interest, guard, onDone }: { interest: InterestDto; guard: DiscardGuard; onDone: (message: string) => void }) {
  const rename = useRenameInterest()
  const [name, setName] = useState(interest.name)
  const [err, setErr] = useState<string | null>(null)
  const trimmed = name.trim()
  const dirty = trimmed !== interest.name
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!trimmed || !dirty || rename.isPending) return
    rename.mutate({ interestId: interest.id, name: trimmed }, {
      onSuccess: () => { onDone('관심사 이름을 고쳤어요'); guard.close() },
      onError: (x) => setErr(fieldErrorText(x, 'name') ?? errorText(x, ADMIN_ERRORS)),
    })
  }
  return (
    <form className={s.form} onSubmit={submit}>
      <h3 id="interest-edit-title" className="display">관심사 이름 고치기</h3>
      <label>이름 ({RULES.interestName.max}자까지)
        <input value={name} maxLength={RULES.interestName.max} autoFocus
          onChange={(e) => { setName(e.target.value); guard.setDirty(e.target.value.trim() !== interest.name); setErr(null) }} />
      </label>
      <p className={s.caption}>가구: {furnitureOf(interest.code) ?? '앱에 가구 없음'} · 코드 {interest.code}. 가구와 코드는 바뀌지 않아요.</p>
      {err && <p className={s.formError} role="alert">{err}</p>}
      <DiscardActions guard={guard}>
        <button type="button" className={s.ghost} onClick={guard.requestClose}>취소</button>
        <button type="submit" className={s.primary} disabled={!trimmed || !dirty || rename.isPending}>저장</button>
      </DiscardActions>
    </form>
  )
}

function CreateForm({ categories, freeFurniture, guard, onDone }: {
  categories: InterestCategoryDto[]; freeFurniture: Furniture[]; guard: DiscardGuard; onDone: (message: string) => void
}) {
  const create = useCreateInterest()
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? 0)
  const [code, setCode] = useState(freeFurniture[0]?.code ?? '')
  const [name, setName] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const trimmed = name.trim()
  const ready = !!trimmed && !!code && !!categoryId
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!ready || create.isPending) return
    create.mutate({ interestCategoryId: Number(categoryId), code, name: trimmed }, {
      onSuccess: () => { onDone('관심사를 더했어요'); guard.close() },
      onError: (x) => setErr(fieldErrorText(x, 'name') ?? fieldErrorText(x, 'code') ?? fieldErrorText(x, 'interestCategoryId') ?? errorText(x, ADMIN_ERRORS)),
    })
  }
  return (
    <form className={s.form} onSubmit={submit}>
      <h3 id="interest-edit-title" className="display">관심사 추가</h3>
      {freeFurniture.length === 0 ? (
        <>
          <p className={s.caption}>아직 관심사에 붙지 않은 가구가 없어요. 새 가구는 앱 배포로 먼저 넣어요. 가구가 들어오면 여기에서 고를 수 있어요.</p>
          <div className={s.formActions}><button type="button" className={s.ghost} onClick={guard.close}>닫기</button></div>
        </>
      ) : (
        <>
          <label>대분류
            <select value={categoryId} onChange={(e) => { setCategoryId(Number(e.target.value)); guard.setDirty(true); setErr(null) }}>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label>이름 ({RULES.interestName.max}자까지)
            <input value={name} maxLength={RULES.interestName.max} onChange={(e) => { setName(e.target.value); guard.setDirty(true); setErr(null) }} />
          </label>
          <label>가구 (아직 관심사에 붙지 않은 것)
            <select value={code} onChange={(e) => { setCode(e.target.value); guard.setDirty(true); setErr(null) }}>
              {freeFurniture.map((f) => <option key={f.code} value={f.code}>{f.label}</option>)}
            </select>
          </label>
          <p className={s.caption}>그 대분류의 맨 뒤에 붙어요. 더한 뒤에는 숨기거나 지울 수 없어요.</p>
          {err && <p className={s.formError} role="alert">{err}</p>}
          <DiscardActions guard={guard}>
            <button type="button" className={s.ghost} onClick={guard.requestClose}>취소</button>
            <button type="submit" className={s.primary} disabled={!ready || create.isPending}>추가</button>
          </DiscardActions>
        </>
      )}
    </form>
  )
}
