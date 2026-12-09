import { describe, expect, it } from 'vitest'
import { keepLead, makeLead } from '@/data/leadInterest'

describe('대표 관심사 (hotfix-v1 7)', () => {
  it('고른 관심사를 맨 앞으로 옮기고 나머지 순서는 지킴', () => {
    expect(makeLead(['요리', '등산', '게임', '독서'], '게임')).toEqual(['게임', '요리', '등산', '독서'])
  })
  it('이미 맨 앞이거나 목록에 없으면 그대로', () => {
    expect(makeLead(['요리', '등산'], '요리')).toEqual(['요리', '등산'])
    expect(makeLead(['요리', '등산'], '게임')).toEqual(['요리', '등산'])
  })
  it('관심사 고르기에서 돌아와도 전의 대표가 남아 있으면 맨 앞', () => {
    expect(keepLead(['게임', '요리', '등산'], ['요리', '등산', '게임', '독서'])).toEqual(['게임', '요리', '등산', '독서'])
  })
  it('전의 대표를 뺐으면 고른 순서 그대로', () => {
    expect(keepLead(['게임', '요리', '등산'], ['요리', '등산', '독서'])).toEqual(['요리', '등산', '독서'])
  })
})
