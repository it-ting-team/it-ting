import { useEffect, useRef, useState } from 'react'
import Modal from './Modal'
import { browserSettings, detectGraphics, isGoogleChrome } from '../lib/graphicsTier'
import { KEY_SEEN_SOFT, dismissGpuPopup, gpuStore, resetGpuDismiss, useGpuPopupOpen } from '../lib/gpuNotice'
import chromeShot from '../assets/gpu/chrome-gpu-setting.png'
import s from './GpuNotice.module.css'

/*
 * 그래픽 가속이 꺼진 PC에서 3D 화면에 들어오면 가운데 팝업으로 먼저 알림 (docs/gpu-fallback-research.md 4번, KAN-115).
 * 예전에는 화면 위쪽 안내 띠였는데 놓치기 쉬워서 팝업으로 바꿈. 띄울지는 lib/gpuNotice.ts
 * - 웹페이지는 chrome://settings 를 열 수 없음(실측) → 주소 복사 + 붙여넣기 안내
 * - Chrome 이면 설정 화면 캡처를 설명 그림으로. Edge 등은 browserSettings() 글 안내만
 * - "이대로 볼게요"(Esc · 바깥 클릭도 같음)를 누르면 기억. 다음에 가속이 켜져 있으면 "선명해졌어요" 한 번
 * - 팝업이 떠 있는 동안 내 땅굴 둘러보기는 기다림 (MyBurrow)
 * - 시연: 주소에 ?gpu=soft
 */
export default function GpuNotice() {
  const open = useGpuPopupOpen()
  const [copied, setCopied] = useState(false)
  const [fixed, setFixed] = useState(false)
  const urlRef = useRef<HTMLElement>(null)
  const { tier } = detectGraphics()
  const cfg = browserSettings()

  useEffect(() => {
    if (tier === 'software') gpuStore.set(KEY_SEEN_SOFT, '1')
    else if (gpuStore.get(KEY_SEEN_SOFT) === '1') {
      // 지난번엔 꺼져 있었는데 지금은 켜짐 → 한 번만 축하
      gpuStore.del(KEY_SEEN_SOFT)
      resetGpuDismiss()
      setFixed(true)
      const t = setTimeout(() => setFixed(false), 4000)
      return () => clearTimeout(t)
    }
  }, [tier])

  if (fixed) {
    return <div className={s.toast} role="status">그래픽 가속이 켜졌어요. 이제 땅굴이 선명하고 부드럽게 움직여요!</div>
  }
  if (!open) return null

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(cfg.url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // 복사가 막히면 주소 글자를 선택해 둠 → 바로 Ctrl+C
      const el = urlRef.current
      const sel = window.getSelection()
      if (el && sel) { const r = document.createRange(); r.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(r) }
    }
  }

  return (
    <Modal open onClose={dismissGpuPopup} width={540} labelledBy="gpu-notice-title" hideClose>
      <div className={s.pop}>
        <div className={s.head}>
          <span className={s.icon} aria-hidden>🐢</span>
          <div className={s.text}>
            <h2 id="gpu-notice-title" className={s.title}>땅굴이 느리게 움직이나요?</h2>
            <p>지금 브라우저가 그래픽카드를 쓰지 않고 있어서 화질을 낮춰 보여 주고 있어요. 설정 하나만 켜면 선명하고 부드러워져요.</p>
          </div>
        </div>
        {isGoogleChrome() && (
          <img
            className={s.shot}
            src={chromeShot}
            width={720}
            height={160}
            alt="Chrome 설정의 시스템 화면. '가능한 경우 그래픽 가속 사용' 토글이 켜져 있는 모습"
          />
        )}
        <ol className={s.steps}>
          <li>
            <span>아래 주소를 복사해서 <b>새 탭 주소창</b>에 붙여넣고 Enter</span>
            <span className={s.copyRow}>
              <code ref={urlRef} className={s.url}>{cfg.url}</code>
              <button type="button" className={s.copy} onClick={copy}>{copied ? '복사했어요' : '주소 복사'}</button>
            </span>
          </li>
          <li><span><b>{cfg.toggle}</b>을 켜기 ({cfg.menu})</span></li>
          <li><span>옆에 나오는 <b>다시 시작</b> 누르기. 열려 있던 탭은 그대로 돌아와요</span></li>
          <li className={s.note}>토글이 회색으로 잠겨 있으면 관리자가 막아 둔 PC예요. 이때는 지금 화질로 계속 볼 수 있어요.</li>
        </ol>
        <div className={s.actions}>
          <button type="button" className={s.ghost} onClick={dismissGpuPopup}>이대로 볼게요</button>
        </div>
      </div>
    </Modal>
  )
}
