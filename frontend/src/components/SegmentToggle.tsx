import styles from './RoomModeToggle.module.css'

export type Segment<T extends string> = { id: T; label: React.ReactNode; title?: string }

/**
 * 두 칸(또는 몇 칸) 고르기 토글. 아래 "내 땅굴 · 탐색"(RoomModeToggle)과 같은 모양: 크림 바탕, 고른 칸만 진한 갈색, S-Core 14px (KAN-140)
 * - 주소로 옮기는 RoomModeToggle 과 달리 버튼이라 onChange 로 알림. 고른 칸은 aria-pressed
 * - 자리(position · left 등)는 쓰는 쪽에서 className · style 로
 */
export default function SegmentToggle<T extends string>({ items, value, onChange, label, className, style }: {
  items: readonly Segment<T>[]
  value: T
  onChange: (id: T) => void
  label: string
  className?: string
  style?: React.CSSProperties
}) {
  return (
    <nav className={className ? `${styles.bar} ${className}` : styles.bar} style={style} aria-label={label}>
      {items.map((it) => (
        <button key={it.id} type="button" className={it.id === value ? `${styles.seg} ${styles.on}` : styles.seg}
          aria-pressed={it.id === value} title={it.title} onClick={() => onChange(it.id)}>
          {it.label}
        </button>
      ))}
    </nav>
  )
}
