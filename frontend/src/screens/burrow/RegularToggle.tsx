import { useFieldRegular, useRegularOwnerIds } from '../../api/explore'
import type { Resident } from '../../data/field'
import n from './ExploreNote.module.css'

/** 단골 별 모양 (미니맵 별과 같은 path, -3 ~ 3) */
export const STAR_PATH = 'M0 -3 L.9 -.9 L3 -.9 L1.3 .5 L1.9 2.7 L0 1.4 L-1.9 2.7 L-1.3 .5 L-3 -.9 L-.9 -.9 Z'

/**
 * 탐색 방노트의 단골 버튼 (KAN-147). 남의 땅굴일 때만 자기소개 제목 줄 오른쪽 끝에 (RoomNoteBody introAction)
 * - 담기 전: "☆ 단골" 작은 버튼 → 누르면 동그라미 버튼 안 노란 채운 별 + 토스트 "단골 땅굴에 추가됐어요"
 * - 다시 누르면 빼고 "☆ 단골" + 토스트 "단골 땅굴에서 뺐어요"
 * - 내 단골 목록 캐시(GET /me/regular-burrows)를 바로 바꿔서 지도 별 · 필터 숫자 · 단골 땅굴 목록이 같이 바뀜.
 *   실패하면 되돌리고 토스트를 닫은 뒤 "단골을 바꾸지 못했어요" (useFieldRegular)
 */
export function RegularToggle({ resident, onToast }: { resident: Resident; onToast?: (msg: string | null) => void }) {
  const regulars = useRegularOwnerIds()
  const reg = useFieldRegular()
  const on = regulars.includes(resident.user.id)
  const burrowId = resident.burrowId
  if (!burrowId) return null
  const click = () => {
    const next = !on
    // 같은 땅굴의 앞 요청이 끝날 때까지는 보내지 않음 (탭을 오가 버튼이 다시 그려져도, useFieldRegular). 보냈을 때만 토스트
    if (!reg.set({ burrowId, owner: resident.user }, next, { onError: () => onToast?.(null) })) return
    onToast?.(next ? '단골 땅굴에 추가됐어요' : '단골 땅굴에서 뺐어요')
  }
  const label = on ? '단골 땅굴에서 빼기' : '단골 땅굴에 추가'
  return (
    <button type="button" className={on ? n.regOn : n.regOff} aria-pressed={on} aria-label={label} title={label} onClick={click}>
      {on ? (
        <svg width="16" height="16" viewBox="-3.4 -3.4 6.8 6.8" aria-hidden>
          <path d={STAR_PATH} className={n.starFill} strokeWidth={0.45} strokeLinejoin="round" />
        </svg>
      ) : <><span aria-hidden>☆</span>단골</>}
    </button>
  )
}
