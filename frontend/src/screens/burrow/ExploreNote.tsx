import { useId, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import type { Resident } from '../../data/field'
import { NoteReopenButton, RoomNoteBody, useNotePanel } from './RoomNote'
import { NeighborList } from './NeighborList'
import { RegularToggle } from './RegularToggle'
import s from './Burrow.module.css'
import x from './Explore.module.css'
import n from './ExploreNote.module.css'

/**
 * 탐색 오른쪽 패널: 마을 탐험(ExploreBurrow)과 마을지도(explore-designs/ExploreMap)가 같이 씀 (KAN-125, 명세 05 탐색 3 · 4 · 7)
 * - 카드 왼쪽 바깥에 공책 인덱스 탭 두 개 (KAN-147): 위 [방노트] · 아래 [이웃 목록]. 고른 탭은 카드와 같은 색으로 이어지고, 안 고른 탭은 한 톤 어두운 베이지로 카드 뒤에 깔림.
 *   카드 폭(340)은 그대로, 탭만큼 왼쪽으로 튀어나옴. 키보드: ↑↓ · Home · End 로 옮기면 바로 그 탭 (탭 안의 ↑↓는 들판 이동 키로 가지 않음, lib/a11y isTypingTarget)
 * - 방노트 탭: 제목("○○님 땅굴" / "내 땅굴") → 프로필 → 자기소개(남의 땅굴이면 제목 줄 오른쪽에 단골 버튼) → 관심사 → 땅굴 놀러가기 Enter → Q&A
 * - 이웃 목록 탭: 제목 "서울-6층 이웃" + 모두 · 단골 · 겹치는 관심사 필터 + 목록. [이동] · 이름 = 그 땅굴로 + 방노트 탭
 * - 접힌 동안은 오른쪽 위 버튼 하나 "방노트 | 이웃 목록". 어디를 눌러도 방노트 탭으로 펼침
 * - 서 있던 땅굴이 보는 동안 사라지면(gone, KAN-159) 방노트 탭에 "이 땅굴은 이사 갔어요". 들어가기 버튼은 없음
 */

export type NoteTab = 'note' | 'neighbors'
const TABS: [NoteTab, string][] = [['note', '방노트'], ['neighbors', '이웃 목록']]

/** 접고 펼치기(useNotePanel) + 고른 탭. 펼칠 때는 늘 방노트 탭부터 */
export function useExploreNotePanel(initialOpen: boolean, initialTab: NoteTab = 'note') {
  const panel = useNotePanel(initialOpen)
  const [tab, setTab] = useState<NoteTab>(initialTab)
  return {
    ...panel,
    tab,
    setTab,
    /** 접기 · 펼치기 버튼. 펼치면 방노트 탭 */
    toggle: (next: boolean, e: MouseEvent) => { if (next) setTab('note'); panel.toggle(next, e) },
    /** 땅굴을 눌렀을 때: 접혀 있으면 방노트 탭으로 펼침, 펼쳐 있으면 보던 탭 그대로 (KAN-125 · KAN-147) */
    show: () => { if (!panel.open) { setTab('note'); panel.show() } },
  }
}
export type ExploreNotePanel = ReturnType<typeof useExploreNotePanel>

export interface NeighborProps {
  /** 들판의 땅굴 전부 (내 땅굴은 목록에서 뺌) */
  residents: Resident[]
  /** 들판 이름 (예: 서울-6층) */
  label: string
  /** 지금 서 있는 자리 (목록에서 강조) */
  seat: number
  /** 그 땅굴로 (마을 탐험은 점프, 마을지도는 걸어감) */
  onGo: (seat: number) => void
}

export function ExploreNote({ panel, here, gone, onEnter, disabled, neighbors, onToast }: {
  panel: ExploreNotePanel
  here: Resident | undefined
  /** 서 있던 땅굴이 보는 동안 사라짐 (이사 · 탈퇴, KAN-159). here 가 없을 때 빈 들판 문구 대신 알림 */
  gone?: boolean
  onEnter: () => void
  disabled?: boolean
  neighbors: NeighborProps
  /** 단골 버튼 토스트 (null 이면 닫음) */
  onToast?: (msg: string | null) => void
}) {
  const id = useId()
  const tabEls = useRef<(HTMLButtonElement | null)[]>([])
  // 고른 탭은 따로 꺼내 둠 (panel 에는 ref 가 같이 들어 있어 panel.tab 을 그리는 중에 읽으면 React 린트가 ref 읽기로 봄)
  const { tab, setTab, foldBtn, openBtn } = panel
  if (!panel.open) {
    return (
      <NoteReopenButton ref={openBtn} onClick={(e) => panel.toggle(true, e)}>
        {/* 사이 띄어쓰기: 읽어 주는 이름이 "방노트 이웃 목록"이 되게 (구분선은 숨김) */}
        <span>방노트</span>{' '}<i className={n.divider} aria-hidden />{' '}<span>이웃 목록</span>
      </NoteReopenButton>
    )
  }

  const pickTab = (i: number) => {
    const t = TABS[(i + TABS.length) % TABS.length]
    setTab(t[0])
    tabEls.current[TABS.indexOf(t)]?.focus()
  }
  const onTabKey = (e: KeyboardEvent) => {
    const now = TABS.findIndex(([t]) => t === tab)
    const to = ({ ArrowDown: now + 1, ArrowUp: now - 1, Home: 0, End: TABS.length - 1 } as Record<string, number>)[e.key]
    if (to === undefined) return
    e.preventDefault()
    pickTab(to)
  }
  /** 목록에서 고름 → 그 땅굴로 + 방노트 탭. 키보드로 눌렀으면 방노트 탭으로 초점 (마우스면 그대로 둬서 Enter 가 땅굴 들어가기로) */
  const go = (seat: number, e: MouseEvent) => {
    setTab('note')
    neighbors.onGo(seat)
    if (e.detail === 0) requestAnimationFrame(() => tabEls.current[0]?.focus())
  }

  const owner = here?.user
  const mine = !!here?.mine
  // 나와 같은 관심사 (서버의 isShared)
  const shared = owner && !mine ? here?.shared ?? [] : []
  const title = tab === 'neighbors'
    ? `${neighbors.label} 이웃`
    : !owner ? (gone ? '빈 자리' : '빈 들판') : mine ? '내 땅굴' : <><span className="nick-text">{owner.nickname}</span>님 땅굴</>

  return (
    <div className={n.dock}>
      <div role="tablist" aria-orientation="vertical" aria-label="방노트 보기" className={n.tabs} onKeyDown={onTabKey}>
        {TABS.map(([t, name], i) => (
          <button key={t} ref={(el) => { tabEls.current[i] = el }} type="button" role="tab" id={`${id}-tab-${t}`} aria-controls={`${id}-panel`}
            aria-selected={tab === t} tabIndex={tab === t ? 0 : -1} className={n.tab} onClick={() => setTab(t)}>
            {name}
          </button>
        ))}
      </div>
      <aside className={n.card} aria-label="방노트">
        <div className={s.panelHead}>
          <h2 className="display">{title}</h2>
          <button ref={foldBtn} className="link-accent" onClick={(e) => panel.toggle(false, e)} aria-expanded="true">접기 ›</button>
        </div>
        <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${tab}`} className={s.noteBody}>
          {tab === 'neighbors' ? (
            <NeighborList residents={neighbors.residents} seat={neighbors.seat} onGo={go} />
          ) : owner && here ? (
            <RoomNoteBody owner={owner} shared={shared} mine={mine} introAction={!mine && here.burrowId ? <RegularToggle resident={here} onToast={onToast} /> : undefined}>
              {/* 관심사 바로 아래 · Q&A 위 */}
              <button className={`btn btn-cta ${x.noteEnter}`} onClick={onEnter} disabled={disabled}>
                {mine ? '내 땅굴 들어가기' : '땅굴 놀러가기'} <kbd className={x.kbd}>Enter</kbd>
              </button>
            </RoomNoteBody>
          ) : gone ? (
            <p className={x.panelEmpty} role="status">이 땅굴은 이사 갔어요. 다른 땅굴로 옮겨 가 보세요.</p>
          ) : (
            <p className={x.panelEmpty}>이 들판엔 아직 땅굴이 없어요. 사다리를 누르거나 왼쪽 위 캠퍼스-층 버튼으로 다른 들판에 가 보세요.</p>
          )}
        </div>
      </aside>
    </div>
  )
}
