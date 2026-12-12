import { useEffect, useRef, type ReactNode } from 'react'
import SceneCanvas from './SceneCanvas'
import { mountRoomScene, type RoomSceneHandle } from './roomScene'
import { quality, type SceneHandle } from './engine'
import { mountRoomWorker, workerRenderSupported } from './worker/roomWorkerHost'
import type { FurnChoice } from '../data/myBurrow'
import type { RoomStyle } from '../data/roomStyle'
import { currentSeason } from '../data/season'

/** D 시험판: 저사양 + 실험실 D 면 Worker 에서 그림 (안 되면 원래대로) */
const wantWorker = () => { const q = quality(); return q.level === 'low' && !!q.lab?.D && workerRenderSupported() }

/** 땅굴 방 3D (RoomView 가 React.lazy 로 불러옴 → three.js 는 별도 청크) */
export default function RoomCanvas({ ownerId, interests, wallpaper, still, hostName, hostWorn, noVisitor, worn, mailbox, onMailbox, focusX, className, label, onReady, overlay, furniture, paused, fx, getStyle }: {
  /** 처음 고른 가구 (그 뒤 바뀌는 건 handle.setFurniture) */
  furniture?: FurnChoice
  /** 장면을 만들 때 입힐 꾸미기 값 (data/roomLook.ts style, 그 뒤 바뀌는 건 handle.setStyle). 만드는 순간의 값을 읽으려고 함수로 받음 */
  getStyle?: () => RoomStyle | null
  ownerId: string
  /** 남의 땅굴이면 집주인 닉네임 (집주인 두더지가 나옴) */
  hostName?: string
  hostWorn?: string[]
  /** 방문 두더지 없이 집주인만 (견본 방) */
  noVisitor?: boolean
  /** 처음 착용 (그 뒤 바뀌는 건 handle.setWorn) */
  worn?: string[]
  interests?: string[]
  /** 벽지 id (data/wallpapers.ts). 없으면 관심사로 정함 */
  wallpaper?: string
  /** 연출 없이 다 차려진 방 (roomScene still) */
  still?: boolean
  /** 우체통 처음 상태: 새 방명록 있음 (그 뒤 바뀌는 건 handle.setMailbox) */
  mailbox?: boolean
  /** 우체통을 누름 */
  onMailbox?: () => void
  focusX: number
  className?: string
  label?: string
  onReady?: (handle: SceneHandle) => void
  /** 장면 위 UI (SceneCanvas overlay) */
  overlay?: ReactNode
  /** 안 보이는 동안 그리기 멈춤 (SceneCanvas paused) */
  paused?: boolean
  /** 관심사 이펙트 (roomScene fx, docs/interest-effects.md) */
  fx?: { viewer?: string[] }
}) {
  // 관심사가 바뀌어도 장면을 다시 만들지 않고 방 배치만 다시 계산 (새 관심사의 소품만 떨어짐). Worker 시험판은 손잡이가 없어 예전처럼 다시 만듦.
  // 벽지가 바뀌어도(꾸미기 모드에서 고름 · 대표 관심사 대분류가 달라짐) 장면을 그대로 두고 벽지 타일만 갈아 끼움 (handle.setWallpaper, KAN-161).
  // 예전에는 deps 의 wallpaper 로 장면을 다시 만들어서, 꾸미기에서 벽지를 고를 때마다 방이 처음부터 다시 차려졌음. Worker 시험판은 지금도 deps 로 다시 만듦
  const live = !wantWorker()
  // 계절 장식(12월 트리, KAN-149): 장면을 만들 때 한 번 정함. Worker 는 주소를 못 읽어서 여기서 정해 넘김
  const season = currentSeason()
  const handleRef = useRef<RoomSceneHandle | null>(null)
  useEffect(() => { handleRef.current?.setInterests?.(interests ?? []) }, [interests?.join(',')]) // eslint-disable-line react-hooks/exhaustive-deps
  // 장면을 만들 때는 그때의 wallpaper 를 쓰므로(mount), 여기서는 그 뒤에 바뀐 것만 넘김 (같은 값이면 장면이 무시)
  useEffect(() => { if (live && wallpaper) handleRef.current?.setWallpaper?.(wallpaper) }, [live, wallpaper])
  return (
    <SceneCanvas
      deps={`${ownerId}|${hostName ?? ''}|${noVisitor ? 1 : 0}|${live ? '' : (interests ?? []).join(',')}|${live ? '' : wallpaper ?? ''}|${still ? 1 : 0}|${season ?? ''}`}
      mount={(el, fx0) => {
        const o = { ownerId, interests, wallpaper, hostName, hostWorn, noVisitor, worn, still, mailbox, onMailbox, focusX: fx0, furniture, fx, style: getStyle?.() ?? undefined, season }
        return wantWorker() ? mountRoomWorker(el, o, () => mountRoomScene(el, o)) : mountRoomScene(el, o)
      }}
      focusX={focusX}
      className={className}
      label={label}
      onReady={(h) => { handleRef.current = h as RoomSceneHandle; onReady?.(h) }}
      overlay={overlay}
      paused={paused}
    />
  )
}
