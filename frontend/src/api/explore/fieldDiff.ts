/**
 * 탐색을 보고 있는 동안 들판이 바뀐 것을 견줌 (KAN-159). 화면(마을 탐험 · 마을지도 · 미니맵)이 같이 쓰는 순수 함수
 * - 자리 번호는 다시 쓰지 않으므로(명세 05 탐색 1) 자리 번호로 견준다: 없던 번호 = 새로 온 땅굴, 없어진 번호 = 이사 · 탈퇴
 * - 구역 수는 보는 동안 줄이지 않는다 (맨 뒤 번호의 땅굴이 사라져도 들판이 갑자기 좁아지지 않게. 다음에 들어오면 반영)
 */
import type { FieldData, Resident } from '../../data/field'

/** 한 번에 이름을 부르는 새 이웃 수 (넘으면 "N명") */
const NAMED = 1

export interface FieldDiff {
  /** 새로 생긴 남의 땅굴 (자리 번호 순). 내 땅굴은 뺌 */
  added: Resident[]
  /** 사라진 자리 번호 (내 자리 포함) */
  removed: number[]
}

/** 같은 들판의 앞뒤 값을 견줌. 다른 들판이면(층 · 학기를 옮김) null */
export function fieldDiff(before: FieldData, after: FieldData): FieldDiff | null {
  if (before.floor.id !== after.floor.id) return null
  const was = new Set(before.residents.map((r) => r.seat))
  const now = new Set(after.residents.map((r) => r.seat))
  return {
    added: after.residents.filter((r) => !r.mine && !was.has(r.seat)).sort((a, b) => a.seat - b.seat),
    removed: before.residents.filter((r) => !now.has(r.seat)).map((r) => r.seat),
  }
}

/** 새 이웃 토스트 문구. 한 명이면 닉네임, 여럿이면 수. 없으면 null */
export function newcomerToast(added: Resident[]): string | null {
  if (added.length === 0) return null
  if (added.length <= NAMED) return `새 이웃 ${added[0].user.nickname}님이 왔어요`
  return `새 이웃 ${added.length}명이 왔어요`
}

/** 보는 동안의 구역 수: 같은 들판이면 지금까지 본 것보다 줄지 않음. 다른 들판이면 그 들판 값 */
export function steadyZones(seen: { id: string; zones: number } | null, field: FieldData): number {
  return seen && seen.id === field.floor.id ? Math.max(seen.zones, field.zones) : field.zones
}

/**
 * 실시간 소식을 모았다가 한 번만 다시 받기 위한 작은 모음기 (useFieldLive 가 씀. 타이머 · 탭 가려짐은 넣어 받음 → 시험하기 쉽게)
 * - 소식이 오면 wait(ms) 뒤에 한 번 flush. 그 사이 또 오면 같은 flush 에 묶음
 * - 탭이 가려져 있으면 표시만 해 두고, 다시 보이면(visible()) 바로 한 번 flush
 */
export function createBatcher(o: { wait: number; hidden: () => boolean; flush: () => void }) {
  let timer: ReturnType<typeof setTimeout> | null = null
  let dirty = false
  const fire = () => {
    timer = null
    if (!dirty) return
    if (o.hidden()) return // 가려진 동안은 미룸 (visible 에서 다시)
    dirty = false
    o.flush()
  }
  return {
    /** 소식이 옴 */
    hit() {
      dirty = true
      if (timer == null && !o.hidden()) timer = setTimeout(fire, o.wait)
    },
    /** 탭이 다시 보임 */
    visible() {
      if (!dirty || timer != null) return
      dirty = false
      o.flush()
    },
    /** 미뤄 둔 것이 있는지 (시험용) */
    pending: () => dirty,
    stop() { if (timer != null) clearTimeout(timer); timer = null; dirty = false },
  }
}
