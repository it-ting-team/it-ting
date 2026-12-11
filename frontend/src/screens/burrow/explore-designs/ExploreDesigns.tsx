import { lazy, Suspense } from 'react'
import ExploreBurrow from '../ExploreBurrow'
import { useExploreHint } from '../ExploreControls'
import { ExploreViewToggle, useExploreView, useRememberView } from './ViewToggle'
import s from '../Burrow.module.css'

const ExploreMap = lazy(() => import('./ExploreMap'))

export { EXPLORE_VIEWS, type ViewId } from './ViewToggle'

/**
 * /burrow/explore 라우트: 보기 방식을 고름 (ViewToggle.tsx)
 * - 주소 ?design=a|b 가 먼저, 없으면 이 탭에서 마지막으로 고른 것(sessionStorage), 그것도 없으면 마을 탐험.
 *   예전 시안 주소 ?design=c|d 는 마을 탐험으로
 * - 위쪽 "마을 탐험 · 마을지도" 토글은 보기마다 들판 가운데에 그림 (방노트를 펴고 접으면 아래 토글 · 필터와 같이 움직임, KAN-140)
 * - 아래 조작 안내 바는 보기마다 처음 3번 들어올 때만 저절로 보임 (ExploreControls useExploreHint). 이 라우트에 들어올 때 보기마다 한 번 셈
 */
export default function ExploreDesigns() {
  const { view } = useExploreView()
  useRememberView(view)
  const hint = useExploreHint(view)
  return view === 'a' ? <ExploreBurrow hint={hint} /> : (
    <Suspense fallback={<main className={s.page}><ExploreViewToggle /></main>}>
      <ExploreMap hint={hint} />
    </Suspense>
  )
}
