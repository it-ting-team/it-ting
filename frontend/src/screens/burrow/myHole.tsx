/**
 * 들판 · 미니맵 · 마을지도에서 내 구멍에 붙는 이름표 (hotfix-v1 14): 글자 "내 땅굴" 대신 집 이모티콘.
 * 화면 읽기에는 "내 땅굴"로 읽힘
 */
export const MY_HOLE_EMOJI = '🏠'

export function MyHoleMark() {
  return <span role="img" aria-label="내 땅굴">{MY_HOLE_EMOJI}</span>
}
