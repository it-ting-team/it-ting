import { useState } from 'react'
import { useBlocker } from '@/lib/nav'
import MoleDresser from '../../components/MoleDresser'
import { CloseIcon } from '../../components/Icons'
import { WALLPAPERS, tileUrl, wallpaperOf } from '../../data/wallpapers'
import UnsavedDialog from './UnsavedDialog'
import s from './Burrow.module.css'

type Tab = 'mole' | 'wallpaper'
const TABS: { id: Tab; name: string }[] = [{ id: 'mole', name: '두더지' }, { id: 'wallpaper', name: '벽지' }]

/** 벽지 견본 (타일 그림, 01 기본은 단색) */
const swatchOf = (id: string) => {
  const w = wallpaperOf(id)
  const u = tileUrl(w.id, 512)
  return u ? { backgroundImage: `url(${u})`, backgroundSize: '56px', backgroundColor: w.avg_color_srgb } : { backgroundColor: w.solid_color ?? w.avg_color_srgb }
}

/**
 * 땅굴 – 꾸미기 모드 (명세 04 "꾸미기 모드", KAN-161). "두더지 | 벽지" 탭 둘, "취소 / 저장하기"는 탭과 상관없이 하나
 * 가구는 세부 관심사마다 하나로 정해져 있어 고르지 않는다 (명세 00 공통 5 · 04 "가구와 땅굴 무드"). 가구 탭은 2026-11-23 에 뺐고
 * (Figma 711:7994, 명세 open-issues 의 "Figma 와 다른 곳"), 하나 남았던 "두더지" 탭 줄은 2026-12-09 에 지웠다가 벽지 탭이 생겨 다시 둠.
 * 벽지 고르기 화면은 Figma 시안이 없다 (명세 open-issues).
 * 두더지 탭: 1 지금 착용 중 / 2 부위 탭 / 3 부위마다 하나("없음"이면 벗기, 최대 4개), 고르면 땅굴 안 두더지에 바로 보임
 * 벽지 탭: "자동"(대표 관심사를 따름 = 고른 벽지를 비움) + 벽지 8종의 견본. 고르면 저장하기 전에도 땅굴 벽에 바로 보임
 * 취소 · ×: 들어오기 전 모습으로 (바꾼 게 있으면 00 공통 18) / 저장하기: 바뀐 값만 저장(PATCH /me/mole, PATCH /me/burrow) → 내 땅굴로 + 완료 토스트
 * 두 탭은 숨기기만 하고 내리지 않는다 (두더지 탭에서 보던 부위가 벽지 탭에 다녀와도 그대로)
 */
export default function DecorPanel({ worn, setWorn, wallpaperId, setWallpaperId, autoWallpaperId, dirty, saving, onCancel, onSave }: {
  worn: string[]; setWorn: (w: string[]) => void
  /** 고른 벽지의 앱 id. null = "자동"(대표 관심사를 따름) */
  wallpaperId: string | null; setWallpaperId: (id: string | null) => void
  /** "자동"일 때 보이는 벽지 (대표 관심사로 계산한 값). "자동" 견본에 그림 */
  autoWallpaperId: string
  dirty: boolean
  saving?: boolean
  onCancel: () => void; onSave: () => void
}) {
  const [tab, setTab] = useState<Tab>('mole')
  const [ask, setAsk] = useState(false)
  const leave = () => (dirty ? setAsk(true) : onCancel())
  // 바꾼 것이 있는데 다른 화면으로 가면(상단 메뉴 · 뒤로 가기 등) 저장 전 확인 (00 공통 18, 내 정보 수정 · 모임 · 글쓰기와 같은 방식)
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname)
  return (
    <aside className={`${s.panel} ${s.formPanel}`} aria-label="땅굴 꾸미기">
      <div className={s.panelHead}>
        <h2 className="display">땅굴 꾸미기</h2>
        <button className={s.closeBtn} onClick={leave} aria-label="꾸미기 닫기"><CloseIcon size={18} /></button>
      </div>
      <div className={s.segment} role="tablist" aria-label="꾸밀 것">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" id={`decor-tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`decor-panel-${t.id}`}
            className={tab === t.id ? s.segOn : s.seg} onClick={() => setTab(t.id)}>{t.name}</button>
        ))}
      </div>
      <div className={s.decorBody} role="tabpanel" id="decor-panel-mole" aria-labelledby="decor-tab-mole" hidden={tab !== 'mole'}>
        <MoleDresser worn={worn} onChange={setWorn} compact />
      </div>
      <div className={s.decorBody} role="tabpanel" id="decor-panel-wallpaper" aria-labelledby="decor-tab-wallpaper" hidden={tab !== 'wallpaper'}>
        <p className={s.wallNote}>고른 벽지는 놀러 온 사람에게도 보여요.<br />&lsquo;자동&rsquo;은 대표 관심사를 따라 정해져요.</p>
        <div className={s.wallGrid} role="group" aria-label="벽지 고르기">
          <button type="button" className={wallpaperId === null ? s.wallItemOn : s.wallItem} aria-pressed={wallpaperId === null} onClick={() => setWallpaperId(null)}>
            <i className={s.wallSwatch} style={swatchOf(autoWallpaperId)} aria-hidden />
            <span>자동</span>
            <small>지금 {wallpaperOf(autoWallpaperId).name_ko}</small>
            {wallpaperId === null && <b className={s.wallCheck} aria-hidden>✓</b>}
          </button>
          {WALLPAPERS.map((w) => {
            const on = wallpaperId === w.id
            return (
              <button key={w.id} type="button" className={on ? s.wallItemOn : s.wallItem} aria-pressed={on} onClick={() => setWallpaperId(w.id)}>
                <i className={s.wallSwatch} style={swatchOf(w.id)} aria-hidden />
                <span>{w.name_ko}</span>
                {on && <b className={s.wallCheck} aria-hidden>✓</b>}
              </button>
            )
          })}
        </div>
      </div>
      <div className={s.panelActions}>
        <button className="btn btn-line" onClick={leave}>취소</button>
        <button className="btn btn-cta" onClick={onSave} disabled={saving} aria-busy={saving}>{saving ? '저장하는 중…' : '저장하기'}</button>
      </div>
      <UnsavedDialog open={ask} onStay={() => setAsk(false)} onLeave={() => { setAsk(false); onCancel() }} />
      <UnsavedDialog open={blocker.state === 'blocked'} onStay={() => blocker.reset?.()} onLeave={() => blocker.proceed?.()} />
    </aside>
  )
}
