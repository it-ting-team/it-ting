import { useSyncExternalStore } from 'react'
import type { Resident } from '../../data/field'

/**
 * 이웃 필터: 모두 · 단골 · 겹치는 관심사 (KAN-147)
 * - 마을 탐험 · 마을지도가 같은 값을 씀. 보기를 오가도 유지 (마을 탐험은 이웃 목록만 거르고, 마을지도는 위 필터 바 · 지도 강조도 같이)
 * - 이 탭에서만 기억 (sessionStorage, 막힌 곳에서는 메모리. ViewToggle 의 보기 기억과 같은 방식)
 */
export type NeighborFilter = 'all' | 'regular' | 'shared'
export const NEIGHBOR_FILTERS: [NeighborFilter, string][] = [['all', '모두'], ['regular', '단골'], ['shared', '겹치는 관심사']]

const KEY = 'digul.neighborFilter'
const isFilter = (v: string | null): v is NeighborFilter => v === 'all' || v === 'regular' || v === 'shared'
let mem: NeighborFilter | null = null
const subs = new Set<() => void>()

function read(): NeighborFilter {
  if (mem) return mem
  try { const v = sessionStorage.getItem(KEY); if (isFilter(v)) return (mem = v) } catch { /* 저장소 없음 */ }
  return 'all'
}
export function setNeighborFilter(f: NeighborFilter) {
  mem = f
  try { sessionStorage.setItem(KEY, f) } catch { /* 저장소 없음: 메모리로 */ }
  subs.forEach((cb) => cb())
}
/** 테스트용: 처음 값으로 */
export function resetNeighborFilter() {
  mem = null
  try { sessionStorage.removeItem(KEY) } catch { /* 저장소 없음 */ }
  subs.forEach((cb) => cb())
}
const subscribe = (cb: () => void) => { subs.add(cb); return () => { subs.delete(cb) } }

export function useNeighborFilter(): [NeighborFilter, (f: NeighborFilter) => void] {
  return [useSyncExternalStore(subscribe, read, () => 'all' as const), setNeighborFilter]
}

/** 나와 같은 관심사 (서버의 isShared). 내 땅굴은 없음 */
export const sharedOf = (r: Resident) => (r.mine ? [] : r.shared ?? [])

/** 필터에 맞는지 (내 땅굴은 따지지 않음: 목록에 없고, 지도에서는 늘 진하게) */
export function neighborMatch(f: NeighborFilter, r: Resident, regulars: string[]): boolean {
  if (f === 'regular') return regulars.includes(r.user.id)
  if (f === 'shared') return sharedOf(r).length > 0
  return true
}
