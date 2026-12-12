import { useEffect, useRef } from 'react'
import SceneCanvas from './SceneCanvas'
import { mountHoleField, type HoleFieldEvents, type HoleFieldHandle } from './holeField'
import { stillFor } from './stills'
import type { HoleFx } from '../data/interestFx'
import type { ZoomLevel } from './fieldCam'

/** 장면에 넘긴 배정 · 이펙트 값이 내용까지 같은지 (들판을 다시 받으면 배열은 늘 새로 만들어져서 내용으로 견줌) */
const seatsKey = (occupied: number[], fx: HoleFx[] | undefined) => `${occupied.join(',')}|${fx ? JSON.stringify(fx) : ''}`

/**
 * 탐색 들판 3D (ExploreBurrow 가 React.lazy 로 불러옴).
 * deps(fieldKey: 들판 id + 구역 수 + 내 자리)가 바뀌면 장면을 새로 만든다. 이벤트는 ref 로 늘 최신 함수를 부름.
 * 같은 장면에서 배정된 자리(occupied) · 관심사 이펙트(fx)만 바뀌면 장면을 새로 만들지 않고 handle.setOccupied 로 구멍만 다시 놓는다 (KAN-159)
 */
export default function HoleFieldCanvas({ fieldKey, occupied, zones, mySeat, startSeat, keepSeat, worn, focusX, events, onReady, className, label, fx, crop, zoom }: {
  fieldKey: string
  occupied: number[]
  zones: number
  mySeat: number | null
  /** 장면을 만들 때 두더지가 설 자리 (장면을 새로 만들 때만 읽음) */
  startSeat: number
  /** 배정에 없어도 구멍으로 남길 자리: 보는 동안 사라진 땅굴에 두더지가 서 있음 (장면을 새로 만들 때만 읽음, holeField keepSeat) */
  keepSeat?: number | null
  worn: string[]
  focusX: number
  events: HoleFieldEvents
  onReady?: (h: HoleFieldHandle) => void
  className?: string
  label?: string
  /** 관심사 이펙트 자리 정보 (holeField fx) */
  fx?: HoleFx[]
  /** 이 층 작물 테마 id (v3.10, data/field.ts cropOf) */
  crop?: string
  /** 처음 줌 단계 (장면을 새로 만들 때만 읽음. 바꾸려면 handle.zoom) */
  zoom?: ZoomLevel
}) {
  const ev = useRef(events)
  ev.current = events
  const init = useRef({ occupied, zones, mySeat, startSeat, keepSeat, worn, fx, crop, zoom })
  init.current = { occupied, zones, mySeat, startSeat, keepSeat, worn, fx, crop, zoom }
  /** 지금 장면과 그 장면에 마지막으로 넘긴 배정 · 이펙트 */
  const live = useRef<{ handle: HoleFieldHandle; key: string } | null>(null)
  useEffect(() => {
    const now = live.current
    if (!now) return
    const key = seatsKey(occupied, fx)
    if (key === now.key) return
    now.key = key
    now.handle.setOccupied(occupied, fx)
  }, [occupied, fx])
  return (
    <SceneCanvas
      deps={fieldKey}
      mount={(el, fx) => mountHoleField(el, {
        focusX: fx, ...init.current,
        events: {
          onStand: (s) => ev.current.onStand?.(s),
          onMove: (a, b) => ev.current.onMove?.(a, b),
          onHover: (s, x, y) => ev.current.onHover?.(s, x, y),
          onLadder: () => ev.current.onLadder?.(),
          onAnchor: (x, y, v) => ev.current.onAnchor?.(x, y, v),
          onZoom: (lv) => ev.current.onZoom?.(lv),
          onCamera: (x, z) => ev.current.onCamera?.(x, z),
        },
      })}
      focusX={focusX}
      className={className}
      label={label}
      onReady={(h) => {
        // 새 장면은 방금 init 값으로 만들었음 (SceneCanvas 의 effect 가 이 컴포넌트의 effect 보다 먼저 돎 → 같은 값을 다시 넘기지 않음)
        live.current = { handle: h as HoleFieldHandle, key: seatsKey(init.current.occupied, init.current.fx) }
        onReady?.(h as HoleFieldHandle)
      }}
      fallback={stillFor('field')}
    />
  )
}
