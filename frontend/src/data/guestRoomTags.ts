import type { GuestRoom } from './guestRooms'
import { interestCatOf, subOf } from './interests'

/**
 * 둘러보기 방 카드의 관심사 요약 (hotfix-v1 5): 손으로 적은 요약(GuestRoom.tags)은 관심사와 어긋나서,
 * 관심사 목록에서 대분류 이름을 고른 순서대로 겹치지 않게 앞에서 3개 뽑아 "음악·댄스 · 게임 · 캠핑·여행"처럼 만든다
 */
export function guestRoomTags(room: Pick<GuestRoom, 'interests'>, max = 3): string {
  const out: string[] = []
  for (const name of room.interests) {
    const cat = interestCatOf(subOf(name)?.category ?? '')?.name_ko
    if (cat && !out.includes(cat)) out.push(cat)
    if (out.length >= max) break
  }
  return out.join(' · ')
}
