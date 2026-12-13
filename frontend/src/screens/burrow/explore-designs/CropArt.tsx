import { memo, useId, useMemo } from 'react'
import { CROPS } from '../../../data/field'
import { LADDER, cellPos, type Village } from './fieldGeo'

/** 원래 작물 좌표·크기를 유지한다. 보호 영역은 생략하며 자리나 길을 옮기지 않는다. */
export function visibleCrops(v: Village, limit: number) {
  const seats = [...v.seats.values()], cells = [...v.adj.keys()].map(cellPos)
  const safe = v.crops.filter(c => !seats.some(h => Math.abs(c.x-h.x) < 5.5 && c.z > h.z-3 && c.z < h.z+5)
    && !cells.some(([x,z]) => Math.abs(c.x-x) < 2.6 && Math.abs(c.z-z) < 2.6)
    && Math.hypot(c.x-LADDER.x,c.z-LADDER.z) > 5)
  if (safe.length <= limit) return safe
  return Array.from({length:limit}, (_,i) => safe[Math.floor(i*safe.length/limit)])
}

/** 9종 모두 시안과 같은 단순한 실루엣·작은 잎·옅은 그림자를 쓴다. */
function CropShape({kind, mini}: {kind: string; mini: boolean}) {
  const leaf='var(--map-leaf)', stem='var(--map-trunk)', orange='var(--map-crop-orange)', red='var(--map-crop-red)', yellow='var(--map-petal)'
  switch(kind) {
    case 'pumpkin': return <>
      <path d="M-.1-.6Q-.3-1.2.3-1.4" fill="none" stroke={leaf} strokeWidth=".24" strokeLinecap="round"/>
      <ellipse cy="-.05" rx="1.15" ry=".8" fill={orange}/>
      {!mini && <path d="M-.35-.77Q-.9 0-.35.7M.35-.77Q.9 0 .35.7" fill="none" stroke="var(--map-crop-orange-line)" strokeWidth=".12"/>}
    </>
    case 'apple': return <>
      <path d="M0-.75Q-.15-1.25.2-1.5" fill="none" stroke={stem} strokeWidth=".18"/>
      <path d="M.1-1Q.4-1.7 1-1.3Q.8-.8.1-1" fill={leaf}/>
      <path d="M0-.8C-1.6-1.55-1.45.8-.35.8Q0 .65.35.8C1.45.8 1.6-1.55 0-.8" fill={red}/>
      {!mini && <path d="M-.65-.5Q-.9-.2-.75.1" fill="none" stroke="var(--map-crop-blush)" strokeWidth=".17" strokeLinecap="round"/>}
    </>
    case 'strawberry': return <>
      <path d="M-.95-.55Q-1.2.05-.2.9Q0 1.1.2.9Q1.2.05.95-.55Q.5-1 0-.65Q-.5-1-.95-.55" fill={red}/>
      <path d="M0-.6L-.9-.8-.3-1 0-1.35.3-1 .9-.8Z" fill={leaf}/>
      {!mini && <g fill="var(--map-petal)"><ellipse cx="-.5" cy="-.2" rx=".08" ry=".12"/><ellipse cx=".4" cy="-.25" rx=".08" ry=".12"/><ellipse cy=".35" rx=".08" ry=".12"/></g>}
    </>
    case 'sweetpotato': return <>
      <path d="M-1.35.6Q-1.15-.7-.1-.7Q.65-.7 1.3-1Q1.15.45.1.65Q-.6.7-1.35.6" fill="var(--map-crop-purple)"/>
      {!mini && <path d="M-.8.2l.2-.1M-.05-.25l.2-.1M.55.1l.2-.1" stroke="var(--map-crop-purple-light)" strokeWidth=".15" strokeLinecap="round"/>}
    </>
    case 'carrot': return <g transform="rotate(40)">
      <path d="M0-.8C-.34-.8-.52-.56-.47-.22C-.41.36-.17 1.08 0 1.43C.17 1.08.41.36.47-.22C.52-.56.34-.8 0-.8Z" fill={orange}/>
      <path d="M-.06-.73Q-.57-1.02-.55-1.43Q-.28-1.3-.06-.73M0-.76Q-.16-1.27.02-1.65Q.16-1.24 0-.76M.06-.73Q.21-1.29.53-1.43Q.49-1.01.06-.73" fill={leaf}/>
      {!mini && <path d="M-.42-.25l.23.04M.13.18l.21-.04M-.22.63l.14.03" fill="none" stroke="var(--map-crop-orange-line)" strokeWidth=".1" strokeLinecap="round"/>}
    </g>
    case 'corn': return <>
      <ellipse cy="-.45" rx=".55" ry="1.05" fill={yellow}/>
      {!mini && <path d="M-.2-1.1v1.3M.2-1.1v1.3M-.45-.7h.9M-.5-.3h1" stroke="var(--map-pollen)" strokeWidth=".11"/>}
      <path d="M0 .8Q-1.1.5-1.05-.7Q-.25-.6 0 .8M0 .8Q1.1.5 1.05-.7Q.25-.6 0 .8" fill={leaf}/>
    </>
    case 'tomato': return <>
      <ellipse rx="1.05" ry=".85" fill={red}/>
      <path d="M0-.6L-.8-.75-.25-.95 0-1.3.25-.95.8-.75.25-.5Z" fill={leaf}/>
      {!mini && <ellipse cx="-.5" cy="-.2" rx=".22" ry=".12" fill="var(--map-crop-blush)" transform="rotate(-30)"/>}
    </>
    case 'sunflower': return <>
      <path d="M0-.2V.9" stroke={leaf} strokeWidth=".2"/>
      <path d="M0 .6Q-.9.6-.75-.1Q-.1-.1 0 .6M0 .8Q.9.6.8.1Q.1.2 0 .8" fill={leaf}/>
      <g transform="translate(0 -.8)" fill={yellow}>{[0,60,120,180,240,300].map(a=><ellipse key={a} cy="-.55" rx=".28" ry=".48" transform={`rotate(${a})`}/>)}</g>
      <circle cy="-.8" r=".43" fill={stem}/>
    </>
    default: return <>
      <path d="M-1.3.25Q-1.5-.5-.65-.85Q.8-1.3 1.3-.35Q1.55.5.65.65H-.7Q-1.2.6-1.3.25" fill="var(--map-crop-bread)"/>
      {!mini && <path d="M-.7-.5l.3.55M-.1-.65l.3.6M.5-.6l.25.5" stroke="var(--scene-btn-cream)" strokeWidth=".18" strokeLinecap="round"/>}
    </>
  }
}

export const CropArt = memo(function CropArt({v,mini=false}: {v: Village;mini?:boolean}) {
  const id=useId().replaceAll(':','')
  const crops=useMemo(()=>visibleCrops(v,mini?24:96),[v,mini])
  return <g aria-hidden="true" pointerEvents="none" data-crop-theme={v.crop}>
    <defs>{CROPS.map(c=><g key={c.id} id={`${id}-${c.id}`} data-crop-art={c.id}>
      {!mini && <ellipse cy=".65" rx="1.2" ry=".24" fill="var(--map-shadow)"/>}
      <CropShape kind={c.id} mini={mini}/>
    </g>)}</defs>
    {crops.map((c,i)=><use key={i} href={`#${id}-${v.crop}`} transform={`translate(${c.x} ${c.z}) scale(${c.s})`}/>)}
  </g>
})
