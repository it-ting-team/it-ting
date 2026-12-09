/**
 * 대표 관심사 = 내 관심사 목록의 맨 앞 (00 공통 5). 땅굴 무드를 정한다.
 * 내 정보 수정에서 칩의 별을 눌러 맨 앞으로 옮기고, 저장하면 그 순서대로 보낸다 (PATCH /me/profile 의 interestIds 순서, hotfix-v1 7)
 */

/** name 을 맨 앞으로 옮김. 목록에 없으면 그대로 */
export function makeLead(list: readonly string[], name: string): string[] {
  if (!list.includes(name)) return [...list]
  return [name, ...list.filter((x) => x !== name)]
}

/** 관심사 고르기에서 돌아온 목록: 전의 대표가 아직 있으면 맨 앞에 둔다 (빠졌으면 고른 순서 그대로) */
export function keepLead(before: readonly string[], after: readonly string[]): string[] {
  const lead = before[0]
  return lead != null ? makeLead(after, lead) : [...after]
}
