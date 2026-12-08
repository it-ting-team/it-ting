/**
 * 관리자 – 지표의 칸 읽기 (screens/admin/metricsCatalog.ts)
 * 지표 문서의 "숫자를 읽는 규칙": 비율 옆에 건수, 분모 30 미만은 표본 부족, 관찰이 끝나지 않으면 집계 중
 */
import { describe, expect, it } from 'vitest'
import type { WeeklyMetricItemDto } from '../api/admin'
import { METRIC_SECTIONS, buttonCell, indexMetrics, metricCell, weekLabel } from '../screens/admin/metricsCatalog'

const item = (o: Partial<WeeklyMetricItemDto>): WeeklyMetricItemDto => ({
  weekStart: '2026-12-07', metric: 'x', dimension: '', numerator: null, denominator: null, value: null, complete: true, ...o,
})

describe('지표의 칸', () => {
  it('집계한 적 없는 주는 줄표', () => {
    expect(metricCell('count', undefined).text).toBe('–')
    expect(buttonCell(undefined).text).toBe('–')
  })

  it('수는 단위와 함께, 천 단위로 끊어 보인다', () => {
    expect(metricCell('count', item({ numerator: 1234 }), '명').text).toBe('1,234명')
  })

  it('비율 옆에 건수를 적고, 분모가 30 미만이면 표본 부족', () => {
    const small = metricCell('ratio', item({ numerator: 8, denominator: 20 }))
    expect(small).toMatchObject({ text: '40%', sub: '8 / 20 · 표본 부족', small: true })
    const enough = metricCell('ratio', item({ numerator: 15, denominator: 30 }))
    expect(enough).toMatchObject({ text: '50%', sub: '15 / 30', small: false })
  })

  it('분모가 0이면 비율을 내지 않는다', () => {
    expect(metricCell('ratio', item({ numerator: 0, denominator: 0 }))).toMatchObject({ text: '–', sub: '0건' })
  })

  it('관찰 기간이 끝나지 않은 숫자는 집계 중', () => {
    expect(metricCell('count', item({ numerator: 3, complete: false })).pending).toBe(true)
    expect(metricCell('count', item({ numerator: 3 })).pending).toBe(false)
  })

  it('중앙값은 시간과 건수로, 사람 수는 횟수와 함께', () => {
    expect(metricCell('hours', item({ numerator: 40, value: 3.5 }))).toMatchObject({ text: '3.5시간', sub: '40건' })
    expect(metricCell('hours', item({ numerator: 0, value: null })).text).toBe('–')
    expect(metricCell('people', item({ numerator: 5, value: 12 }))).toMatchObject({ text: '5명', sub: '12회' })
  })

  it('버튼은 본 흐름 가운데 누른 흐름의 비율과 총 클릭 수', () => {
    expect(buttonCell(item({ metric: 'button', dimension: 'landing.signup', numerator: 21, denominator: 140, value: 26 })))
      .toMatchObject({ text: '15%', sub: '21 / 140 흐름 · 클릭 26번', small: false })
  })
})

describe('지표의 표 구성', () => {
  it('지표 이름은 겹치지 않는다', () => {
    const keys = METRIC_SECTIONS.flatMap((s) => s.rows.map((r) => r.key))
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('주와 이름과 나누는 값으로 줄을 찾는다', () => {
    const map = indexMetrics([item({ metric: 'button', dimension: 'meetup.apply', numerator: 1 })])
    expect(map.get('2026-12-07|button|meetup.apply')?.numerator).toBe(1)
    expect(weekLabel('2026-12-07')).toBe('12/7 주')
  })
})
