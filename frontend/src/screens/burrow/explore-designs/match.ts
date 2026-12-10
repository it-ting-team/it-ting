/**
 * 관심사 겹침 (마을지도 보기와 미니맵 필터가 같이 씀).
 * 드문 정도(목 인원수)로 무게를 매기던 것은 지움 (KAN-123): 실제 모드에서도 data/mock 의 목 인원수를 썼고, 드문 정도는 재지 않기로 함
 */
import type { User } from '../../../data/types'

/** 나와 겹치는 관심사 (그 사람이 고른 순서). 실제 모드는 서버 isShared(Resident.shared)를 먼저 쓰고, 없을 때만 이것 */
export function sharedWith(u: Pick<User, 'interests'>, mine: string[]): string[] {
  return u.interests.filter((i) => mine.includes(i))
}
