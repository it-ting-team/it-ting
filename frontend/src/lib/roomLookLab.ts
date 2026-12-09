/*
 * 🎨 땅굴 색 다양하게 (2026-11-18 2단계 실험 스위치, docs/room-diversity-2-2026-11-18.md)
 * - 켬: 대표 관심사 대분류의 색 묶음 + 집주인 id 씨앗 자동 꾸미기 (data/roomLook.ts roomLookOf 의 style)
 * - 끔: 디자이너 원래 색 (벽지 그림 · 가구 · 껍데기 모두 핸드오프 그대로). 벽지 종류와 가구 배치는 같음
 * - 2026-12-09 사용자 요청: 늘 켬. 땅굴의 "✨ 이펙트" 패널과 그 안의 스위치를 없앴고, 예전 저장값(localStorage digul.roomLook.v1)도 보지 않음
 * - 주소 손잡이 ?look=designer (끔) · ?look=auto (켬)는 비교용(실험실 screens/lab/RoomsLab.tsx)으로 남김
 */
const forced = (): boolean | null => {
  try {
    const v = (location.search + location.hash).match(/[?&]look=(\w+)/)?.[1]
    return v === 'designer' || v === '0' ? false : v === 'auto' || v === '1' ? true : null
  } catch { return null }
}

const on = forced() ?? true

/** 땅굴 색 다양하게가 켜져 있음 */
export const lookDiverse = () => on
