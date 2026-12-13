import { memo, useId, useMemo } from 'react'
import { visibleCrops } from './CropArt'
import { FIELD_BOUNDS as B, LADDER, cellPos, type Village } from './fieldGeo'

/** 기존 전체 지도 경계는 입주 구역 수와 무관하다. 주변 식물까지 포함한 전체 보기 범위. */
export const DECOR_BOUNDS = { x0: B.x0 - 18, x1: B.x1 + 18, z0: B.z0 - 20, z1: B.z1 + 14 }
type Plant = { x: number; z: number; kind: 'grass' | 'flower' | 'yellow' | 'bush' | 'trees' }

export function mapPlants(v: Village, floorId: string): Plant[] {
  let seed = 2166136261
  for (const c of floorId) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619)
  const random = () => { seed = Math.imul(seed, 1664525) + 1013904223 | 0; return (seed >>> 0) / 4294967296 }
  const result: Plant[] = []
  const seats = [...v.seats.values()]
  const crops = visibleCrops(v, 96)
  // 길 타일과 빈 자리까지 보호한다. 이름표는 최대 확대 때도 안전하도록 넉넉한 폭을 둔다.
  const cells = [...v.adj.keys()].map(cellPos)
  const safe = (x: number, z: number) => !seats.some(h => Math.abs(x - h.x) < 5.5 && z > h.z - 3 && z < h.z + 5)
    && !cells.some(([cx, cz]) => Math.abs(x - cx) < 2.8 && Math.abs(z - cz) < 2.8)
    && Math.hypot(x - LADDER.x, z - LADDER.z) > 5
    && !crops.some(c => Math.hypot(x-c.x,z-c.z) < 3)
    && !result.some(p => Math.hypot(x - p.x, z - p.z) < 4)
  const kinds = ['grass', 'flower', 'grass', 'grass', 'yellow'] as const
  for (let i = 0; i < 700 && result.length < 42; i++) {
    const x = B.x0 + 4 + random() * (B.x1 - B.x0 - 8)
    const z = B.z0 + 4 + random() * (B.z1 - B.z0 - 8)
    if (safe(x, z)) result.push({ x, z, kind: kinds[Math.floor(random() * kinds.length)] })
  }
  const trees: [number, number][] = [[-51,-79], [36,-79], [-65,-49], [-64,-2], [65,-17], [48,11]]
  trees.forEach(([x,z]) => result.push({x,z,kind:'trees'}))
  for (let i = 0; i < 32; i++) {
    const side = i % 4, t = random()
    const x = side < 2 ? B.x0 + t * (B.x1 - B.x0) : side === 2 ? B.x0 - 9 : B.x1 + 9
    const z = side < 2 ? side === 0 ? B.z0 - 8 : B.z1 + 8 : B.z0 + t * (B.z1 - B.z0)
    if (result.some(p => Math.hypot(x-p.x,z-p.z) < (p.kind === 'trees' ? 9 : 4))) continue
    result.push({x,z,kind:i % 5 === 0 ? 'bush' : kinds[i % kinds.length]})
  }
  return result
}

const posts: [number, number][] = []
const radius = 5
for (let x = B.x0 + radius; x <= B.x1 - radius; x += 2.8) posts.push([x,B.z0],[x,B.z1])
for (let z = B.z0 + radius; z <= B.z1 - radius; z += 2.8) posts.push([B.x0,z],[B.x1,z])
for (const [cx,cz,start] of [[B.x0+radius,B.z0+radius,180],[B.x1-radius,B.z0+radius,270],[B.x1-radius,B.z1-radius,0],[B.x0+radius,B.z1-radius,90]]) {
  for (let a = 15; a < 90; a += 30) {
    const angle = (start+a)*Math.PI/180
    posts.push([cx+radius*Math.cos(angle),cz+radius*Math.sin(angle)])
  }
}

export const MapDecor = memo(function MapDecor({v, floorId, mini = false}: {v: Village; floorId: string; mini?: boolean}) {
  const id = useId().replaceAll(':','')
  const items = useMemo(() => mapPlants(v, floorId), [v, floorId])
  const ref = (kind: string) => `#${id}-${kind}`
  return <g aria-hidden="true" pointerEvents="none">
    <defs>
      <g id={`${id}-grass`} fill="var(--map-leaf)">
        <path d="M-.3 .3Q-1.4-.2-1.6-1.5Q-.4-1.1-.3.3M0 .3Q-.4-1.2.2-2Q.7-1.1 0 .3M.4.3Q.5-1 1.5-1.3Q1.1-.1.4.3" />
      </g>
      <g id={`${id}-flower`}>
        <ellipse cy=".6" rx=".9" ry=".22" fill="var(--map-shadow)" />
        <g fill="var(--bg-cream)"><circle cy="-.65" r=".45"/><circle cx=".62" cy="-.2" r=".45"/><circle cx=".38" cy=".5" r=".45"/><circle cx="-.38" cy=".5" r=".45"/><circle cx="-.62" cy="-.2" r=".45"/></g>
        <circle r=".28" fill="var(--map-pollen)"/>
      </g>
      <g id={`${id}-yellow`}>
        <g fill="var(--map-petal)"><circle cy="-.65" r=".45"/><circle cx=".62" cy="-.2" r=".45"/><circle cx=".38" cy=".5" r=".45"/><circle cx="-.38" cy=".5" r=".45"/><circle cx="-.62" cy="-.2" r=".45"/></g><circle r=".28" fill="var(--map-pollen)"/>
      </g>
      <g id={`${id}-bush`}>
        <ellipse cy=".3" rx="2.5" ry=".5" fill="var(--map-shadow)"/>
        <path d="M-2.5 0Q-3-1.1-1.7-1.4Q-1.9-2.6-.5-2.4Q.5-3 1.1-1.7Q2.7-2 2.6-.4Q2.5.4 0 .3Q-2 .4-2.5 0" fill="var(--map-leaf)"/>
      </g>
      <g id={`${id}-tree`}>
        <ellipse cy=".3" rx="2.5" ry=".55" fill="var(--map-shadow)"/>
        <path d="M-.6 0L-.45-4H.4L.65 0Z" fill="var(--map-trunk)"/>
        <path d="M-3-3Q-5-3.1-4.4-5Q-5-7-2.8-7.5Q-2.8-9.6-.8-9.4Q1-10.4 2.1-8.6Q4.5-8.8 4.5-6.5Q6-5 4.2-3.8Q3-2.4 1.8-3Q-.5-1.6-3-3" fill="currentColor"/>
        <path d="M-3-3Q-5-3.1-4.4-5Q-4.5-6-4-6.5Q-3.5-3.7-1.6-4Q0-2.7 2-3.5Q3.3-2.5 4.2-3.8Q3-2.4 1.8-3Q-.5-1.6-3-3" fill="var(--map-shadow)"/>
      </g>
      <g id={`${id}-trees`}><use href={ref('tree')} x="-2.4" color="var(--map-tree)"/><use href={ref('tree')} transform="translate(2.6 1) scale(.7)" color="var(--map-tree-light)"/></g>
    </defs>
    {!mini && items.map((p,i)=><use key={i} href={ref(p.kind)} transform={`translate(${p.x} ${p.z})`} />)}
    <g fill="none" strokeLinejoin="round">
      <rect x={B.x0} y={B.z0+.25} width={B.x1-B.x0} height={B.z1-B.z0} rx={radius} stroke="var(--map-shadow)" strokeWidth=".85"/>
      <rect x={B.x0} y={B.z0} width={B.x1-B.x0} height={B.z1-B.z0} rx={radius} stroke="var(--map-fence-edge)" strokeWidth={mini ? .65 : .55}/>
      <rect x={B.x0} y={B.z0-.12} width={B.x1-B.x0} height={B.z1-B.z0} rx={radius} stroke="var(--scene-btn-cream)" strokeWidth=".28"/>
    </g>
    {!mini && posts.map(([x,z],i)=><g key={i} transform={`translate(${x} ${z})`}><rect x="-.34" y="-.65" width=".68" height="1.3" rx=".3" fill="var(--map-fence-edge)"/><rect x="-.3" y="-.72" width=".5" height="1.1" rx=".24" fill="var(--scene-btn-cream)"/><path d="M-.1-.45v.52" stroke="var(--bg-cream)" strokeWidth=".13" strokeLinecap="round"/></g>)}
  </g>
})
