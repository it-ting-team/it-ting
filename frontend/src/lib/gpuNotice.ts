import { useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'
import { detectGraphics } from './graphicsTier'

/*
 * 그래픽 가속 안내 팝업을 띄울지 (components/GpuNotice.tsx 가 그리고, 내 땅굴 둘러보기가 기다림).
 * 순서: 그래픽 가속 팝업 → 사용법 둘러보기 → 꾸미기 안내 말풍선 (KAN-115)
 * - 가속이 꺼졌다고 감지되고(lib/graphicsTier.ts) "이대로 볼게요"를 누른 적이 없으면 띄움
 * - 시연용 ?gpu=soft: 감지와 상관없이 팝업만 띄움. 3D 화질·"이대로 볼게요" 기록은 건드리지 않음
 *   (기존 ?gpu=software 는 3D 까지 저사양으로 바꾸는 시험용, 그대로)
 */

export const KEY_DISMISS = 'digul.gpuNotice.dismissed'
export const KEY_SEEN_SOFT = 'digul.gpuNotice.wasSoftware'

export const gpuStore = {
  get(k: string) { try { return localStorage.getItem(k) } catch { return null } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); return true } catch { return false } },
  del(k: string) { try { localStorage.removeItem(k) } catch { /* 무시 */ } },
}

/** 3D가 있는 화면(땅굴·탐색하기·온보딩 미리 보기)에서만. 글쓰기 화면 등에서는 띄우지 않음 */
export const is3dPath = (p: string) => p.startsWith('/burrow') || p === '/onboarding/preview' || p === '/onboarding/building'

export const gpuDemo = (search: string) => /[?&]gpu=soft(?=&|#|$)/.test(search)

const here = () => { try { return location.pathname + location.search } catch { return '' } }

const listeners = new Set<() => void>()
/** 시연 팝업을 닫은 주소. 같은 주소에서는 다시 안 띄움 (새로고침하면 다시 보임) */
let demoClosedAt: string | null = null
/** 저장소가 막힌 브라우저(기록 실패)에서도 이번 방문 동안은 닫힌 채로 */
let dismissedNow = false

function wanted(): boolean {
  let search = ''
  try { search = location.search } catch { /* 무시 */ }
  if (gpuDemo(search)) return demoClosedAt !== here()
  return detectGraphics().tier === 'software' && !dismissedNow && gpuStore.get(KEY_DISMISS) !== '1'
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

/** 지금 화면에서 그래픽 가속 팝업이 떠 있는지 */
export function useGpuPopupOpen(): boolean {
  const path = usePathname() ?? '/'
  const want = useSyncExternalStore(subscribe, wanted, () => false)
  return want && is3dPath(path)
}

/** "이대로 볼게요" (Esc · 바깥 클릭도 같음). 시연(?gpu=soft)이면 기록하지 않음 */
export function dismissGpuPopup() {
  let search = ''
  try { search = location.search } catch { /* 무시 */ }
  if (gpuDemo(search)) demoClosedAt = here()
  else if (!gpuStore.set(KEY_DISMISS, '1')) dismissedNow = true
  listeners.forEach((l) => l())
}

/** 가속이 켜져서 "이대로 볼게요" 기록을 지울 때 (다음에 다시 꺼지면 팝업이 또 뜨게) */
export function resetGpuDismiss() {
  gpuStore.del(KEY_DISMISS)
  dismissedNow = false
  listeners.forEach((l) => l())
}
