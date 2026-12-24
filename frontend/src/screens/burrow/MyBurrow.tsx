import { useEffect, useMemo, useRef, useState } from 'react'
import { affiliationOf } from '../../api/common/mappers'
import { useSearchParams } from '@/lib/nav'
import RoomView from '../../components/RoomView'
import RoomModeToggle from '../../components/RoomModeToggle'
import SceneButton from '../../components/SceneButton'
import { ChipList } from '../../components/InterestChip'
import Avatar from '../../components/Avatar'
import { TOAST, Toast, type ToastSpec } from '../../components/Feedback'
import { QueryGate, SkeletonLines } from '../../components/AsyncState'
import { PenIcon } from '../../components/Icons'
import { ME_ID } from '../../data/mock'
import { pickedRoom, roomLookOf } from '../../data/roomLook'
import { useQueryClient } from '@tanstack/react-query'
import { toastApiError } from '../../api'
import { sessionGeneration } from '../../api/queryClient'
import {
  BURROW_ERRORS, burrowKeys, useDeleteGuestbookEntry, useGuestbookEntries, useMyBurrow, useTodayVisitors, useUpdateMole, useUpdateWallpaper, type MyBurrowVM,
} from '../../api/burrow'
import { useReport } from '../../api/community'
import { useInterestCountsForRoom } from '../../api/onboarding'
import GuestbookModal, { type GuestbookReportDone } from './GuestbookModal'
import UnsavedDialog from './UnsavedDialog'
import MyInfoEdit, { INTRO_MAX } from './MyInfoEdit'
import { lengthOf } from '../../lib/validation'
import DecorPanel from './DecorPanel'
import BurrowTour from './BurrowTour'
import { NoteReopenButton } from './RoomNote'
import { ProjectLinks } from './ProjectLinks'
import { useMailboxLight } from './useMailboxLight'
import { DECOR_HINT_MS, markTourSeen, shouldShowTour } from '../../lib/burrowTour'
import { useGpuPopupOpen } from '../../lib/gpuNotice'
import s from './Burrow.module.css'
import m from './MyBurrow.module.css'

type Mode = 'info' | 'edit' | 'decor'
/** 관심사 이펙트: 내 땅굴 (나와 같은 관심사는 없음). 같은 객체를 써서 장면을 다시 만들지 않게 */
const MY_FX = {}

/**
 * 땅굴 메인 – 내 땅굴 (명세 04, 2026-11-22 API v1 맞춤). 값은 모두 GET /me/burrow (api/burrow useMyBurrow)
 * 1 "땅굴 꾸미기" → 꾸미기 모드(두더지 · 벽지 탭, KAN-161. 가구 탭은 2026-11-23 다시 뺌). 마우스를 올리면 아래에 안내 말풍선(닫기 버튼 없음, 벗어나면 사라짐)
 * 2 상태 배지 "단골 N명" (regularCount, 숫자만) · "방문자수 N명" (GET /me/burrow/today-visitors, 누르면 "방문자수는 매일 초기화됩니다", KAN-141)
 * 3 땅굴을 화면 전체에. 가구 · 색은 API 없이 관심사로 정함 (가구는 세부 관심사마다 정해진 하나 = 맨 앞 단어, 색은 대표 관심사의 대분류).
 *   벽지는 꾸미기 모드에서 직접 고른 값(GET /me/burrow 의 wallpaper)이 있으면 그 벽지, 없으면 대표 관심사의 대분류 (KAN-161). 가구를 누르면 관심사 이름 말풍선
 * 4 내 정보 카드: 닉네임, 캠퍼스 · 기수 · 층, 자기소개, 관심사 태그 / 7 관심사 아래 질문 3개와 답변(펼친 채로)
 * 5 연필 → 내 정보 수정 (카드가 수정 패널로, PATCH /me/profile) / 6 자기소개가 없으면 안내 + "자기소개 쓰기" → 내 정보 수정
 * 8 우체통(방명록): 안 읽은 새 방명록 알림(GUESTBOOK_ENTRY_CREATED)이 있을 때만 깃발 · 편지 · 빛 (KAN-122, useMailboxLight).
 *   방에 있는 동안 새 글 알림이 오면 바로 켜짐. 방명록 전체 보기를 열면 그 알림들을 읽음으로 하고, 닫으면 깃발이 내려가며 꺼짐. 누르면 방명록 전체 보기
 *   (GET /burrows/{burrowId}/guestbook-entries 5개씩 페이지, DELETE /guestbook-entries/{id}, 신고 POST /reports GUESTBOOK). 내 땅굴에선 글을 못 씀
 * 9 "접기 ›" → 카드가 접혀 땅굴이 넓게, 접힌 동안 "방노트" 버튼으로 다시 펼침
 * 10 처음 들어왔을 때 둘러보기 (KAN-115, BurrowTour · lib/burrowTour.ts): 방이 자리 잡고 그래픽 가속 팝업이 닫힌 뒤 한 번만(이 브라우저, 사용자별). 끝나면 꾸미기 안내 말풍선을 4초
 * 데모용 쿼리: ?panel=closed, ?modal=guestbook, ?mode=edit, ?mode=decor, ?intro=0(자기소개 빈 상태), ?tour=1(둘러보기 다시 보기). 빈 방명록 · 실패는 ?api=empty · ?api=fail
 */
export default function MyBurrow() {
  const q = useMyBurrow()
  return (
    <QueryGate q={q} skeleton={
      <main className={s.page}><div role="status" aria-busy="true" aria-label="내 땅굴을 불러오는 중" style={{ padding: 32, maxWidth: 420 }}><SkeletonLines lines={5} /></div></main>
    }>
      {(b) => <MyBurrowView b={b} />}
    </QueryGate>
  )
}

function MyBurrowView({ b }: { b: MyBurrowVM }) {
  const visitors = useTodayVisitors() // 방문자수 배지 (KAN-141)
  const [visitHint, setVisitHint] = useState(false) // 방문자수를 누르면 "매일 초기화" 안내
  const [params, setParams] = useSearchParams()
  const [panelOpen, setPanelOpen] = useState(params.get('panel') !== 'closed')
  const [mode, setMode] = useState<Mode>(() => (params.get('mode') === 'edit' ? 'edit' : params.get('mode') === 'decor' ? 'decor' : 'info'))
  const intro = params.get('intro') === '0' ? '' : b.intro
  const [wornDraft, setWornDraft] = useState<string[]>(b.worn)
  // 꾸미는 중인 벽지 (앱 id, null = "자동"). 저장하기 전에도 방에 바로 보임
  const [wallDraft, setWallDraft] = useState<string | null>(b.wallpaperId)
  const [hintOn, setHintOn] = useState(params.get('hint') === '1')
  const [focusIntro, setFocusIntro] = useState(false)
  const [focusProjects, setFocusProjects] = useState(false)
  const [allOpen, setAllOpen] = useState(params.get('modal') === 'guestbook')
  const [gbPage, setGbPage] = useState(1)
  const [toast, setToast] = useState<ToastSpec | null>(null)
  // 둘러보기: 처음이면(또는 ?tour=1) 방이 자리 잡은 뒤, 정보 보기이고 팝업이 없을 때 띄움. 끝나면 "봤음" + 꾸미기 안내 말풍선 4초
  const tourUser = b.owner.id || b.burrowId
  const [tourWanted, setTourWanted] = useState(() => shouldShowTour(tourUser, params.get('tour')))
  // 그래픽 가속 팝업(components/GpuNotice)이 떠 있으면 둘러보기는 닫힐 때까지 기다림
  const gpuPopup = useGpuPopupOpen()
  const [sceneSettled, setSceneSettled] = useState(false)
  const [hintAuto, setHintAuto] = useState(false)
  const endTour = () => {
    markTourSeen(tourUser)
    setTourWanted(false)
    // 다시보기(?tour=1)로 왔으면 주소에서 지움: 새로 고쳐도 또 뜨지 않게 (KAN-158)
    if (params.has('tour')) setParams((p) => { p.delete('tour'); return p }, { replace: true })
    setHintOn(true); setHintAuto(true)
  }
  // 자동으로 띄운 말풍선: 4초가 지나거나 아무 데나 누르면 닫힘 (그 뒤로는 마우스를 올렸을 때만)
  useEffect(() => {
    if (!hintAuto) return
    const close = () => { setHintAuto(false); setHintOn(false) }
    const id = setTimeout(close, DECOR_HINT_MS)
    document.addEventListener('pointerdown', close, true)
    return () => { clearTimeout(id); document.removeEventListener('pointerdown', close, true) }
  }, [hintAuto])

  const mole = useUpdateMole()
  const wallpaper = useUpdateWallpaper()
  const [savingDecor, setSavingDecor] = useState(false)
  /** 화면이 아직 떠 있는지 (저장 도중 떠났으면 뒤이은 요청을 보내지 않음, saveDecor) */
  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const gb = useGuestbookEntries(b.burrowId, gbPage, { enabled: allOpen })
  const delGb = useDeleteGuestbookEntry(b.burrowId)
  // 우체통: 안 읽은 새 방명록이 있을 때만 켜짐. 열면 읽음, 닫으면 꺼짐 (명세 04 내 땅굴 8)
  const mailboxLit = useMailboxLight(allOpen, b.burrowId)
  // 지운 뒤 마지막 페이지가 비면 한 페이지 앞으로
  useEffect(() => { if (gb.data && gb.data.totalPages > 0 && gbPage > gb.data.totalPages) setGbPage(gb.data.totalPages) }, [gb.data, gbPage])
  useEffect(() => { if (allOpen) setGbPage(1) }, [allOpen])
  // 이미 내 땅굴에 있을 때 방명록 알림을 누르면(→ ?modal=guestbook, 명세 09 GUESTBOOK) 화면이 그대로라 여기서 열어 줌
  // (effect 대신 렌더 중에 주소가 바뀐 것을 보고 맞춤: React 권장 "이전 값과 비교해 상태 맞추기")
  const modalParam = params.get('modal')
  const [seenModal, setSeenModal] = useState(modalParam)
  if (modalParam !== seenModal) { setSeenModal(modalParam); if (modalParam === 'guestbook') setAllOpen(true) }
  // 닫을 때 주소의 modal 도 지움 (다음 알림이 다시 주소를 바꿔 열 수 있게)
  const closeGuestbook = () => {
    setAllOpen(false)
    if (params.has('modal')) setParams((p) => { p.delete('modal'); return p }, { replace: true })
  }

  const [editDirty, setEditDirty] = useState(false)
  const [askDecor, setAskDecor] = useState(false)
  const goDecor = () => { setWornDraft(b.worn); setWallDraft(b.wallpaperId); setMode('decor'); setHintOn(false); setHintAuto(false) }
  // 내 정보 수정에서 바꾼 것이 있으면 꾸미기로 넘어가기 전에 저장 전 확인 (00 공통 18 "아직 저장되지 않았습니다")
  const startDecor = () => { if (mode === 'edit' && editDirty) setAskDecor(true); else goDecor() }
  // 꾸미기에서 바꾼 것: 두더지 · 벽지를 따로 봄 ("저장하기"가 바뀐 값의 API 만 부름). 둘 중 하나라도 바뀌었으면 저장 전 확인 (00 공통 18)
  const moleDirty = wornDraft.join(',') !== b.worn.join(',')
  const wallDirty = wallDraft !== b.wallpaperId
  const decorDirty = moleDirty || wallDirty
  const showPanel = panelOpen || mode !== 'info'
  const focusX = showPanel ? 0.403 : 0.5
  // 방 모습: 관심사 + 직접 고른 벽지 (명세: 가구는 세부 관심사마다 하나로 정해져 있고, 방을 꾸미는 값은 벽지만 저장함). 남이 내 땅굴을 볼 때와 같은 함수 (data/roomLook.ts)
  // 꾸미기 씨앗 = 실제 회원 id (남이 내 땅굴을 볼 때 VisitBurrow 와 같은 값이라 같은 방이 보임, KAN-123). 목 데이터면 'me'
  const roomOwner = b.owner.id || ME_ID
  // 꾸미는 동안은 고르는 중인 벽지, 그 밖에는 저장된 벽지 (취소하면 들어오기 전 벽지로)
  const wallShown = mode === 'decor' ? wallDraft : b.wallpaperId
  const look = useMemo(() => roomLookOf(roomOwner, b.interests, pickedRoom(wallShown)), [roomOwner, b.interests, wallShown])
  // "자동"일 때의 벽지 (대표 관심사로 계산). 꾸미기 패널의 "자동" 견본에 그림
  const autoWallpaper = useMemo(() => roomLookOf(roomOwner, b.interests, null).wallpaper, [roomOwner, b.interests])
  useInterestCountsForRoom()

  /**
   * 꾸미기 "저장하기": 바뀐 값만 저장 (두더지 → 벽지 순서). 모두 성공하면 내 땅굴로 돌아가 완료 토스트 한 번.
   * 하나가 실패하면 꾸미기 모드에 남아 실패 토스트. 먼저 성공한 쪽은 저장된 값이 되어 "바뀐 것"에서 빠지므로, 다시 누르면 실패한 쪽만 부름
   * 두더지 응답을 기다리는 사이 화면을 떠났거나 계정이 바뀌었으면 벽지 요청을 보내지 않음: 뒤이은 요청은 그때의 쿠키로 나가 새 계정의 벽지를 덮어씀 (PR #178 Codex 리뷰 P1)
   */
  const saveDecor = async () => {
    if (savingDecor) return
    const gen = sessionGeneration()
    const stale = () => !mounted.current || gen !== sessionGeneration()
    setSavingDecor(true)
    try {
      if (moleDirty) {
        try { await mole.mutateAsync(wornDraft) } catch (e) { if (!stale()) toastApiError(e, '두더지를 저장하지 못했어요', BURROW_ERRORS); return }
        if (stale()) return
      }
      if (wallDirty) {
        try { await wallpaper.mutateAsync(wallDraft) } catch (e) { toastApiError(e, '벽지를 저장하지 못했어요', BURROW_ERRORS); return }
      }
      setMode('info'); setToast(TOAST.edited)
    } finally { setSavingDecor(false) }
  }
  const onSaved = (next: MyBurrowVM, moved: boolean) => {
    setMode('info'); setFocusIntro(false); setFocusProjects(false)
    setToast(moved ? { title: TOAST.edited.title, desc: `이번 학기 들판의 내 땅굴 입구가 ${next.campus}-${next.floor}층으로 옮겨졌어요` } : TOAST.edited)
  }
  const deleteEntry = (id: string) => new Promise<boolean>((resolve) => delGb.mutate(id, {
    onSuccess: () => resolve(true),
    onError: (e) => { toastApiError(e, '방명록을 지우지 못했어요', BURROW_ERRORS); resolve(false) },
  }))
  // 신고가 쌓여 가려지면 목록 · 글 수에서 빠지므로(명세 04) 끝나면 방명록과 내 땅굴을 다시 받음 (방문자 뷰 VisitBurrow 와 같음)
  // 글 · 댓글 신고와 같은 훅: 이미 신고했으면 onAlready, 그 밖의 실패는 오류 토스트, 접수되면 onReported
  const qc = useQueryClient()
  const reportMut = useReport()
  const report = (id: string, reason: string, done: GuestbookReportDone) => reportMut.mutate(
    { type: 'GUESTBOOK', id, picked: reason, onAlready: done.onAlready },
    {
      onSuccess: done.onReported,
      onSettled: () => {
        void qc.invalidateQueries({ queryKey: burrowKeys.guestbook(b.burrowId) })
        void qc.invalidateQueries({ queryKey: burrowKeys.mine })
      },
    },
  )

  return (
    <main className={s.page}>
      <RoomView ownerId={roomOwner} interests={b.interests} wallpaper={look.wallpaper} style={look.style} worn={mode === 'decor' ? wornDraft : b.worn} focusX={focusX} label="내 땅굴"
        furniture={look.furniture} markMailbox onSettled={() => setSceneSettled(true)}
        mailbox={mailboxLit} onMailbox={() => setAllOpen(true)} fx={MY_FX}>
        {mode === 'decor' ? (
          <span className={s.decorPill}><i aria-hidden /> 꾸미는 중 · 바뀐 모습이 바로 보여요</span>
        ) : (
          <div className={s.sceneTools}>
            <span className={m.decorWrap} onMouseEnter={() => setHintOn(true)} onMouseLeave={() => setHintOn(false)}>
              <SceneButton tone="cream" onClick={startDecor} onFocus={() => setHintOn(true)} onBlur={() => { setHintOn(false); setHintAuto(false) }} aria-describedby={hintOn ? 'decor-hint' : undefined}>땅굴 꾸미기</SceneButton>
              {hintOn && (
                <p id="decor-hint" className={`${s.decorHint} ${m.decorHint}`} role="tooltip">
                  두더지와 벽지를 꾸밀 수 있어요.<br />가구는 고른 관심사로 정해져요!
                </p>
              )}
            </span>
            <span className={m.regulars} aria-label={`단골 ${b.regularCount}명`} data-tour="regulars"><i aria-hidden />단골 <b>{b.regularCount}명</b></span>
            {visitors.data != null && (
              <span className={m.decorWrap}>
                <button type="button" className={`${m.regulars} ${m.visitors}`} aria-label={`방문자수 ${visitors.data}명`} aria-expanded={visitHint} aria-describedby={visitHint ? 'visit-hint' : undefined}
                  onClick={() => setVisitHint((v) => !v)} onBlur={() => setVisitHint(false)}><i aria-hidden />방문자수 <b>{visitors.data}명</b></button>
                {visitHint && <p id="visit-hint" className={`${s.decorHint} ${m.decorHint} ${m.visitHint}`} role="tooltip">방문자수는 매일 초기화됩니다</p>}
              </span>
            )}
          </div>
        )}
        {mode !== 'decor' && <RoomModeToggle style={{ left: `${(showPanel ? 0.408 : 0.515) * 100}%` }} />}
      </RoomView>

      {mode === 'edit' && (
        <MyInfoEdit initial={{ ...b, intro }} focusIntro={focusIntro} focusProjects={focusProjects} onCancel={() => { setMode('info'); setFocusIntro(false); setFocusProjects(false) }} onSaved={onSaved} onDirtyChange={setEditDirty} />
      )}

      {mode === 'decor' && (
        <DecorPanel worn={wornDraft} setWorn={setWornDraft} wallpaperId={wallDraft} setWallpaperId={setWallDraft} autoWallpaperId={autoWallpaper}
          dirty={decorDirty} saving={savingDecor}
          onCancel={() => { setWornDraft(b.worn); setWallDraft(b.wallpaperId); setMode('info') }}
          onSave={() => void saveDecor()} />
      )}

      {mode === 'info' && (panelOpen ? (
        <aside className={`${s.panel} ${m.infoPanel}`} aria-label="내 정보">
          <div className={s.panelHead}>
            <h2 className="display">내 정보</h2>
            <button className="link-accent" onClick={() => setPanelOpen(false)} aria-expanded="true" data-tour="roomnote">접기 ›</button>
          </div>

          <div className={s.profile}>
            <Avatar size={64} circle src={b.owner.photo} />
            <div>
              <p className={`nick-text ${s.nick}`}>{b.nickname}</p>
              <p className={s.aff}>{affiliationOf(b.campus, b.gen ?? null, b.floor)}</p>
            </div>
            <button className={s.penBtn} onClick={() => setMode('edit')} aria-label="내 정보 수정" title="내 정보 수정"><PenIcon size={16} /></button>
          </div>

          <div className={m.introCard}>
            <span className={s.introHead}><strong>자기소개</strong><span>{lengthOf(intro)} / {INTRO_MAX}</span></span>
            {intro ? <p className={s.introP}>{intro}</p> : (
              <>
                <p className={m.introEmpty}>아직 작성한 자기소개가 없어요.</p>
                <button className={m.introWrite} onClick={() => { setFocusIntro(true); setMode('edit') }}><PenIcon size={12} /> 자기소개 쓰기</button>
              </>
            )}
          </div>

          <section className={s.interests}>
            <p className={s.sectionLabel}>관심사 <span>{b.interests.length}</span></p>
            <ChipList items={b.interests} />
          </section>

          <ProjectLinks projects={b.projects} onAdd={() => { setFocusProjects(true); setMode('edit') }} />

          <section className={m.qnaSec} aria-labelledby="my-qna">
            <h3 id="my-qna" className="display">Q&amp;A</h3>
            <dl className={s.qna}>
              {b.answers.map((x) => <div key={x.slot}><dt>Q{x.slot}. {x.question}</dt><dd>{x.answer}</dd></div>)}
            </dl>
          </section>
        </aside>
      ) : (
        <NoteReopenButton onClick={() => setPanelOpen(true)} data-tour="roomnote" />
      ))}

      <GuestbookModal
        open={allOpen}
        onClose={closeGuestbook}
        entries={gb.data?.items ?? []}
        server={{ page: gb.data?.page ?? gbPage, totalPages: gb.data?.totalPages ?? 0, totalItems: gb.data?.totalItems ?? b.guestbookCount, onPage: setGbPage, fetching: gb.isFetching }}
        load={{ loading: gb.isPending, error: gb.error, onRetry: () => void gb.refetch(), retrying: gb.isFetching }}
        onDelete={deleteEntry}
        // 서로 다른 3명이 신고하면 서버가 가려 목록 · 글 수에서 뺌 (한 사람의 신고로는 그대로 보임)
        onReport={report}
      />

      {tourWanted && sceneSettled && !gpuPopup && mode === 'info' && !allOpen && !askDecor && <BurrowTour onEnd={endTour} />}

      <Toast open={!!toast} title={toast?.title ?? ''} desc={toast?.desc} onClose={() => setToast(null)} />
      <UnsavedDialog open={askDecor} onStay={() => setAskDecor(false)} onLeave={() => { setAskDecor(false); setEditDirty(false); goDecor() }} />
    </main>
  )
}
