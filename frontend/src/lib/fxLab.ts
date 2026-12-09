/*
 * 관심사 이펙트 (docs/interest-effects.md)
 * - 2026-12-09 사용자 결정 (hotfix-v1 12): 사용자가 켜고 끄는 기능(✨ 이펙트 패널 · 저장값 · ?fx= 주소 손잡이 · 묶음)을 없애고,
 *   남길 이펙트 9개만 늘 켠다. 나머지 14개(관심사 한 줄 요약 · 관심사 숨결 · 가장 드문 관심사 · 두더지가 알아챔 · 대표 관심사 빛줄기 ·
 *   말 걸어도 돼요 반딧불 · 옆 땅굴 이정표 · 관심사 등불 · 잘 맞는 이웃 신호 · 드문 관심사 반짝 · 접속 중이면 활발 · 동네 이름표 ·
 *   미니맵 ♥ · 관심사 연기)는 그리는 코드까지 지웠다.
 * - 2026-12-10 (hotfix-v1 · KAN-121 합침): 팀 피드백(떠 있는 게 너무 많음)으로 나와 같은 관심사(r_shared, "♥ 나도 캠핑" 배지 · 하트 · 가구 빛)도 지워
 *   땅굴 4개 + 들판 4개, 8개만 남았다.
 * - 그리는 쪽(three/interestFx, screens/burrow/Minimap)은 fxOn 으로 묻는다. 이제 늘 같은 값이라 구독할 것이 없다
 */

export type FxArea = 'room' | 'field'
export type FxId =
  | 'r_rollcall' | 'r_card' | 'r_poke' | 'r_greet'
  | 'f_bubble' | 'f_expand' | 'f_shared' | 'f_minimap'

export interface FxDef {
  id: FxId
  area: FxArea
  name: string
  desc: string
  /** 남의 땅굴에서만 보임 같은 조건 */
  note?: string
}

/** 늘 켜는 이펙트 (설명은 docs/interest-effects.md 와 같은 이름) */
export const FX_DEFS: FxDef[] = [
  // 땅굴
  { id: 'r_rollcall', area: 'room', name: '입장 이름표', desc: '들어오면 관심사 가구마다 "음악 · 피아노" 이름표가 차례로 퐁 떴다가 사라짐' },
  { id: 'r_card', area: 'room', name: '관심사 카드', desc: '가구에 마우스를 올리면 관심사 이름 · 고른 사람 수 · 드문 정도 · 말 걸기 한마디' },
  { id: 'r_poke', area: 'room', name: '누르면 관심사 톡', desc: '관심사 가구를 누르면 그 관심사 입자가 한 움큼 터짐 (피아노 → 음표, 이젤 → 물감 …)' },
  { id: 'r_greet', area: 'room', name: '인사하면 겹치는 관심사', desc: '👋 인사하면 두 두더지 사이로 겹치는 관심사가 튀어 오르고 "캠핑 이야기 해 볼까요?"', note: '남의 땅굴에서만' },
  // 탐색 들판
  { id: 'f_bubble', area: 'field', name: '대표 관심사 말풍선', desc: '구멍마다 대표 관심사 아이콘 말풍선 (멀리서도 한눈에)' },
  { id: 'f_expand', area: 'field', name: '가까이 가면 펼쳐짐', desc: '두더지 가까운 땅굴은 말풍선이 관심사 3개로 펼쳐지고 첫 관심사는 이름까지' },
  { id: 'f_shared', area: 'field', name: '겹치는 관심사 고리', desc: '나와 겹치는 관심사가 있는 구멍에 고리가 맥박치듯 퍼짐 + ♥ 개수' },
  { id: 'f_minimap', area: 'field', name: '미니맵 관심사 색', desc: '미니맵의 땅굴 점을 대표 관심사 색으로' },
]

const ON: ReadonlySet<FxId> = new Set(FX_DEFS.map((d) => d.id))

/** 이 이펙트를 그리는지. 남긴 이펙트는 늘 켜져 있다 */
export const fxOn = (id: FxId) => ON.has(id)
