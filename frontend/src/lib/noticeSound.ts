/**
 * 알림 소리 (명세 09 "알림 – 새 알림 카드" · 10 알림 설정 "알림 소리", KAN-130)
 *
 * - 소리: 파일 없이 Web Audio 로 만드는 짧은 차임 한 가지 (두 음, 합쳐 0.45초쯤)
 * - "알림 소리" 스위치는 브라우저마다 따로 (localStorage, 서버에 저장하지 않음 — "브라우저 알림 받기"와 같음). 값이 없으면 켜짐
 * - 브라우저는 사용자가 페이지를 한 번 누르기 전에는 소리를 막는다. 막히면 조용히 넘어간다 (오류를 띄우지 않음)
 * 불러올 때 window · storage 를 만지지 않는다 (함수 안에서만)
 */
import { useSyncExternalStore } from 'react'

const KEY = 'digul.noticeSound.v1'

/* ===== 스위치 ===== */
const subs = new Set<() => void>()
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }

/** "알림 소리"가 켜져 있는지. 값이 없거나 저장소가 막혀 있으면 켜짐 */
export function noticeSoundOn(): boolean {
  try { return localStorage.getItem(KEY) !== 'off' } catch { return true }
}
export function setNoticeSound(on: boolean) {
  try { localStorage.setItem(KEY, on ? 'on' : 'off') } catch { /* 저장소가 막힌 곳: 이번에는 저장하지 못함 */ }
  subs.forEach((f) => f())
}
/** 스위치 상태 (설정 › 알림 설정). 서버 렌더링 중에는 켜짐 */
export function useNoticeSound(): boolean {
  return useSyncExternalStore(subscribe, noticeSoundOn, () => true)
}

/* ===== 소리 ===== */
/** [주파수(Hz), 시작(초), 길이(초)] — 라5 → 미6 */
const NOTES: readonly (readonly [number, number, number])[] = [[880, 0, 0.18], [1318.5, 0.13, 0.32]]
const PEAK = 0.12
/** 막혀 있던 소리가 이만큼 지나서야 풀리면 울리지 않는다 (한참 뒤에 뜬금없이 울리지 않게) */
const LATE_MS = 400

type AudioCtor = typeof AudioContext
let ctx: AudioContext | null = null

function audio(): AudioContext | null {
  if (ctx) return ctx
  if (typeof window === 'undefined') return null
  const C: AudioCtor | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext
  if (!C) return null
  try { ctx = new C() } catch { ctx = null }
  return ctx
}

function schedule(ac: AudioContext) {
  const t0 = ac.currentTime + 0.01
  for (const [freq, at, dur] of NOTES) {
    const osc = ac.createOscillator()
    const gain = ac.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, t0 + at)
    gain.gain.exponentialRampToValueAtTime(PEAK, t0 + at + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur)
    osc.connect(gain)
    gain.connect(ac.destination)
    osc.start(t0 + at)
    osc.stop(t0 + at + dur + 0.02)
  }
}

/**
 * 차임 한 번. 울렸거나 울리게 해 두었으면 true, 이 브라우저가 소리를 만들 수 없으면 false.
 * 스위치는 보지 않는다 (부르는 쪽이 noticeSoundOn() 을 본다. 설정 화면의 미리 듣기는 그대로 부른다)
 */
export function playNoticeChime(): boolean {
  const ac = audio()
  if (!ac) return false
  try {
    if (ac.state === 'running') { schedule(ac); return true }
    // 아직 풀리지 않은 소리: 곧 풀리면 울리고, 한참 뒤에 풀리면 버린다
    const asked = Date.now()
    void ac.resume().then(() => { if (Date.now() - asked < LATE_MS) { try { schedule(ac) } catch { /* 무시 */ } } }).catch(() => { /* 막힘 */ })
    return true
  } catch { return false }
}

/**
 * 사용자가 페이지를 처음 누르거나 칠 때 소리를 풀어 둔다 (그 뒤의 알림부터 바로 울리게). 돌려주는 함수로 걷는다.
 * 소리를 내지는 않는다
 */
export function armNoticeSound(): () => void {
  if (typeof window === 'undefined') return () => {}
  const unlock = () => {
    off()
    // 소리를 꺼 둔 사람에게는 만들지 않는다 (나중에 스위치를 켜면 그 누름이 소리를 푼다)
    if (!noticeSoundOn()) return
    const ac = audio()
    if (ac && ac.state === 'suspended') void ac.resume().catch(() => { /* 막힘 */ })
  }
  const off = () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock) }
  window.addEventListener('pointerdown', unlock)
  window.addEventListener('keydown', unlock)
  return off
}

/** 시험용: 만든 AudioContext 를 잊는다 */
export function resetNoticeSoundForTest() { ctx = null }
