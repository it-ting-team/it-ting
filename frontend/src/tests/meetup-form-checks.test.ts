/**
 * 모임 만들기 · 수정 양식 검사 (hotfix-v1 22)
 * - 시작 시각은 지금보다 뒤, 모집 마감도 지금보다 뒤 (명세 07 API startsAt · recruitDeadlineAt)
 * - 검사하는 순간의 지금으로 보므로, 지난 시간을 골랐다가 뒤 시간으로 바꾸면 바로 풀림
 * - 못 만드는 이유 목록은 버튼을 누른 뒤부터, 버튼은 꺼 두지 않음, 값을 바꾸면 지난 서버 오류를 지움
 */
import { describe, expect, it } from 'vitest'
import { deadlineNotFuture, startNotFuture } from '../data/meetupStore'
import { wallToMs } from '../lib/time'

const NOW = wallToMs('2026-12-09T15:10')

describe('시작 · 마감이 지금보다 뒤인지', () => {
  it('오늘 지난 시간 · 지금과 같은 시각은 막고, 뒤 시간은 통과', () => {
    expect(startNotFuture('2026-12-09', '오후 3:00', NOW)).toBe(true)
    expect(startNotFuture('2026-12-09', '오후 3:10', NOW)).toBe(true)
    expect(startNotFuture('2026-12-09', '오후 3:30', NOW)).toBe(false)
    expect(startNotFuture('2026-12-10', '오전 7:00', NOW)).toBe(false)
  })
  it('지난 시간을 골랐다가 뒤 시간으로 바꾸면 풀림 (값만 보고 판단, 남는 상태 없음)', () => {
    expect(startNotFuture('2026-12-09', '오전 9:00', NOW)).toBe(true)
    expect(startNotFuture('2026-12-09', '오후 6:00', NOW)).toBe(false)
  })
  it('날짜나 시간이 비었으면 이 검사는 하지 않음 (빠진 값으로 따로 알림)', () => {
    expect(startNotFuture('', '오후 3:00', NOW)).toBe(false)
    expect(startNotFuture('2026-12-09', '', NOW)).toBe(false)
  })
  it('모집 마감: 지났거나 같으면 막고, 비우면 통과', () => {
    expect(deadlineNotFuture('2026-12-09T15:00', NOW)).toBe(true)
    expect(deadlineNotFuture('2026-12-09T15:10', NOW)).toBe(true)
    expect(deadlineNotFuture('2026-12-09T15:20', NOW)).toBe(false)
    expect(deadlineNotFuture('', NOW)).toBe(false)
  })
})

describe('양식 화면 (MeetupNew)', async () => {
  const FS = 'node:fs'
  const fs = (await import(/* @vite-ignore */ FS)) as { readFileSync(p: string, e: string): string }
  const src = fs.readFileSync('src/screens/meetups/MeetupNew.tsx', 'utf8')
  it('만들기 버튼은 값이 모자라도 꺼 두지 않고, 누르면 이유 목록 + 첫 문제 칸으로', () => {
    expect(src).toMatch(/<button className="btn btn-cta" disabled=\{locked \|\| run\.isPending \|\| \(!!editing && !dirty\)\}>/)
    expect(src).toMatch(/if \(!valid\) \{ setTried\(true\); goTo\(problems\[0\]\.at\); return \}/)
    expect(src).toMatch(/\{tried && !valid && !locked && \(/)
  })
  it('지난 시작 시간 선택지는 고를 수 없음 (숨기지 않음)', () => {
    expect(src).toMatch(/<option key=\{t\} disabled=\{startNotFuture\(d\.ymd, t\)\}>/)
  })
  it('값을 바꾸면 지난 서버 입력 오류를 지움', () => {
    expect(src).toMatch(/const set = [^\n]*if \(run\.error\) run\.reset\(\)/)
  })
  it('이유 목록이 가리키는 칸이 모두 화면에 있음', () => {
    for (const id of ['t', 'cat', 'ymd', 'st', 'et', 'dl', 'pl']) expect(src, id).toMatch(new RegExp(`id="${id}"`))
  })
})

describe('12시간 잠금 안내 (hotfix-v1 23)', async () => {
  const FS = 'node:fs'
  const fs = (await import(/* @vite-ignore */ FS)) as { readFileSync(p: string, e: string): string }
  const src = fs.readFileSync('src/screens/meetups/MeetupNew.tsx', 'utf8')
  it('삭제할 수 있는 모임이면 "모임 삭제만", 아니면 "모임 취소만" — 아래 버튼과 같은 말', () => {
    expect(src).toMatch(/\{editing\?\.can\.delete \? '모임 삭제만' : '모임 취소만'\} 할 수 있어요/)
    expect(src).not.toMatch(/수정할 수 없어요\. 모임 취소만 할 수 있어요/)
  })
})
