/**
 * 관리자가 연 새 학기 (목 서버 전용, 메모리에만 둠 → 새로고침하면 처음 상태).
 * 목 데이터의 들판은 "이번 학기"와 "지난 학기" 두 개뿐이라(data/field.ts), 학기를 열면 들판을 새로 만들지 않고
 * 두 들판의 이름을 한 학기씩 뒤로 민다: 이번 학기 들판이 새 학기, 지난 학기 들판이 방금까지의 학기가 된다.
 * 내 땅굴은 지난 학기 들판에 놓여 "새 학기를 아직 고르지 않은 계정"이 된다 (startNewTermDemo)
 */
let opened = 0
/** 지금까지 연 학기 수 */
export const openedTermCount = () => opened
export function addOpenedTerm() { opened += 1 }
export function resetOpenedTerms() { opened = 0 }
/** 학기를 n 반기 뒤로 민 값 */
export function shiftTerm(year: number, half: 1 | 2, n: number): { year: number; half: 1 | 2 } {
  const index = year * 2 + (half - 1) + n
  return { year: Math.floor(index / 2), half: (index % 2 === 0 ? 1 : 2) }
}
