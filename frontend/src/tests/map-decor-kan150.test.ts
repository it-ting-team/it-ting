import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import layout from '../data/fieldLayout150.json'
import { CROPS, cropOf } from '../data/field'
import { buildVillage, cellPos, FIELD_BOUNDS, LADDER, type Layout } from '../screens/burrow/explore-designs/fieldGeo'
import { DECOR_BOUNDS, mapPlants } from '../screens/burrow/explore-designs/MapDecor'
import { CropArt, visibleCrops } from '../screens/burrow/explore-designs/CropArt'

const L = layout as unknown as Layout
const village = (n: number, crop = 'pumpkin') => buildVillage(L, n, [1, 13], 13, crop)

describe('KAN-150 마을 장식', () => {
  it('층 id와 같은 배치에서 새로 계산해도 같고 다른 층은 다르다', () => {
    expect(mapPlants(village(2), '서울|2')).toEqual(mapPlants(village(2), '서울|2'))
    expect(mapPlants(village(2), '서울|2')).not.toEqual(mapPlants(village(2), '서울|3'))
  })
  it.each([1,2,3,4,5,6])('%i개 구역에서 장식은 모든 자리·길·사다리를 피하고 개수를 제한한다', n => {
    const v=village(n), plants=mapPlants(v,'서울|2'), cells=[...v.adj.keys()].map(cellPos)
    expect(plants.length).toBeGreaterThan(6)
    expect(plants.length).toBeLessThanOrEqual(80)
    expect(plants.filter(p=>p.kind==='trees')).toHaveLength(6)
    for (const p of plants) {
      for(const h of v.seats.values()) expect(Math.abs(p.x-h.x)<5.5 && p.z>h.z-3 && p.z<h.z+5).toBe(false)
      for(const [x,z] of cells) expect(Math.abs(p.x-x)<2.8 && Math.abs(p.z-z)<2.8).toBe(false)
      expect(Math.hypot(p.x-LADDER.x,p.z-LADDER.z)).toBeGreaterThan(5)
    }
    expect(DECOR_BOUNDS.x0).toBeLessThan(FIELD_BOUNDS.x0)
    expect(DECOR_BOUNDS.z0).toBeLessThan(FIELD_BOUNDS.z0)
    // 구역이 늘어도 기존 자리와 길 그래프는 원본 좌표를 그대로 사용한다.
    for(const z of L.zones.slice(0,n)) for(const [seat,x,zPos] of z.holes) expect(v.seats.get(seat)).toMatchObject({x,z:zPos})
  })
  it.each(CROPS.map(c=>c.id))('%s 작물은 원본 좌표·크기를 보존하고 큰 지도 96개·미니맵 24개 이하다', crop => {
    const v=village(6,crop), raw=L.themes.find(t=>t.id===crop)?.crops
    const source=L.zones.flatMap((z,i)=>(raw?.[i]??z.crops).map(t=>({x:t[1],z:t[3],s:t[5]})))
    expect(v.crops).toEqual(source)
    const full=visibleCrops(v,96), mini=visibleCrops(v,24)
    expect(full.length).toBeGreaterThan(0); expect(full.length).toBeLessThanOrEqual(96)
    expect(mini.length).toBeGreaterThan(0); expect(mini.length).toBeLessThanOrEqual(24)
    for(const c of full) expect(source).toContainEqual(c)
    for(const c of mini) expect(source).toContainEqual(c)
    const markup=renderToStaticMarkup(createElement(CropArt,{v,mini:true}))
    expect(markup).toContain(`data-crop-theme="${crop}"`)
    expect((markup.match(/<use /g)??[]).length).toBe(mini.length)
  })
  it('기존 층별 테마를 유지한다', () => {
    const expected=[['서울',2,'pumpkin'],['서울',3,'apple'],['서울',12,'strawberry'],['광주',1,'sweetpotato'],['구미',2,'carrot'],['구미',3,'corn'],['부울경',1,'tomato'],['대전',1,'bread'],['대전',2,'bread']] as const
    for(const [campus,floor,id] of expected) expect(cropOf({campus,floor}).id).toBe(id)
  })
})
