import { useEffect } from 'react'
import { useSearchParams } from '@/lib/nav'
import SegmentToggle from '../../../components/SegmentToggle'
import d from './designs.module.css'

/** 탐색 보기 방식 (05 탐색, hotfix-v1 11): 마을 탐험(3D 들판 점프) · 마을지도(2D 지도). 둘 다 같은 들판 API */
export const EXPLORE_VIEWS = [
  { id: 'a', name: '마을 탐험', desc: '3D 들판에서 구멍에서 구멍으로 점프' },
  { id: 'b', name: '마을지도', desc: '층 전체를 2D 지도로, 두더지가 길을 따라 걸어감' },
] as const
export type ViewId = (typeof EXPLORE_VIEWS)[number]['id']

const KEY = 'digul.exploreDesign'
const isView = (v: string | null): v is ViewId => !!v && EXPLORE_VIEWS.some((x) => x.id === v)
// 메모리에도 들고 있음 (sessionStorage 가 막힌 곳에서도 한 페이지 안에서는 이어지게, data/interests 와 같은 방식)
let mem: ViewId | null = null
function stored(): ViewId | null { try { const v = sessionStorage.getItem(KEY); if (isView(v)) return v } catch { /* 저장소 없음 */ } return mem }
function store(v: ViewId) { mem = v; try { sessionStorage.setItem(KEY, v) } catch { /* 저장소 없음: 메모리와 주소의 ?design= 로 */ } }

/**
 * 지금 보기 방식과 바꾸기
 * - 주소 ?design=a|b 가 먼저, 없으면 이 탭에서 마지막으로 고른 것(sessionStorage), 그것도 없으면 마을 탐험. 예전 시안 주소 ?design=c|d 는 마을 탐험으로
 * - 바꿔도 주소의 들판·자리는 그대로라 같은 땅굴에서 다른 보기로 넘어감
 */
export function useExploreView() {
  const [params, setParams] = useSearchParams()
  const q = params.get('design')
  const view: ViewId = isView(q) ? q : q ? 'a' : stored() ?? 'a'
  const pick = (id: ViewId) => {
    store(id)
    setParams((p) => { const n = new URLSearchParams(p); n.set('design', id); n.delete('modal'); return n }, { replace: true })
  }
  return { view, pick }
}

/** 고른 보기를 이 탭에 기억 (라우트에서 한 번) */
export function useRememberView(view: ViewId) {
  useEffect(() => { store(view) }, [view])
}

const ITEMS = EXPLORE_VIEWS.map((x) => ({ id: x.id, label: x.name, title: x.desc }))

/**
 * 위쪽 가운데 "마을 탐험 · 마을지도" 토글. 아래 "내 땅굴 · 탐색"과 같은 모양(SegmentToggle, KAN-140).
 * 들판 가운데(left = 방노트를 뺀 가운데)에 맞춰 아래 토글 · 필터와 줄을 맞춤
 */
export function ExploreViewToggle({ left = 0.5 }: { left?: number }) {
  const { view, pick } = useExploreView()
  return (
    <SegmentToggle items={ITEMS} value={view} onChange={pick} label="탐색 보기 방식" className={d.viewToggle} style={{ left: `${left * 100}%` }} />
  )
}
