import { describe, expect, it } from 'vitest'
import { GUEST_ROOMS } from '@/data/guestRooms'
import { guestRoomTags } from '@/data/guestRoomTags'
import { interestCatOf, subOf } from '@/data/interests'

const catOf = (n: string) => interestCatOf(subOf(n)?.category ?? '')?.name_ko

describe('둘러보기 방 카드 요약 (hotfix-v1 5)', () => {
  it('견본 방의 관심사는 모두 관심사 목록에 있는 이름', () => {
    for (const r of GUEST_ROOMS) for (const n of r.interests) expect(catOf(n), `${r.id} ${n}`).toBeTruthy()
  })
  it('요약은 관심사의 대분류에서만 나옴 (관심사에 없는 분야를 적지 않음)', () => {
    for (const r of GUEST_ROOMS) {
      const cats = new Set(r.interests.map(catOf))
      const tags = guestRoomTags(r).split(' · ')
      expect(tags.length).toBeGreaterThan(0)
      expect(tags.length).toBeLessThanOrEqual(3)
      for (const t of tags) expect(cats.has(t), `${r.id} ${t}`).toBe(true)
    }
  })
  it('같은 대분류는 한 번만, 고른 순서대로', () => {
    const [a, b] = GUEST_ROOMS[0].interests
    const tags = guestRoomTags({ interests: [a, a, b] })
    expect(tags.split(' · ')[0]).toBe(catOf(a))
    expect(new Set(tags.split(' · ')).size).toBe(tags.split(' · ').length)
  })
})

/**
 * 견본 방의 이야기가 관심사와 어긋나지 않는지 (hotfix-v1 5: 내굴이 "독서 · 게임 · 캠핑"인데 시티팝 · 필름카메라 Q&A, 선글라스 · 나비넥타이를 했던 문제).
 * 관심사마다 그 이야기에서 나올 낱말과 어울리는 꾸밈을 적어 두고, Q&A 한 쌍마다 · 꾸밈 하나마다 그 방의 관심사 하나에는 닿아야 한다.
 * 관심사 · 꾸밈을 새로 쓰면 이 표에도 더한다 (표에 없으면 실패)
 */
const STORY: Record<string, { words: string[]; worn?: string[] }> = {
  플레이스테이션: { words: ['게임'], worn: ['headphones', 'prop_gamepad'] },
  보드게임: { words: ['게임', '보드게임'], worn: ['prop_gamepad'] },
  소설: { words: ['소설', '책'], worn: ['prop_book'] },
  '캠핑/글램핑': { words: ['캠핑'], worn: ['hat_straw'] },
  영화: { words: ['영화'], worn: ['headphones'] },
  시: { words: ['시집', '책', '서점'], worn: ['prop_book'] },
  '글쓰기/필사': { words: ['필사', '글'], worn: ['prop_book'] },
  카페: { words: ['커피', '원두', '카페'] },
  필름카메라: { words: ['카메라', '사진'], worn: ['camera_neck'] },
  '반려식물/식집사': { words: ['화분', '식물'], worn: ['hat_straw'] },
  드로잉: { words: ['그림', '물감', '수채'], worn: ['hat_beret', 'prop_palette'] },
  베이킹: { words: ['스콘', '빵', '요리'] },
  고양이: { words: ['고양이'] },
  애니메이션: { words: ['애니메이션'] },
}
/** 어느 이야기에도 어울리는 꾸밈 (안경 · 목도리) */
const ANY_WORN = new Set(['glasses_round', 'scarf_stripe'])

describe('견본 방 이야기 (hotfix-v1 5)', () => {
  it('관심사는 모두 이야기 표에 있음', () => {
    for (const r of GUEST_ROOMS) for (const n of r.interests) expect(STORY[n], `${r.id} ${n}`).toBeTruthy()
  })
  it('Q&A 한 쌍마다 그 방 관심사의 낱말이 하나는 나옴', () => {
    for (const r of GUEST_ROOMS) {
      const words = r.interests.flatMap((n) => STORY[n]?.words ?? [])
      for (const x of r.qna) expect(words.some((w) => `${x.q} ${x.a}`.includes(w)), `${r.id} ${x.q}`).toBe(true)
    }
  })
  it('꾸밈마다 그 방 관심사에 어울림 (안경 · 목도리는 어디나)', () => {
    for (const r of GUEST_ROOMS) {
      const ok = new Set(r.interests.flatMap((n) => STORY[n]?.worn ?? []))
      for (const id of r.worn) expect(ANY_WORN.has(id) || ok.has(id), `${r.id} ${id}`).toBe(true)
    }
  })
  it('주인 이름은 방마다 다름', () => {
    expect(new Set(GUEST_ROOMS.map((r) => r.owner)).size).toBe(GUEST_ROOMS.length)
  })
})
