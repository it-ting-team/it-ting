/*
 * 탐색 들판 3D(holeField.ts)의 자리 판단: 배정이 바뀔 때 어느 구멍을 남길지, 방향키로 어느 구멍에 갈지 (KAN-159).
 * three.js 를 불러오지 않는다. 3D 장면은 WebGL 이 있어야 돌아서, 판단만 여기 두고 단위 테스트로 본다 (tests/explore-field-seats-kan159.test.ts)
 *
 * 지킬 것 (명세 05 탐색 1): 내 두더지가 서 있는 땅굴이 사라지면 그 입구는 두더지가 다른 땅굴로 옮길 때까지 남는다.
 * 배정이 바뀌는 때마다 같은 함수로 정한다:
 *   장면을 만들 때 (화면이 keepSeat 을 넘김: 같은 들판의 장면을 다시 만듦)   keptSeatAtStart
 *   불러오는 중 (구멍을 놓기 전에 setOccupied 가 옴)                          keptSeatWhileLoading
 *   불러온 뒤 (바로 놓거나, 점프 · 줌이 끝난 뒤 미뤄 둔 것을 놓을 때)          keptSeatAfter(서 있는 자리, 지금 구멍이 있나, …)
 */
export type Dir = 'up' | 'down' | 'left' | 'right'
export interface SeatPos { seat: number; x: number; z: number }

/**
 * 배정이 바뀐 뒤 남겨 둘 구멍 (없으면 null).
 * 두더지가 서 있는 자리(stand)에 구멍이 있었는데(hadHole) 새 배정(occupied)에서 빠졌으면 그 자리.
 * 내 자리(mySeat)는 배정과 상관없이 늘 구멍이라 남길 것이 없다. 구멍이 없던 자리(빈 들판의 사다리 옆, 0)는 남기지 않는다
 */
export function keptSeatAfter(stand: number, hadHole: boolean, occupied: readonly number[], mySeat: number | null): number | null {
  return hadHole && stand !== mySeat && !occupied.includes(stand) ? stand : null
}

/** 장면을 만들 때: 화면이 넘긴 keepSeat 이 처음 서는 자리일 때만 남긴다 (서 있지 않은 자리는 남기지 않음) */
export function keptSeatAtStart(startSeat: number, keepSeat: number | null | undefined, occupied: readonly number[], mySeat: number | null): number | null {
  return keepSeat != null && keepSeat === startSeat ? keptSeatAfter(startSeat, true, occupied, mySeat) : null
}

/**
 * 불러오는 중(구멍을 놓기 전)에 배정이 바뀜: 구멍이 아직 없어서 "서 있는 자리가 앞 배정에 있었나 · 이미 남기기로 했나"로 구멍이 있었는지를 정한다.
 * 처음 서는 자리의 땅굴이 불러오는 사이 사라져도 장면은 그 구멍을 만들고 두더지를 거기에 세운다 (전에는 사다리 옆에 서고 방향키가 막혔음, PR #180 리뷰).
 * 이어서 배정이 또 바뀌어도 남긴 채이고, 그 자리에 땅굴이 다시 생기면 남길 것이 없어진다
 */
export function keptSeatWhileLoading(stand: number, prevOccupied: readonly number[], prevKept: number | null, occupied: readonly number[], mySeat: number | null): number | null {
  return keptSeatAfter(stand, prevOccupied.includes(stand) || prevKept === stand, occupied, mySeat)
}

/**
 * 방향키: from 에서 화면 기준 그 방향 ±45° 안의 가장 가까운 구멍 (없으면 null). 위 = -z, 오른쪽 = +x (카메라가 좌우로 돌지 않음).
 * 거리가 비슷하면 방향이 더 곧은 쪽 (각도 1° 당 2cm 가산). skip = 서 있는 자리.
 * from 은 서 있는 구멍이고, 구멍 위가 아니면(빈 들판의 사다리 옆에 서 있다가 첫 땅굴이 생김) 두더지가 있는 곳
 */
export function holeInDir(holes: Iterable<SeatPos>, from: { x: number; z: number }, skip: number, dir: Dir): number | null {
  const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir]
  let best: number | null = null, bd = Infinity
  for (const h of holes) {
    if (h.seat === skip) continue
    const vx = h.x - from.x, vz = h.z - from.z, len = Math.hypot(vx, vz)
    if (len < 1e-6) continue
    const cos = (vx * d[0] + vz * d[1]) / len
    if (cos < Math.SQRT1_2 - 1e-6) continue // ±45° 밖
    const score = len + (1 - cos) * 6
    if (score < bd) { bd = score; best = h.seat }
  }
  return best
}
