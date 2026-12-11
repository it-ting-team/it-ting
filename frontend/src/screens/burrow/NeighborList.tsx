import type { MouseEvent } from 'react'
import Avatar from '../../components/Avatar'
import { useRegularOwnerIds } from '../../api/explore'
import type { Resident } from '../../data/field'
import { NEIGHBOR_FILTERS, neighborMatch, sharedOf, useNeighborFilter, type NeighborFilter } from './neighborFilter'
import { STAR_PATH } from './RegularToggle'
import n from './ExploreNote.module.css'

/**
 * 이웃 목록 탭 (KAN-147, 예전 마을 지도 팝업의 오른쪽 목록을 옮김)
 * - 맨 위 모두 · 단골 N · 겹치는 관심사 N 필터. 마을지도 위 필터 바와 같은 값 (neighborFilter.ts, 보기를 바꿔도 유지)
 * - 줄마다 아바타 · 이름(단골이면 ★) · 몇 번 자리 · 같은 관심사 N개 · [이동]. 이름 · [이동] = 그 땅굴로 (onGo)
 * - 자리 순서. 겹치는 관심사 필터면 겹치는 것이 많은 순 (같으면 자리 순). 지금 서 있는 땅굴 줄은 강조 (aria-current)
 * - 필터 칩은 위에 남고 목록만 패널 안에서 스크롤
 */
export function NeighborList({ residents, seat, onGo }: { residents: Resident[]; seat: number; onGo: (seat: number, e: MouseEvent) => void }) {
  const [filter, setFilter] = useNeighborFilter()
  const regulars = useRegularOwnerIds()
  const others = residents.filter((r) => !r.mine)
  const count = (f: NeighborFilter) => others.filter((r) => neighborMatch(f, r, regulars)).length
  const list = others.filter((r) => neighborMatch(filter, r, regulars))
    .sort((a, b) => (filter === 'shared' ? sharedOf(b).length - sharedOf(a).length : 0) || a.seat - b.seat)
  const empty = !others.length ? '이 들판엔 아직 이웃이 없어요' : filter === 'regular' ? '이 마을에는 단골 땅굴이 없어요' : '해당하는 땅굴이 없어요'
  return (
    <>
      <div className={n.filters} role="group" aria-label="이웃 거르기">
        {NEIGHBOR_FILTERS.map(([f, name]) => (
          <button key={f} type="button" className={filter === f ? n.fOn : n.f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {name}{f !== 'all' && <span>{count(f)}</span>}
          </button>
        ))}
      </div>
      <ul className={n.list} aria-label="이웃 땅굴 목록">
        {list.length ? list.map((r) => {
          const sh = sharedOf(r).length
          const reg = regulars.includes(r.user.id)
          return (
            <li key={r.seat} aria-current={r.seat === seat ? 'location' : undefined}>
              <Avatar size={30} src={r.user.photo} />
              <span className={n.who}>
                <button type="button" className={n.name} onClick={(e) => onGo(r.seat, e)}>
                  <span className="nick-text">{r.user.nickname}</span>
                  {reg && <><svg className={n.star} width="15" height="15" viewBox="-3.2 -3.2 6.4 6.4" aria-hidden><path d={STAR_PATH} className={n.starFill} strokeWidth={0.22} strokeLinejoin="round" /></svg><span className="sr-only"> (단골)</span></>}
                </button>
                <small>{r.seat}번 자리{sh ? ` · 같은 관심사 ${sh}개` : ''}</small>
              </span>
              <button type="button" className={`btn btn-line ${n.go}`} onClick={(e) => onGo(r.seat, e)} aria-label={`${r.user.nickname}님 땅굴로 이동`}>이동</button>
            </li>
          )
        }) : <li className={n.empty}>{empty}</li>}
      </ul>
    </>
  )
}
