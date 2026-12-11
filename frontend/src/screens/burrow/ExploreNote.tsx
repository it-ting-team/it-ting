import type { Resident } from '../../data/field'
import { NotePanel, RoomNoteBody, type NotePanelState } from './RoomNote'
import x from './Explore.module.css'

/**
 * 탐색 방노트: 마을 탐험(ExploreBurrow)과 마을지도(explore-designs/ExploreMap)가 같이 씀 (KAN-125, 명세 05 탐색 3 · 7)
 * - 제목("○○님 땅굴" / "내 땅굴") → 프로필 → 자기소개 → 관심사(칩, 겹치는 것 강조 + "나와 같은 관심사") → 땅굴 놀러가기 Enter → Q&A
 * - 내 땅굴이면 버튼이 "내 땅굴 들어가기". Enter 키로 들어가는 것은 각 화면의 keydown 이 맡음
 * - 접힌 동안은 오른쪽 위 "방노트" 버튼만 (RoomNote 의 NotePanel)
 */
export function ExploreNote({ panel, here, onEnter, disabled }: { panel: NotePanelState; here: Resident | undefined; onEnter: () => void; disabled?: boolean }) {
  const owner = here?.user
  const mine = !!here?.mine
  // 나와 같은 관심사 (서버의 isShared)
  const shared = owner && !mine ? here?.shared ?? [] : []
  return (
    <NotePanel panel={panel} title={!owner ? '빈 들판' : mine ? '내 땅굴' : <><span className="nick-text">{owner.nickname}</span>님 땅굴</>}>
      {owner ? (
        <RoomNoteBody owner={owner} shared={shared} mine={mine}>
          {/* 관심사 바로 아래 · Q&A 위 */}
          <button className={`btn btn-cta ${x.noteEnter}`} onClick={onEnter} disabled={disabled}>
            {mine ? '내 땅굴 들어가기' : '땅굴 놀러가기'} <kbd className={x.kbd}>Enter</kbd>
          </button>
        </RoomNoteBody>
      ) : (
        <p className={x.panelEmpty}>이 들판엔 아직 땅굴이 없어요. 사다리를 누르거나 왼쪽 위 캠퍼스-층 버튼으로 다른 들판에 가 보세요.</p>
      )}
    </NotePanel>
  )
}
