import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode, type Ref } from 'react'
import Avatar from '../../components/Avatar'
import InterestChip from '../../components/InterestChip'
import SceneButton from '../../components/SceneButton'
import { FlagIcon } from '../../components/Icons'
import { affOf } from '../../data/field'
import type { User } from '../../data/types'
import { ProjectLinks } from './ProjectLinks'
import s from './Burrow.module.css'

/*
 * 방노트 (오른쪽 사이드바) — 탐색(ExploreBurrow)과 방문자 뷰(VisitBurrow)가 같이 씀
 * Figma 탐색 477:12524 · 방문자 뷰 495:13840(접힘) · 510:13152(펼침)
 * 탐색 · 방문자 뷰 모두 펼친 채 시작(KAN-127). 오른쪽 위 "방노트" 버튼으로 펼치고 "접기 ›" 로 접음
 */

/** 접고 펼치기. 키보드로 눌렀을 때만 서로 맞은편 버튼으로 초점을 옮김 (마우스로 눌렀을 땐 그대로 둬서 탐색에서 Enter 가 곧바로 땅굴 들어가기로 감) */
export function useNotePanel(initialOpen: boolean) {
  const [open, setOpen] = useState(initialOpen)
  const noteFocus = useRef<'fold' | 'open' | null>(null)
  const foldBtn = useRef<HTMLButtonElement | null>(null)
  const openBtn = useRef<HTMLButtonElement | null>(null)
  const toggle = (next: boolean, e: React.MouseEvent) => {
    noteFocus.current = e.detail === 0 ? (next ? 'fold' : 'open') : null // 키보드로 누른 클릭은 detail 0
    setOpen(next)
  }
  useEffect(() => {
    const want = noteFocus.current
    noteFocus.current = null
    if (want === 'fold') foldBtn.current?.focus()
    else if (want === 'open') openBtn.current?.focus()
  }, [open])
  /** 접혀 있으면 펼침 (초점은 그대로. 마을지도에서 땅굴을 눌렀을 때, KAN-125) */
  const show = () => setOpen(true)
  return { open, toggle, show, foldBtn, openBtn }
}
export type NotePanelState = ReturnType<typeof useNotePanel>

/** 펼친 사이드바(머리글 + 안쪽만 스크롤) 또는 접힌 "방노트" 버튼 */
export function NotePanel({ panel, title, children }: { panel: NotePanelState; title: ReactNode; children: ReactNode }) {
  return panel.open ? (
    <aside className={`${s.roomInfo} ${s.noteAside}`} aria-label="방노트">
      <div className={s.panelHead}>
        <h2 className="display">{title}</h2>
        <button ref={panel.foldBtn} className="link-accent" onClick={(e) => panel.toggle(false, e)} aria-expanded="true">접기 ›</button>
      </div>
      <div className={s.noteBody}>{children}</div>
    </aside>
  ) : (
    <NoteReopenButton ref={panel.openBtn} onClick={(e) => panel.toggle(true, e)} />
  )
}

/**
 * 방노트가 접혔을 때 오른쪽 위 "방노트" 버튼 — 내 땅굴 · 남의 땅굴 · 탐색(마을 탐험 · 마을지도)이 같이 씀 (KAN-134)
 * 탐색은 글자만 "방노트 | 이웃 목록" (children, KAN-147)
 * 왼쪽 위 장면 버튼(SceneButton)과 같은 모양 · 높이 47 · 윗선 48, 오른쪽 여백은 왼쪽 버튼의 왼쪽 여백 35 와 같게 (Burrow.module.css .reopen)
 */
export function NoteReopenButton({ ref, children = '방노트', ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className'> & { ref?: Ref<HTMLButtonElement>; children?: ReactNode }) {
  return <SceneButton ref={ref} tone="paper" className={s.reopen} aria-expanded="false" {...rest}>{children}</SceneButton>
}

/**
 * 방노트 내용: 프로필(64px 원) · 자기소개 · 관심사(칩 + 나와 같은 관심사 범례) · [children] · 관통 프로젝트(있을 때만, KAN-168) · Q&A 3개
 * children 은 관심사 바로 아래·Q&A 위 (탐색은 "땅굴 놀러가기" 버튼, 방문자 뷰는 없음)
 * mine 이면 겹침이 없어 범례를 뺌. "접속 중" 표시는 없음 (명세 README "이번 범위에 없는 것")
 * onReport 를 주면(방문자 뷰) 프로필 오른쪽 위에 신고 깃발 버튼 (Figma 510:13152)
 * intro={false} 면 자기소개 칸을 뺌. 탐색의 가까운 주인 정보도 이제 자기소개를 보임(들판 API 입구 항목 intro, 명세 05 dev 2862f69 KAN-46)
 * introAction 은 자기소개 박스 안 "자기소개" 제목 줄의 오른쪽 끝 (탐색의 단골 버튼, KAN-147). 박스 안쪽 여백 16 그대로라 위 · 오른쪽 여백 = 제목의 위 · 왼쪽 여백
 */
export function RoomNoteBody({ owner, shared, mine = false, onReport, intro = true, introAction, children }: { owner: User; shared: string[]; mine?: boolean; onReport?: () => void; intro?: boolean; introAction?: ReactNode; children?: ReactNode }) {
  // 겹치는 것이 하나도 없으면 모두 보통으로 (전부 흐리면 읽기 어려움)
  const dimOthers = !mine && owner.interests.some((i) => shared.includes(i))
  return (
    <>
      <div className={s.profile}>
        <Avatar size={64} circle src={owner.photo} />
        <div>
          <p className={`nick-text ${s.nick}`}>{owner.nickname}</p>
          <p className={s.aff}>{affOf(owner)}</p>
        </div>
        {onReport && (
          <button className={s.flagBtn} onClick={onReport} aria-label={`${owner.nickname}님 신고`} title="신고"><FlagIcon size={18} /></button>
        )}
      </div>
      {intro && (
        <div className={`${s.introBox} ${s.introRead}`}>
          <span className={`${s.introHead} ${introAction ? s.introHeadAction : ''}`}><strong>자기소개</strong>{introAction}</span>
          <p className={s.introP}>{owner.intro || '아직 작성한 자기소개가 없어요.'}</p>
        </div>
      )}
      {/* 제목 줄(관심사 N · 가는 선 · 범례) + 전부 색 칩. 남의 방노트에서 나와 겹치는 건 진하게, 겹치는 것이 하나라도 있으면 나머지는 흐리게 (00 공통 5, hotfix-v1 15) */}
      <section className={s.noteInterests} aria-label="관심사">
        <div className={s.noteInterestsHead}>
          <span className={s.noteInterestsTitle}>관심사</span>
          <span className={s.noteInterestsCount}>{owner.interests.length}</span>
          <span className={s.noteRule} aria-hidden />
          {!mine && <span className={s.noteLegend}>나와 같은 관심사</span>}
        </div>
        <div className={s.chipWrap}>
          {owner.interests.map((i) => <InterestChip key={i} label={i} shared={!mine && shared.includes(i)} sr dim={dimOthers && !shared.includes(i)} />)}
        </div>
      </section>
      {children}
      {/* 관통 프로젝트 (KAN-168): Q&A 바로 위. 없으면 칸을 그리지 않음. 주인이 바뀌면 "더 보기"를 접은 채로 다시 */}
      <ProjectLinks key={owner.id} projects={owner.projects ?? []} />
      {owner.qna?.length ? (
        <>
          <h3 className={`display ${s.qnaTitle}`}>Q&amp;A</h3>
          <dl className={`${s.qna} ${s.noteQna}`}>{owner.qna.slice(0, 3).map((q) => <div key={q.q}><dt>{q.q}</dt><dd>{q.a}</dd></div>)}</dl>
        </>
      ) : null}
    </>
  )
}
