/**
 * 벽 칸 모델을 돔 벽에 붙이기 (KAN-79, 3D 전달본 v3.9 HANDOFF_v3_9.md 3번 7)
 * 벽 칸 위치는 처음 그 칸에 놓은 모델에 맞춰져 있어서, 다른 모델이 들어가면 벽에서 뜨거나 묻힘 (20칸 다트판은 19 ~ 29cm 뜸).
 * 3D 쪽 scripts/measure_wall_fit_v3_9.py 가 실제 돔 · 벽 선반 메시에 대고 칸 · 모델 쌍마다 잰 값(data/wall_fit_v3_9.json)을 그대로 적용:
 * 모델을 칸 원점에서 로컬 X 로 tilt_deg 돌리고(양수 = 윗부분이 방 쪽 = 돔 벽과 나란히), 칸 뒤쪽(로컬 -Z = 돔 벽 쪽)으로 back_m 민다.
 * 모델이 바뀌면 그 스크립트를 다시 돌려 json 을 바꾼다.
 */
import raw from '../data/wall_fit_v3_9.json'

export interface WallFit {
  /** 칸 뒤쪽(돔 벽 쪽)으로 밀 거리 m. 음수 = 앞(방 쪽)으로 당김 (벽에 묻혀 있던 것) */
  back: number
  /** 윗부분을 방 쪽으로 눕힐 각 (라디안). 칸 묶음의 rotation.x (회전 순서 YXZ) */
  tilt: number
}
interface FitRaw { tilt_deg: number; models: Record<string, { back_m: number; gap_min_m: number }> }
export const WALL_FIT_RAW = (raw as { slots: Record<string, FitRaw> }).slots

/** 벽 칸 · 모델 노드의 맞춤. 표에 없으면 null (칸 원점에 똑바로 놓음) */
export function wallFitOf(slot: string, node: string): WallFit | null {
  const s = WALL_FIT_RAW[slot]
  const m = s?.models[node]
  return s && m ? { back: m.back_m, tilt: (s.tilt_deg * Math.PI) / 180 } : null
}

/** pos 에서 칸 뒤쪽(로컬 -Z 를 ry 만큼 돌린 쪽)으로 back 만큼 민 위치. 높이는 그대로 */
export const pushBack = (pos: readonly [number, number, number], ry: number, back: number): [number, number, number] =>
  [pos[0] - Math.sin(ry) * back, pos[1], pos[2] - Math.cos(ry) * back]
