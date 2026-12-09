/**
 * 땅굴 이펙트 · 땅굴 색 다양하게 고정 (2026-12-09 사용자 요청, lib/fxLab.ts ROOM_FX_ON · lib/roomLookLab.ts).
 * 둘 다 불러올 때 저장값·주소를 읽으므로 모듈을 새로 불러와서 봄 (새 탭과 같음)
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

const ROOM_ON = ['r_card', 'r_greet', 'r_poke', 'r_rollcall', 'r_shared', 'r_talk']

async function freshFx() {
  vi.resetModules()
  return import('../lib/fxLab')
}
async function freshLook() {
  vi.resetModules()
  return import('../lib/roomLookLab')
}
const roomOn = (m: Awaited<ReturnType<typeof freshFx>>) =>
  m.FX_DEFS.filter((d) => d.area === 'room' && m.getFx()[d.id]).map((d) => d.id).sort()

afterEach(() => {
  localStorage.clear()
  history.replaceState(null, '', '/')
})

describe('땅굴 이펙트 고정 (lib/fxLab)', () => {
  it('예전에 모두 켜 둔 저장값이 있어도 땅굴은 고정값, 들판은 저장값 그대로', async () => {
    const m0 = await freshFx()
    localStorage.setItem('digul.fx.v1', JSON.stringify(Object.fromEntries(m0.FX_DEFS.map((d) => [d.id, true]))))
    const m = await freshFx()
    expect(roomOn(m)).toEqual(ROOM_ON)
    expect(m.getFx().f_bubble).toBe(true)
  })
  it('예전에 모두 꺼 둔 저장값이어도 땅굴 고정값은 켜짐', async () => {
    const m0 = await freshFx()
    localStorage.setItem('digul.fx.v1', JSON.stringify(Object.fromEntries(m0.FX_DEFS.map((d) => [d.id, false]))))
    expect(roomOn(await freshFx())).toEqual(ROOM_ON)
  })
  it.each(['all', '0', 'rec'])('주소 ?fx=%s 도 땅굴은 바꾸지 않음 (들판만)', async (v) => {
    history.replaceState(null, '', `/?fx=${v}`)
    const m = await freshFx()
    expect(roomOn(m)).toEqual(ROOM_ON)
    expect(m.getFx().f_smoke).toBe(v === 'all')
  })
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
