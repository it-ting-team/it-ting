/**
 * 캠퍼스-층 고르기 층마다 인원 (KAN-133, 명세 05 캠퍼스-층 고르기 3)
 * 땅굴이 있으면 "N명", 없으면 "비어 있음". 수를 모르면(새 학기 안내처럼 counts 를 안 주면) 아무것도 안 그림
 * (vitest 설정이 *.test.ts 만 읽어서 JSX 대신 createElement)
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { CampusFloorPicker, floorCountText } from '../screens/burrow/ExploreModals'

afterEach(cleanup)

const campuses = [{ id: '서울', name: '서울', floors: [{ id: '서울|1', floor: 1 }, { id: '서울|2', floor: 2 }, { id: '서울|3', floor: 3 }] }] as never

describe('층 목록 인원', () => {
  it('floorCountText: 1 이상 "N명", 0 "비어 있음", 모르면 null', () => {
    expect(floorCountText(10)).toBe('10명')
    expect(floorCountText(1)).toBe('1명')
    expect(floorCountText(0)).toBe('비어 있음')
    expect(floorCountText(undefined)).toBeNull()
  })
  it('층 줄마다 인원 또는 "비어 있음"', () => {
    const counts = new Map([['서울|1', 0], ['서울|2', 10], ['서울|3', 1]])
    render(h(CampusFloorPicker, { campuses, campusId: '서울', onCampus: () => {}, selected: null, onSelect: () => {}, counts }))
    const row = (n: number) => screen.getByRole('button', { name: new RegExp(`^${n}층`) })
    expect(row(1).textContent).toContain('비어 있음')
    expect(row(2).textContent).toContain('10명')
    expect(row(3).textContent).toContain('1명')
  })
  it('counts 를 안 주면 인원도 "비어 있음"도 없음', () => {
    render(h(CampusFloorPicker, { campuses, campusId: '서울', onCampus: () => {}, selected: null, onSelect: () => {} }))
    expect(screen.queryByText(/명$|비어 있음/)).toBeNull()
  })
})
