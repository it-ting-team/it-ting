/**
 * 2D 조각: 두더지(서 있는 몸 전체). 탐색 마을지도 보기가 씀. 2026-11-16
 * - 두더지 얼굴·액세서리는 온보딩 2D 아바타(components/MoleAvatar)와 같은 그림을 씀. 3D 액세서리 id 는 비슷한 2D 그림으로 바꿔 끼움
 */
import type { CSSProperties } from 'react'
import { findAcc, outfitOfWorn, type Slot } from '../../../components/MoleAvatar'

const INK = '#3e2a1f'

/** 서 있는 2D 두더지 (viewBox 0 0 100 108, 발이 아래 끝) */
export function Mole2D({ worn = [], size = 48, color = '#6b4a3a', facing = 1, className, style }: {
  worn?: string[]; size?: number; color?: string; facing?: 1 | -1; className?: string; style?: CSSProperties
}) {
  const outfit = outfitOfWorn(worn)
  const layer = (slot: Slot) => findAcc(slot, outfit[slot])?.draw()
  return (
    <svg className={className} style={style} width={size} height={size * 1.08} viewBox="0 0 100 108" aria-hidden>
      <g transform={facing === -1 ? 'translate(100 0) scale(-1 1)' : undefined}>
        <ellipse cx="50" cy="104" rx="27" ry="4" fill="rgba(60,35,20,.22)" />
        <ellipse cx="38" cy="100" rx="8" ry="4.5" fill="#f0b9ae" />
        <ellipse cx="62" cy="100" rx="8" ry="4.5" fill="#f0b9ae" />
        <path d="M24 84 V60 C24 33 35 20 50 20 C65 20 76 33 76 60 V84 C76 95 66 100 50 100 C34 100 24 95 24 84 Z" fill={color} />
        <path d="M24 84 V60 C24 33 35 20 50 20 C40 25 33 38 33 60 V86 C33 92 36 96 40 98 C30 96 24 92 24 84 Z" fill="#fff" opacity=".07" />
        <ellipse cx="24.5" cy="68" rx="4.5" ry="6" fill="#f0b9ae" />
        <ellipse cx="75.5" cy="68" rx="4.5" ry="6" fill="#f0b9ae" />
        <circle cx="41.5" cy="45" r="2.6" fill={INK} /><circle cx="58.5" cy="45" r="2.6" fill={INK} />
        <circle cx="42.3" cy="44.2" r=".9" fill="#fff" /><circle cx="59.3" cy="44.2" r=".9" fill="#fff" />
        <circle cx="35" cy="56" r="4.5" fill="#e87a6e" opacity=".35" /><circle cx="65" cy="56" r="4.5" fill="#e87a6e" opacity=".35" />
        <ellipse cx="50" cy="56" rx="7.5" ry="5.5" fill="#f08e86" />
        <ellipse cx="48" cy="54.5" rx="2.4" ry="1.4" fill="#fff" opacity=".45" />
        {layer('scarf')}
        {layer('glasses')}
        {layer('hat')}
        {layer('prop')}
      </g>
    </svg>
  )
}

/** 소품 자리 (벽 선반 · 바닥 왼쪽 · 바닥 오른쪽 · 벽 액자) */
