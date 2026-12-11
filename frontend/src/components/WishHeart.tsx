import { useState } from 'react'
import styles from './WishHeart.module.css'

const PATH = 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z'

/**
 * 모임 찜 하트 (KAN-143). 찜하면 안쪽까지 채우고(색은 버튼의 color), 안 하면 빈 하트.
 * 찜 상태가 바뀔 때만 짧게 커졌다 돌아옴. 처음 그릴 때는 움직이지 않고, 줄이기 설정이면 움직이지 않음.
 * 상태는 버튼의 aria-pressed 가 알림 (이 그림은 화면 읽기에서 뺌)
 */
export default function WishHeart({ on, size = 20, strokeWidth = 1.8 }: { on: boolean; size?: number; strokeWidth?: number }) {
  const [last, setLast] = useState(on)
  const [bumps, setBumps] = useState(0)
  // 바뀐 것을 그리는 중에 알아채서 key 를 바꿈 → 연달아 눌러도 애니메이션이 처음부터 다시 돎
  if (on !== last) {
    setLast(on)
    setBumps((n) => n + 1)
  }
  return (
    <svg key={bumps} className={bumps ? `${styles.heart} ${styles.pop}` : styles.heart} data-on={on}
      width={size} height={size} viewBox="0 0 24 24" fill={on ? 'currentColor' : 'none'}
      stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATH} />
    </svg>
  )
}
