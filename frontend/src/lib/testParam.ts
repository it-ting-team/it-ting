/**
 * 측정용 주소 손잡이 (?maxfps=0 → fps 제한 없음, ?partial=0 → 땅굴 부분 그리기 끔 …). 주소에서 값을 읽음.
 * three.js 를 부르지 않는 작은 파일로 따로 둠: 화면 코드가 three/engine 에서 가져오면 three.js 본체(약 300KB gzip)가 첫 화면 번들에 딸려 들어옴
 */
import { ENV } from './env'
export function testParam(name: string): string | null {
  try { return (location.search + location.hash).match(new RegExp(`[?&]${name}=(\\w+)`))?.[1] ?? null } catch { return null }
}

/**
 * 가짜 화면을 띄우는 시연 손잡이(?demo=suspended · 모임 ?as=host · 알림 ?empty=1 · 찻방 ?mockguests=N)를 들을지.
 * 실험실 빌드(LABS=1, 목 사이트 · 로컬)나 목 모드에서만. 운영 · 테스트 서버(실제 모드, LABS=0)에서는 주소를 쳐도 가짜 화면이 나오지 않음 (KAN-123)
 */
export const demoParamsOn = (): boolean => ENV.labs || ENV.apiMode === 'mock'
