import { testParam } from '../lib/testParam'

/*
 * 땅굴 방의 계절 장식 (KAN-149, docs/work/KAN-149.md)
 * - 12월 1일 ~ 31일(한국 시간)에는 큰 바닥 화분(floor_plant_big) 자리에 크리스마스 트리를 둠. 그 밖의 날에는 원래 화분
 * - 날짜는 접속한 기기 시계를 한국 시간(Asia/Seoul)으로 바꿔서 봄 (서버 시각을 주는 API가 없음). 해외 시간대 기기도 한국 날짜로 맞음
 * - 방 장면을 만들 때 한 번 정함. 보고 있는 중에 자정이 지나도 바꾸지 않음
 * - 시연용 주소 손잡이: ?season=xmas → 날짜와 상관없이 트리, ?season=off → 화분. 보이는 장식만 바뀌어서 모든 환경(운영 포함)에서 들음
 */

export type RoomSeason = 'xmas'

/** 한국 시간으로 몇 월인지 (1 ~ 12) */
export function kstMonth(now: Date): number {
  const m = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', month: 'numeric' }).format(now)
  return Number(m)
}

/** 주소 손잡이 값과 지금 시각으로 계절 장식을 정함. param: ?season= 값(없으면 null). 모르는 값은 없는 것처럼 날짜대로 */
export function seasonOf(param: string | null, now: Date): RoomSeason | null {
  if (param === 'xmas') return 'xmas'
  if (param === 'off') return null
  return kstMonth(now) === 12 ? 'xmas' : null
}

/** 지금 이 화면의 계절 장식 (주소 ?season= + 기기 시계). 방 장면은 Worker 에서 주소를 못 읽어서, 화면(RoomCanvas)이 이 값을 정해 넘김 */
export const currentSeason = (): RoomSeason | null => seasonOf(testParam('season'), new Date())
