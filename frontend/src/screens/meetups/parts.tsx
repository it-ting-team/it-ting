import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from '@/lib/nav'
import Avatar from '../../components/Avatar'
import { ConfirmDialog } from '../../components/Feedback'
import fb from '../../components/Feedback.module.css'
import Modal from '../../components/Modal'
import MoundMole from '../../components/MoundMole'
import woodSign from '../../assets/wood-sign.png'
import ProfilePopup from '../../components/ProfilePopup'
import { ChevronLeft, ChevronRight } from '../../components/Icons'
import { meetupToneOf } from '../../data/meetupCategory'
import type { User } from '../../data/types'
import { type MeetupX, today, ddayOf, hourLabel, placeLine, startMs } from '../../data/meetupStore'
import { isNotFound, patch, useOptimistic } from '../../api'
import {
  MEETUP_ERRORS, meetupCalls, meetupKeys, useMeetupApplications, useMeetupCalendar, useMyMeetupSummary,
  type MeetupApplicationVM, type MeetupApplicationsVM, type MeetupCalendarScope, type MeetupMyStatus,
} from '../../api/meetups'
import { dateParts } from '../../lib/format'
import s from './Meetups.module.css'

/* ===== 드롭다운 (리스트 날짜·방식·정렬·캠퍼스·N개씩 보기) — 누르면 열리고 바깥을 누르면 닫힘 ===== */
export function Dropdown<T extends string | number>({ value, options, label, prefix, render = (v) => String(v), onChange, extra, up, wide }: {
  value: T; options: readonly T[]; label: string; prefix?: string; render?: (v: T) => string; onChange: (v: T) => void
  /** 목록 끝에 붙는 항목 (날짜 "직접 설정 ›") */
  extra?: { label: string; onClick: () => void; on?: boolean }
  /** 위로 펼침 (N개씩 보기) */
  up?: boolean
  wide?: boolean
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useOutside(ref, open, () => setOpen(false))
  return (
    <div className={s.dd} ref={ref}>
      <button type="button" className={s.ddBtn} aria-haspopup="listbox" aria-expanded={open} aria-label={label} onClick={() => setOpen((v) => !v)}>
        {prefix && <span className={s.ddPrefix}>{prefix}</span>}{extra?.on ? extra.label.replace(' ›', '') : render(value)}<Chevron />
      </button>
      {open && (
        <ul className={`${s.ddList} ${up ? s.ddUp : ''} ${wide ? s.ddWide : ''}`} role="listbox" aria-label={label}>
          {options.map((o) => {
            const on = o === value && !extra?.on
            return <li key={String(o)}><button type="button" role="option" aria-selected={on} className={on ? s.ddOn : ''} onClick={() => { onChange(o); setOpen(false) }}>{render(o)}{on && <span aria-hidden>✓</span>}</button></li>
          })}
          {extra && <li className={s.ddExtra}><button type="button" className={extra.on ? s.ddOn : ''} onClick={() => { setOpen(false); extra.onClick() }}>{extra.label.replace(' ›', '')}<span aria-hidden>›</span></button></li>}
        </ul>
      )}
    </div>
  )
}
export const Chevron = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg>

export function useOutside(ref: React.RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) close() }
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('mousedown', h)
    document.addEventListener('keydown', k)
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k) }
  }, [open, close, ref])
}

/* ===== 날짜 ===== */
export const ymdOf = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
/** 오늘의 연 · 월 · 일 (부를 때마다 계산, KAN-123) */
export const todayParts = () => { const [y, m, d] = today().split('-').map(Number); return { y, m, d } }
export function shiftMonth(y: number, m: number, by: number) { const t = new Date(y, m - 1 + by, 1); return { y: t.getFullYear(), m: t.getMonth() + 1 } }
export function monthCells(y: number, m: number) {
  const first = new Date(y, m - 1, 1).getDay()
  const days = new Date(y, m, 0).getDate()
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)]
  while (cells.length % 7) cells.push(null)
  return cells
}
export const WEEK = ['일', '월', '화', '수', '목', '금', '토']
/** '2026-11-14' → '11.14' */
export const dot = (ymd: string) => { const { m, d } = dateParts(ymd); return `${m}.${d}` }
export const fullDate = (ymd: string) => { const { m, d, w } = dateParts(ymd); return `${m}월 ${d}일 (${w})` }

/* ===== 날짜 직접 설정 (리스트 · 1074:10147): 처음 누른 날 = 시작, 다음 누른 날 = 끝, 하루면 같은 날 두 번 ===== */
export function RangePicker({ value, onApply, onReset, onClose }: {
  value: [string, string] | null; onApply: (r: [string, string]) => void; onReset: () => void; onClose: () => void
}) {
  const [ym, setYm] = useState(() => { const [y, m] = (value?.[0] ?? today()).split('-').map(Number); return { y, m } })
  const [a, setA] = useState<string | null>(value?.[0] ?? null)
  const [b, setB] = useState<string | null>(value?.[1] ?? null)
  const ref = useRef<HTMLDivElement>(null)
  useOutside(ref, true, onClose)
  const pick = (ymd: string) => {
    if (!a || b) { setA(ymd); setB(null); return }
    if (ymd < a) { setB(a); setA(ymd) } else setB(ymd)
  }
  const isPrevBlocked = ym.y === todayParts().y && ym.m <= todayParts().m
  return (
    <div className={s.range} ref={ref} role="dialog" aria-label="날짜 직접 설정">
      <div className={s.rangeHead}>
        <strong>{ym.y}년 {ym.m}월</strong>
        <span>
          <button type="button" className={s.navBtn} disabled={isPrevBlocked} onClick={() => setYm(shiftMonth(ym.y, ym.m, -1))} aria-label="이전 달"><ChevronLeft size={14} /></button>
          <button type="button" className={s.navBtn} onClick={() => setYm(shiftMonth(ym.y, ym.m, 1))} aria-label="다음 달"><ChevronRight size={14} /></button>
        </span>
      </div>
      <div className={s.rangeGrid}>
        {WEEK.map((w, i) => <span key={w} className={`${s.rgWeek} ${i === 0 ? s.sun : ''}`}>{w}</span>)}
        {monthCells(ym.y, ym.m).map((d, i) => {
          if (d === null) return <span key={`e${i}`} />
          const ymd = ymdOf(ym.y, ym.m, d)
          const end = b ?? a
          const inRange = a && end && ymd >= a && ymd <= end
          const edge = ymd === a || ymd === b
          return (
            <button key={d} type="button" disabled={ymd < today()} onClick={() => pick(ymd)}
              className={`${s.rgDay} ${inRange ? s.rgIn : ''} ${edge ? s.rgEdge : ''} ${ymd === today() ? s.rgToday : ''} ${i % 7 === 0 ? s.sun : ''}`}
              aria-pressed={!!edge}>{d}</button>
          )
        })}
      </div>
      <p className={s.rangeText}>{a ? `${fullDate(a)} ~ ${fullDate(b ?? a)}` : '시작 날짜를 눌러 주세요'}</p>
      <div className={s.rangeActions}>
        <button type="button" className="btn btn-line btn-sm" onClick={() => { setA(null); setB(null); onReset() }}>초기화</button>
        <button type="button" className="btn btn-cta btn-sm" disabled={!a} onClick={() => a && onApply([a, b ?? a])}>적용</button>
      </div>
    </div>
  )
}

/* ===== 상태 배지 (내 상태 = 서버 myStatus) ===== */
export const MY_LABEL: Partial<Record<MeetupMyStatus, { label: string; cls: string }>> = {
  CONFIRMED: { label: '참여 확정', cls: s.stOk }, PENDING: { label: '신청 대기', cls: s.stWait }, HOST: { label: '내가 주최', cls: s.stHost },
  REJECTED: { label: '승인되지 않음', cls: s.stNo },
}

/* ===== 모임 캘린더 팝업 (1075:12387 · 내 모임 1075:13394): GET /meetup-calendar. 월 이동, 내 모임 / 전체 모임, 월간 달력, 고른 날의 모임, 이번 달 요약 ===== */
export function CalendarModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const sum = useMyMeetupSummary()
  const [scope, setScope] = useState<MeetupCalendarScope>('MINE')
  const [ym, setYm] = useState({ y: todayParts().y, m: todayParts().m })
  const [day, setDay] = useState<string>(today())
  const firstMine = sum.data?.upcoming[0]?.meetup.date
  // 열 때마다 기본 보기(내 모임) · 이번 달 · 가장 가까운 내 모임 날로
  const [touched, setTouched] = useState(false)
  useEffect(() => { if (open) { setScope('MINE'); setYm({ y: todayParts().y, m: todayParts().m }); setDay(firstMine ?? today()); setTouched(false) } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  // 요약이 늦게 오면 (팝업을 먼저 연 경우) 날을 고르기 전까지 가장 가까운 내 모임 날로
  useEffect(() => { if (open && !touched && firstMine) setDay(firstMine) }, [firstMine]) // eslint-disable-line react-hooks/exhaustive-deps
  const cal = useMeetupCalendar({ year: ym.y, month: ym.m, scope }, open)
  // 달을 넘기면 고른 날도 그 달로 옮긴다: 이번 달이면 오늘, 아니면 1일 (지난달의 날이 남아 "모임 0개"로 보이던 것, KAN-73 P2)
  const goMonth = (by: number) => {
    const next = shiftMonth(ym.y, ym.m, by)
    setYm(next)
    setDay(next.y === todayParts().y && next.m === todayParts().m ? today() : `${next.y}-${String(next.m).padStart(2, '0')}-01`)
    setTouched(true)
  }
  const all = cal.data?.items ?? []
  const byDay = (ymd: string) => all.filter((x) => x.meetup.date === ymd)
  const picked = byDay(day).sort((a, b) => startMs(a.meetup) - startMs(b.meetup))
  const sm = cal.data?.summary
  return (
    <Modal open={open} onClose={onClose} width={960} labelledBy="cal-title" hideClose>
      <div className={s.calPop}>
        <header className={s.calHead}>
          <h2 id="cal-title" className="display">모임 캘린더</h2>
          <button type="button" className={s.navBtn} onClick={() => goMonth(-1)} aria-label="이전 달"><ChevronLeft size={16} /></button>
          <strong className={s.calYm}>{ym.y}년 {ym.m}월</strong>
          <button type="button" className={s.navBtn} onClick={() => goMonth(1)} aria-label="다음 달"><ChevronRight size={16} /></button>
          <div className={s.seg} style={{ marginLeft: 'auto' }} role="tablist" aria-label="보기 전환">
            {(['MINE', 'ALL'] as const).map((v) => <button key={v} type="button" role="tab" aria-selected={scope === v} className={scope === v ? s.segOn : s.segBtn} onClick={() => setScope(v)}>{v === 'MINE' ? '내 모임' : '전체 모임'}</button>)}
          </div>
          <button type="button" className={s.closeSq} onClick={onClose} aria-label="닫기">✕</button>
        </header>
        <div className={s.calBody}>
          <div className={s.bigCal} aria-busy={cal.isFetching}>
            {WEEK.map((w, i) => <span key={w} className={`${s.bcWeek} ${i === 0 ? s.sun : ''}`}>{w}</span>)}
            {monthCells(ym.y, ym.m).map((d, i) => {
              if (d === null) return <span key={`e${i}`} className={s.bcEmpty} />
              const ymd = ymdOf(ym.y, ym.m, d)
              const list = byDay(ymd)
              return (
                <button key={d} type="button" onClick={() => { setDay(ymd); setTouched(true) }} aria-pressed={ymd === day}
                  className={`${s.bcDay} ${ymd === day ? s.bcOn : ''} ${ymd < today() ? s.bcPast : ''} ${i % 7 === 0 ? s.sun : ''}`}>
                  <span className={ymd === today() ? s.bcToday : s.bcNum}>{d}</span>
                  {list.slice(0, 2).map(({ meetup: m }) => <em key={m.id} style={{ background: `var(--tone-${meetupToneOf(m.category)}-bg)`, color: `var(--tone-${meetupToneOf(m.category)}-fg)` }}>{m.sign ?? m.title}</em>)}
                  {list.length > 2 && <small>+{list.length - 2}</small>}
                </button>
              )
            })}
          </div>
          <aside className={s.calSide}>
            <h3 className="display">{fullDate(day)}</h3>
            <p className={s.calSub}>{ddayOf(day)} · 모임 {picked.length}개</p>
            {cal.isError && !cal.data && <p className={s.calEmpty}>달력을 불러오지 못했어요. <button type="button" className={s.linkBtn} onClick={() => void cal.refetch()}>다시 시도</button></p>}
            {picked.length === 0 && !cal.isError && <p className={s.calEmpty}>이 날은 {scope === 'MINE' ? '내 ' : ''}모임이 없어요.</p>}
            <div className={s.calItems}>
              {picked.map(({ meetup: m, confirmed, my, chatRoomId }) => {
                const lab = MY_LABEL[my]
                return (
                  <div key={m.id} className={s.calItem}>
                    {lab && <em className={lab.cls}>{lab.label}</em>}
                    <strong>{m.title}</strong>
                    <span>🕑 {m.start}{m.end && ` – ${m.end}`}</span>
                    <span>📍 {placeLine(m)}</span>
                    <span>👥 {confirmed} / {m.capacity}명</span>
                    <div className={s.calActions}>
                      <Link to={`/meetups/${m.id}`} className="btn btn-line btn-sm" onClick={onClose}>모임 상세</Link>
                      {chatRoomId && <Link to={`/chat/${chatRoomId}`} className="btn btn-primary btn-sm" onClick={onClose}>모임 채팅</Link>}
                    </div>
                  </div>
                )
              })}
            </div>
            <div className={s.calSum}>
              <strong>이번 달 내 모임 {sm ? sm.confirmed + sm.pending + sm.hosting : 0}개</strong>
              <span><i className={s.dotOk} />참여 확정 {sm?.confirmed ?? 0}</span>
              <span><i className={s.dotWait} />신청 대기 {sm?.pending ?? 0}</span>
              <span><i className={s.dotHost} />내가 연 모임 {sm?.hosting ?? 0}</span>
            </div>
          </aside>
        </div>
      </div>
    </Modal>
  )
}

/* ===== 신청 관리 팝업 (740:5113): 내 모임 › 내가 연 모임 카드에서만 연다. 거절·내보내기 확인 팝업 (972:9020 · 972:9522) =====
 * GET /meetups/{id}/applications → 수락 · 거절 · 내보내기 (신청 id). 화면을 먼저 바꾸고 실패하면 되돌림, 끝나면 모임 캐시를 새로 받음 */
export function ManageModal({ id, onClose }: { id: string | null; onClose: () => void }) {
  const q = useMeetupApplications(id)
  const run = useOptimistic()
  const [ask, setAsk] = useState<null | { kind: 'reject' | 'kick'; row: MeetupApplicationVM }>(null)
  const [profile, setProfile] = useState<User | null>(null)
  const v = q.data
  // 지운 모임(404 MEETUP_NOT_FOUND, 예: 삭제된 모임의 "새 참여 신청" 알림): 다시 시도해도 같으므로 오류 대신
  // "삭제된 모임이에요" 안내 화면으로 (09 알림 – 팝업 6, 00 공통 21). 뒤로 가면 알림 화면으로 돌아가게 지금 주소를 바꿈
  const nav = useNavigate()
  const gone = !!id && q.isError && isNotFound(q.error)
  useEffect(() => { if (gone) nav('/gone/meetup', { replace: true }) }, [gone, nav])
  if (!id || gone) return null
  const key = meetupKeys.applications(id)
  const act = (kind: 'accept' | 'reject' | 'kick', row: MeetupApplicationVM) => run.mutate({
    call: () => meetupCalls[kind](row.id), errors: MEETUP_ERRORS, invalidate: [meetupKeys.all],
    errorTitle: kind === 'accept' ? '수락하지 못했어요' : kind === 'reject' ? '거절하지 못했어요' : '내보내지 못했어요',
    patches: [patch<MeetupApplicationsVM>(key, (o) => {
      const pending = o.pending.filter((x) => x.id !== row.id)
      if (kind === 'accept') return { ...o, pending, pendingCount: pending.length, confirmed: o.confirmed + 1, confirmedList: [...o.confirmedList, row] }
      if (kind === 'reject') return { ...o, pending, pendingCount: pending.length }
      return { ...o, confirmed: o.confirmed - 1, confirmedList: o.confirmedList.filter((x) => x.id !== row.id) }
    }, true)],
  })
  const full = !!v && v.confirmed >= v.capacity
  const off = !v?.canManage || run.isPending
  const row = (r: MeetupApplicationVM, sub: ReactNode, actions: ReactNode) => (
    <li key={r.id} className={s.mgRow}>
      <button type="button" className={s.mgWho} onClick={() => setProfile(r.person)} aria-label={`${r.person.nickname}님 프로필`}>
        <span className={s.mgAva}><Avatar size={44} src={r.person.photo} /></span>
      </button>
      <div className={s.mgBody}>
        <p><button type="button" className={s.mgName} onClick={() => setProfile(r.person)}>{r.person.nickname}</button><em>겹치는 관심사 {r.shared}개</em></p>
        <span>{sub}</span>
      </div>
      <div className={s.mgActions}>{actions}</div>
    </li>
  )
  return (
    <>
      <Modal open={!profile} onClose={onClose} width={600} labelledBy="manage-title">
        <div className={s.manage}>
          <h2 id="manage-title" className="display">신청 관리</h2>
          {q.isPending ? <p className={s.manageSub}>신청 목록을 불러오는 중…</p>
            : q.isError && !v ? <p className={s.manageSub}>신청 목록을 불러오지 못했어요. <button type="button" className={s.linkBtn} onClick={() => void q.refetch()}>다시 시도</button></p>
            : v && <>
              <p className={s.manageSub}>{v.title} · 확정 {v.confirmed} / {v.capacity}명 · 대기 {v.pendingCount}명</p>
              {!v.canManage && <p className={s.capWarn}>취소되었거나 이미 시작한 모임이라 신청을 처리할 수 없어요.</p>}
              <h3 className={s.mgSection}>신청 대기 {v.pending.length}</h3>
              <ul className={s.mgList}>
                {v.pending.length === 0 && <li className={s.manageEmpty}>확인을 기다리는 신청이 없어요.</li>}
                {v.pending.map((r) => row(r, r.message || '(남긴 말 없음)', <>
                  <button type="button" className={`btn btn-line btn-sm ${s.cancelBtn}`} disabled={off} onClick={() => setAsk({ kind: 'reject', row: r })}>거절</button>
                  <button type="button" className="btn btn-cta btn-sm" disabled={off || full} title={full ? '정원이 다 찼어요' : undefined} onClick={() => act('accept', r)}>수락</button>
                </>))}
              </ul>
              {full && v.pending.length > 0 && <p className={s.capWarn}>정원(주최자 포함)이 다 차서 수락할 수 없어요. 자리가 나면 수락할 수 있어요.</p>}
              <h3 className={s.mgSection}>참여 확정 {v.confirmedList.length}</h3>
              <ul className={s.mgList}>
                {v.confirmedList.length === 0 && <li className={s.manageEmpty}>아직 확정된 참여자가 없어요.</li>}
                {v.confirmedList.map((r) => row(r, '참여 확정', <button type="button" className={`btn btn-line btn-sm ${s.cancelBtn}`} disabled={off} onClick={() => setAsk({ kind: 'kick', row: r })}>내보내기</button>))}
              </ul>
              <p className={s.manageNote}>거절하면 결과가 안내되고, 수락하면 참여가 확정돼요. 확정자를 내보내면 자리가 다시 열려요.</p>
            </>}
        </div>
      </Modal>
      <ConfirmDialog open={ask?.kind === 'reject'} onClose={() => setAsk(null)} title="거절하시겠습니까?" desc="거절하시면 신청자에게 미승인 알림이 갑니다." confirmLabel="거절"
        onConfirm={() => ask && act('reject', ask.row)} />
      <ConfirmDialog open={ask?.kind === 'kick'} onClose={() => setAsk(null)} title={`${ask?.row.person.nickname ?? ''}님을 내보낼까요?`} desc="내보내면 되돌릴 수 없고 상대에게 알림이 가요." confirmLabel="내보내기"
        onConfirm={() => ask && act('kick', ask.row)} />
      <ProfilePopup user={profile} onClose={() => setProfile(null)} />
    </>
  )
}

/* ===== 완료 토스트 + 버튼 동작 (00 공통 16 모양. "되돌리기"처럼 페이지 이동이 아닌 버튼이 필요해서 Feedback 의 모양을 그대로 씀) ===== */
export interface MToast { title: string; desc?: string; link?: { label: string; to: string }; undo?: () => void }
export function ActionToast({ toast, onClose, duration = 4000 }: { toast: MToast | null; onClose: () => void; duration?: number }) {
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(onClose, duration)
    return () => clearTimeout(t)
  }, [toast, duration, onClose])
  if (!toast) return null
  return createPortal(
    <div className={fb.toast} role="status">
      <span className={fb.check} aria-hidden>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
      </span>
      <span className={fb.text}><strong>{toast.title}</strong>{toast.desc && <small>{toast.desc}</small>}</span>
      {toast.link && <Link to={toast.link.to} className={fb.action} onClick={onClose}>{toast.link.label}</Link>}
      {toast.undo && <button type="button" className={fb.action} onClick={() => { toast.undo!(); onClose() }}>되돌리기</button>}
    </div>,
    document.body,
  )
}

/* ===== 대표 이미지: 모임 이름 · 일시 · 장소가 적힌 표지판 (상세 3 · 생성 완료 팝업 1) =====
 * 새로 그리지 않고 확정 그림만 조합 (KAN-124): 모임 카드(MeetupCard)의 흙 바탕 · 기둥 + 화면 제목 나무 판(PageSign 의 assets/wood-sign.png)
 * + 구멍에서 고개 내민 두더지(MoundMole). 카드처럼 흙 · 판 색은 카테고리와 관계없이 같음 (카테고리 색은 칩이 맡음).
 * 큰 것 = 상세: 이름 + "11/22 일 · 망원 한강공원", 두더지 2 (오른쪽 큰 것 · 팻말 왼쪽 아래 작은 것)
 * small = 생성 완료 팝업: 이름만 (명세 07 생성 완료 1), 두더지 1 */
export function SignHero({ m, small }: { m: Pick<MeetupX, 'title' | 'date' | 'area' | 'mode'>; small?: boolean }) {
  const { m: mm, d, w } = dateParts(m.date)
  return (
    <div className={small ? `${s.hero} ${s.heroSmall}` : s.hero} aria-hidden>
      <div className={s.heroStand}>
        <div className={s.heroBoard}>
          <img className={s.heroBoardImg} src={woodSign} alt="" draggable={false} />
          <strong>{m.title || '모임 이름'}</strong>
          {!small && <span>{mm}/{d} {w} · {m.mode === '온라인' ? '온라인' : m.area}</span>}
        </div>
        <span className={s.heroPost} />
      </div>
      {small
        ? <MoundMole width={62} height={40} className={`${s.heroMole} ${s.heroMoleSide}`} />
        : <>
          <MoundMole width={83} height={54} className={`${s.heroMole} ${s.heroMoleSide}`} />
          <MoundMole width={166} height={108} className={`${s.heroMole} ${s.heroMoleBig}`} />
        </>}
    </div>
  )
}

/** 상세 등에서 쓰는 짧은 일시: "11월 8일 (일) 오후 2시" */
export const whenLine = (m: MeetupX) => `${fullDate(m.date)} ${hourLabel(m.start)}`
export { Avatar }
