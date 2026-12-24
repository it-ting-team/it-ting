import { useEffect, useRef, useState } from 'react'
import { useBlocker } from '@/lib/nav'
import Avatar from '../../components/Avatar'
import Dropdown from '../../components/Dropdown'
import Modal from '../../components/Modal'
import { ChevronLeft, CloseIcon, PlusIcon } from '../../components/Icons'
import { toneOf } from '../../data/mock'
import { MAX_PICK } from '../../data/interests'
import { keepLead, makeLead } from '../../data/leadInterest'
import { ANSWER_HINT, ANSWER_MAX, answerOk, questionOf, questionTag, type Question } from '../../data/questions'
import { MIN_PICK, NICK_MAX } from '../../data/myBurrow'
import { errorText, isApiError, toastApiError } from '../../api'
import { useCampuses } from '../../api/common'
import { useCheckNickname, useInterestCatalog, useIntroQuestions, withCurrentNames } from '../../api/onboarding'
import { useUploadImage } from '../../api/community'
import { BURROW_ERRORS, campusFloorIdOf, filledProjects, projectDraftsOf, toProfileUpdate, useUpdateProfile, type MyBurrowVM, type ProfileDraft } from '../../api/burrow'
import QuestionList from '../onboarding/QuestionList'
import InterestPickPage from './InterestPickPage'
import ProjectLinksEdit, { blankProject, projectsValid } from './ProjectLinksEdit'
import UnsavedDialog from './UnsavedDialog'
import s from './Burrow.module.css'
import m from './MyBurrow.module.css'

// 자기소개 최대 150자 (lib/validation.ts)
export { INTRO_MAX } from '../../lib/validation'
import { INTRO_MAX, clampText, lengthOf, nicknameCharsMessage } from '../../lib/validation'

/** 내 땅굴 값 → 수정 화면 값 */
const draftOf = (b: MyBurrowVM): ProfileDraft => ({
  nickname: b.nickname, intro: b.intro, campus: b.campus, floor: b.floor, interests: [...b.interests], savedInterestIds: { ...b.interestIds },
  qna: b.answers.map((a) => ({ qid: a.questionId, a: a.answer })),
  photoId: b.profileImageId, photoUrl: b.owner.photo ?? null,
  projects: projectDraftsOf(b.projects),
})
/** 바뀐 것이 있는지 볼 때의 모양: "추가"만 누르고 아무것도 적지 않은 새 프로젝트 줄은 없는 것으로 본다 */
const comparable = (x: ProfileDraft) => JSON.stringify({ ...x, projects: filledProjects(x.projects) })

/** 닉네임 칸 상태: 확인 안 함 · 확인 중 · 쓸 수 있음 · 오류 문구 */
type NickState = { kind: 'idle' } | { kind: 'checking' } | { kind: 'ok' } | { kind: 'bad'; text: string }

/**
 * 땅굴 – 내 정보 수정 (명세 04, 2026-11-22 API v1 맞춤). 오른쪽 내 정보 카드가 이 패널로 바뀜 (팝업 아님)
 * 0 프로필 사진 (KAN-113): 사진을 고르면 바로 올리고(POST /images) 미리 보여 준다. "저장하기"를 눌러야 프로필에 반영된다. "사진 지우기"는 두더지로 되돌린다
 * 1 닉네임: 온보딩 1과 같은 규칙(필수, 최대 12자). 바꾸면 잠깐 뒤 POST /nicknames/check → 겹치면 오류 문구, 저장 못 함
 * 2 기수 · 캠퍼스 · 층: 캠퍼스 · 층은 GET /campuses 목록에서. 캠퍼스를 바꾸면 층을 다시 고름. 기수는 SSAFY 인증 값이라 보여주기만. 반은 받지 않음
 * 5 자기소개: 최대 150자, 선택. 화면 순서는 Figma 1230:13568 에 맞춰 기수 · 캠퍼스 · 층 바로 아래, 관심사 위
 * 3 관심사: 3개 이상 최대 10개. ×로 빼고, "관심사 고르기"(GET /interest-categories)로 전체 분야에서 다시 고름
 * 4 질문 · 답변: 질문 옆 ↻ → 온보딩 3과 같은 질문 목록(GET /intro-questions)에서 다시 고름(그 자리 답변은 비워짐). 답변 1~50자
 * 4-1 관통 프로젝트 (KAN-168): 링크(제목 · 한 줄 소개 · 주소)를 추가 · 수정 · 삭제하고 ↑ ↓ 로 순서를 바꿈. 자리는 관심사와 질문 · 답변 사이 → ProjectLinksEdit
 * 6 취소 / 저장하기: PATCH /me/profile 에 다섯 값 모두 → 응답(바뀐 내 땅굴)으로 카드를 바로 바꿈. 바꾼 게 있는데 취소 · 뒤로 → 00 공통 18
 * 7 패널 · 스크롤: 가운데만 스크롤, 제목줄과 취소/저장하기는 고정
 * (두더지는 꾸미기 모드 · 두더지 탭에서 바꿈 — 명세 04 "서로 맞지 않아 보인 곳" 첫째 줄)
 */
export default function MyInfoEdit({ initial, focusIntro, focusProjects, onCancel, onSaved, onDirtyChange }: {
  initial: MyBurrowVM
  /** 바꾼 것이 있는지 (내 땅굴이 꾸미기로 넘어가기 전에 저장 전 확인을 띄우려고, 00 공통 18) */
  onDirtyChange?: (dirty: boolean) => void
  focusIntro?: boolean
  /** 내 땅굴의 빈 "관통 프로젝트" 칸에서 [추가]로 들어옴: 새 프로젝트 줄을 펼쳐 제목 칸에 초점 */
  focusProjects?: boolean
  onCancel: () => void
  /** 저장 끝 (moved = 캠퍼스-층이 바뀌어 입구가 옮겨짐) */
  onSaved: (b: MyBurrowVM, moved: boolean) => void
}) {
  const [start] = useState(() => draftOf(initial))
  const [newProject] = useState(() => (focusProjects ? blankProject() : null))
  const [d, setD] = useState<ProfileDraft>(() => (newProject ? { ...start, projects: [...(start.projects ?? []), newProject] } : start))
  const [picking, setPicking] = useState(false)
  const [qSlot, setQSlot] = useState<number | null>(null)
  const [focusQ, setFocusQ] = useState<number | null>(null)
  const [ask, setAsk] = useState(false)
  const [nickState, setNickState] = useState<NickState>({ kind: 'idle' })
  const introRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const upload = useUploadImage()
  const pickPhoto = (file: File | undefined) => {
    if (!file || upload.isPending) return
    upload.mutate(file, {
      onSuccess: (img) => set({ photoId: img.id, photoUrl: img.url }),
      onError: (e) => toastApiError(e, '사진을 올리지 못했어요'),
    })
  }
  const set = (p: Partial<ProfileDraft>) => setD((x) => ({ ...x, ...p }))

  const campuses = useCampuses()
  const catalog = useInterestCatalog()
  const questions = useIntroQuestions()
  const save = useUpdateProfile()
  const check = useCheckNickname()

  const nick = d.nickname.trim()
  const nickChanged = nick !== start.nickname.trim()
  // 닉네임을 바꾸면 잠깐 기다렸다가 확인 (명세 04 "닉네임을 바꿨을 때 POST /nicknames/check")
  const checkMut = check.mutate
  useEffect(() => {
    if (!nick || !nickChanged || nicknameCharsMessage(nick)) { setNickState({ kind: 'idle' }); return }
    setNickState({ kind: 'checking' })
    let alive = true
    const t = setTimeout(() => checkMut(nick, {
      onSuccess: () => { if (alive) setNickState({ kind: 'ok' }) },
      onError: (e) => { if (alive) setNickState(isApiError(e) && (e.code === 'NICKNAME_DUPLICATED' || e.code === 'INVALID_INPUT') ? { kind: 'bad', text: errorText(e, BURROW_ERRORS) } : { kind: 'idle' }) },
    }), 450)
    return () => { alive = false; clearTimeout(t) }
  }, [nick, nickChanged, checkMut])

  const charMsg = nicknameCharsMessage(nick)
  const nickMsg = !nick ? { bad: true, text: '닉네임을 입력해 주세요' }
    : charMsg ? { bad: true, text: charMsg }
    : nickState.kind === 'bad' ? { bad: true, text: nickState.text }
      : nickState.kind === 'checking' ? { bad: false, text: '확인하는 중…' }
        : nickState.kind === 'ok' ? { bad: false, text: '✓ 사용할 수 있는 닉네임이에요' } : null
  const campusList = campuses.data ?? []
  const floors = campusList.find((c) => c.name === d.campus)?.floors.map((f) => f.floor) ?? (d.campus === start.campus ? [start.floor] : [])
  const moved = d.campus !== start.campus || d.floor !== start.floor
  const qOk = d.qna.length === 3 && d.qna.every((x) => answerOk(x.a))
  const valid = !!nick && !charMsg && nickState.kind !== 'bad' && nickState.kind !== 'checking' && floors.includes(d.floor)
    && d.interests.length >= MIN_PICK && d.interests.length <= MAX_PICK && qOk && lengthOf(d.intro) <= INTRO_MAX && !upload.isPending && projectsValid(d.projects)
  const ready = !!catalog.data && !!campuses.data
  const dirty = comparable(d) !== comparable(start)
  const leave = () => (dirty ? setAsk(true) : onCancel())
  useEffect(() => { onDirtyChange?.(dirty) }, [dirty, onDirtyChange])
  // 바꾼 것이 있는데 다른 화면으로 가면(상단 메뉴 · 뒤로 가기 등) 저장 전 확인 (00 공통 18, 모임 · 글쓰기 양식과 같은 방식)
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange])

  // 질문: 받은 목록에서 찾고, 아직 못 받았으면 내 땅굴 응답의 문구로
  const qList = questions.data ?? []
  const qOf = (qid: string, i: number): Question | undefined =>
    questionOf(qid, qList) ?? (qid === initial.answers[i]?.questionId ? { id: qid, text: initial.answers[i].question, kind: 'tmi', ex: '' } : undefined)

  const submit = () => {
    if (!catalog.data) return
    const cf = campusFloorIdOf(campuses.data, d.campus, d.floor)
    if (!cf) { toastApiError(null, '캠퍼스 · 층을 다시 골라 주세요'); return }
    let body
    try { body = toProfileUpdate({ ...d, nickname: nick }, catalog.data, cf) } catch { toastApiError(null, '관심사를 다시 골라 주세요'); return }
    save.mutate(body, {
      onSuccess: (b) => onSaved(b, moved),
      onError: (e) => {
        if (isApiError(e) && e.code === 'NICKNAME_DUPLICATED') { setNickState({ kind: 'bad', text: errorText(e, BURROW_ERRORS) }); return }
        toastApiError(e, '저장하지 못했어요', BURROW_ERRORS)
      },
    })
  }

  return (
    <>
      <aside className={`${s.panel} ${m.editPanel}`} aria-label="내 정보 수정">
        <div className={m.editHead}>
          <h2 className="display"><button className={s.backBtn} onClick={leave} aria-label="뒤로"><ChevronLeft size={20} /></button>내 정보 수정</h2>
        </div>
        <div className={m.editScroll}>
          <div className={s.profile}>
            <Avatar size={64} circle src={d.photoUrl} label={d.photoUrl ? '프로필 사진' : undefined} />
            <div>
              <p className={s.aff}>SSAFY {initial.gen ?? ''}기 · {d.campus} · {d.floor ? `${d.floor}층` : '층 선택'}</p>
              <p style={{ display: 'flex', gap: 12, marginTop: 6, fontSize: 13 }}>
                <button type="button" className="link-accent" onClick={() => fileRef.current?.click()} disabled={upload.isPending}>
                  {upload.isPending ? '올리는 중…' : d.photoUrl ? '사진 바꾸기' : '사진 올리기'}
                </button>
                {d.photoUrl && !upload.isPending && <button type="button" className="link-accent" onClick={() => set({ photoId: null, photoUrl: null })}>사진 지우기</button>}
              </p>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label="프로필 사진 고르기"
                onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = '' }} />
            </div>
          </div>

          <div className={m.field}>
            <label htmlFor="edit-nick">닉네임 <span>{d.nickname.length} / {NICK_MAX}</span></label>
            <input id="edit-nick" value={d.nickname} maxLength={NICK_MAX} aria-invalid={nickMsg?.bad} onChange={(e) => set({ nickname: e.target.value })} autoComplete="off" />
            {nickMsg && <small className={nickMsg.bad ? m.msgBad : m.msgOk} role={nickMsg.bad ? 'alert' : undefined}>{nickMsg.text}</small>}
          </div>

          <div className={m.field}>
            <div className={m.affRow}>
              <label>기수<input value={`${initial.gen ?? ''}기`} readOnly aria-readonly title="기수는 SSAFY 인증 값이라 바꿀 수 없어요" /></label>
              {/* 캠퍼스 · 층: 브라우저 기본 select 대신 공용 드롭다운 (KAN-134). 캠퍼스를 바꾸면 층을 비워 다시 고르게 함 */}
              <div className={m.affPick}>
                <span id="edit-campus-label">캠퍼스</span>
                <Dropdown variant="field" label="캠퍼스" labelId="edit-campus-label" value={d.campus} disabled={!campuses.data}
                  options={[...(campusList.some((c) => c.name === d.campus) ? [] : [{ value: d.campus, label: d.campus }]), ...campusList.map((c) => ({ value: c.name, label: c.name }))]}
                  onChange={(v) => set({ campus: v, floor: 0 })} />
              </div>
              <div className={m.affPick}>
                <span id="edit-floor-label">층</span>
                <Dropdown variant="field" label="층" labelId="edit-floor-label" value={floors.includes(d.floor) ? d.floor : null} placeholder="층 선택" disabled={!campuses.data}
                  invalid={!floors.includes(d.floor)} options={floors.map((f) => ({ value: f, label: `${f}층` }))}
                  onChange={(v) => set({ floor: v })} />
              </div>
            </div>
            {!floors.includes(d.floor) && <small className={m.msgBad}>캠퍼스를 바꿨어요. 층을 다시 골라 주세요</small>}
            {moved && floors.includes(d.floor) && (
              <small className={m.msgInfo}>저장하면 이번 학기 들판에서 내 땅굴 입구가 {d.campus}-{d.floor}층으로 옮겨져요. 단골 · 방명록 · 대화는 그대로예요.</small>
            )}
          </div>

          <div className={m.field}>
            <label htmlFor="edit-intro">자기소개 <span>{lengthOf(d.intro)} / {INTRO_MAX}</span></label>
            <textarea id="edit-intro" ref={introRef} autoFocus={focusIntro} className={m.introArea} value={d.intro} onChange={(e) => set({ intro: clampText(e.target.value, INTRO_MAX) })} placeholder="나를 소개하는 말을 적어 주세요. (선택)" />
          </div>

          <div className={m.field}>
            <span className={m.label}>관심사 <span className={d.interests.length >= MAX_PICK ? m.limitOn : undefined}>{d.interests.length} / {MAX_PICK} · 최대 {MAX_PICK}개</span></span>
            <div className={m.editChips}>
              {/* 칩마다 별(대표 관심사) + ×(빼기). 맨 앞 칩이 대표(★ 대표), 빈 별을 누르면 그 관심사를 맨 앞으로. 무드는 저장해야 바뀜 (hotfix-v1 7) */}
              {d.interests.map((t, i) => (
                <span key={t} className={`${m.editChip} ${i === 0 ? m.editChipLead : ''}`} style={{ background: `var(--tone-${toneOf(t)}-bg)`, color: `var(--tone-${toneOf(t)}-fg)` }}>
                  {i === 0
                    ? <span className={m.leadStar} aria-hidden>★</span>
                    : <button type="button" className={m.leadStar} onClick={() => set({ interests: makeLead(d.interests, t) })} aria-label={`${t}을(를) 대표 관심사로`} title="대표 관심사로">☆</button>}
                  {t}
                  {i === 0 && <span className={m.leadTag}>대표</span>}
                  <button type="button" className={m.chipX} onClick={() => set({ interests: d.interests.filter((x) => x !== t) })} aria-label={`${t} 빼기`}>
                    <CloseIcon size={11} />
                  </button>
                </span>
              ))}
            </div>
            <button className={s.dashedBtn} onClick={() => {
              // 관리자가 이름을 고친 관심사는 지금 이름으로 맞춘 뒤에 연다 (옛 이름으로는 고르기 화면이 안 고른 것으로 본다)
              if (catalog.data) set(withCurrentNames(d.interests, d.savedInterestIds, catalog.data))
              setPicking(true)
            }} disabled={!catalog.data}><PlusIcon size={14} /> 관심사 고르기</button>
            {d.interests.length < MIN_PICK && <small className={m.msgBad}>관심사는 {MIN_PICK}개 이상 골라 주세요</small>}
            <small className={m.note}>관심사를 바꾸면 땅굴 가구도 함께 바뀌어요. 별(☆)을 눌러 대표 관심사를 고르면 저장할 때 땅굴 무드가 바뀌어요.</small>
          </div>

          <div className={m.field}>
            <span className={m.label}>관통 프로젝트 <span>링크를 올리면 방노트에 보여요</span></span>
            <ProjectLinksEdit value={d.projects ?? []} onChange={(projects) => set({ projects })} initialOpenKey={newProject?.key} />
          </div>

          <div className={m.field}>
            <span className={m.label}>질문 · 답변 <span>질문은 몇 번이든 바꿀 수 있어요</span></span>
            {d.qna.map((x, i) => {
              const q = qOf(x.qid, i)
              return (
                <div key={i} className={m.qaItem}>
                  <div className={m.qaQ}>
                    <Avatar size={24} empty />
                    <p><small>{q ? questionTag(q) : ''}</small>{q?.text}</p>
                    <button onClick={() => setQSlot(i)} disabled={!questions.data} aria-label={`Q${i + 1} 질문 바꾸기`} title="질문 바꾸기">↻</button>
                  </div>
                  <textarea className={m.qaA} value={x.a} placeholder={ANSWER_HINT} aria-label={`Q${i + 1} 답변`}
                    onFocus={() => setFocusQ(i)} onBlur={() => setFocusQ(null)}
                    onChange={(e) => set({ qna: d.qna.map((y, j) => (j === i ? { ...y, a: clampText(e.target.value, ANSWER_MAX) } : y)) })} />
                  {focusQ === i && <span className={m.qaCount}>{lengthOf(x.a)} / {ANSWER_MAX}</span>}
                  {!x.a.trim() && focusQ !== i && <small className={m.msgBad}>답변을 적어 주세요</small>}
                </div>
              )
            })}
          </div>
        </div>

        <div className={m.editActions}>
          <button className="btn btn-line" onClick={leave}>취소</button>
          <button className="btn btn-cta" disabled={!valid || !ready || save.isPending} aria-busy={save.isPending} onClick={submit}>{save.isPending ? '저장하는 중…' : '저장하기'}</button>
        </div>
      </aside>

      {picking && catalog.data && (
        <InterestPickPage categories={catalog.data.categories} initial={d.interests} onCancel={() => setPicking(false)} onDone={(list) => {
          // 전부터 골라 둔 것만 원래 id 를 지킨다. 새로 고른 이름은 지금 목록의 관심사다
          const kept = new Set(d.interests)
          const saved = d.savedInterestIds ?? {}
          set({ interests: keepLead(d.interests, list), savedInterestIds: Object.fromEntries(list.filter((n) => kept.has(n) && Object.hasOwn(saved, n)).map((n) => [n, saved[n]])) })
          setPicking(false)
        }} />
      )}

      <Modal open={qSlot !== null} onClose={() => setQSlot(null)} width={560} labelledBy="q-swap-title">
        <div className={m.qModal}>
          <h2 id="q-swap-title" className="display">Q{(qSlot ?? 0) + 1} 질문 바꾸기</h2>
          <p>새 질문을 고르면 내 정보 수정으로 돌아가고, 그 자리 답변은 비워져요.</p>
          {qSlot !== null && (
            <QuestionList questions={qList} compact picks={d.interests} max={1} selected={d.qna.map((y) => y.qid)}
              onToggle={(q) => {
                if (q.id !== d.qna[qSlot].qid && !d.qna.some((y) => y.qid === q.id)) set({ qna: d.qna.map((y, j) => (j === qSlot ? { qid: q.id, a: '' } : y)) })
                setQSlot(null)
              }}
              note="다른 칸에서 이미 고른 질문은 고를 수 없어요." />
          )}
        </div>
      </Modal>

      <UnsavedDialog open={ask} onStay={() => setAsk(false)} onLeave={() => { setAsk(false); onCancel() }} />
      <UnsavedDialog open={blocker.state === 'blocked'} onStay={() => blocker.reset?.()} onLeave={() => blocker.proceed?.()} />
    </>
  )
}
