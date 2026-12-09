/**
 * 땅굴 색 다양하게 고정 (2026-12-09 사용자 요청, lib/roomLookLab.ts). 이펙트는 tests/interest-fx.test.ts (hotfix-v1 12: 켜고 끄기 없앰).
 * 불러올 때 저장값·주소를 읽으므로 모듈을 새로 불러와서 봄 (새 탭과 같음)
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

async function freshLook() {
  vi.resetModules()
  return import('../lib/roomLookLab')
}
afterEach(() => {
  localStorage.clear()
  history.replaceState(null, '', '/')
})

describe('땅굴 색 다양하게 늘 켬 (lib/roomLookLab)', () => {
  it('저장값이 없으면 켬', async () => {
    expect((await freshLook()).lookDiverse()).toBe(true)
  })
  it('예전에 끈 저장값(designer)이 있어도 켬', async () => {
    localStorage.setItem('digul.roomLook.v1', 'designer')
    expect((await freshLook()).lookDiverse()).toBe(true)
  })
  it('실험실 비교용 주소 ?look=designer 로만 끔', async () => {
    history.replaceState(null, '', '/?look=designer')
    expect((await freshLook()).lookDiverse()).toBe(false)
  })
})
