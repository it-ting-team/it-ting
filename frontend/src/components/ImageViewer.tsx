import { useEffect, useState } from 'react'
import Modal from './Modal'
import { ChevronLeft, ChevronRight, CloseIcon } from './Icons'
import styles from './ImageViewer.module.css'

export interface ViewerImage { url: string; alt?: string }

/**
 * 사진 크게 보기 (00 공통 사진 보기, hotfix-v1 18): 커뮤니티 글 · 채팅의 사진을 누르면 서비스 안에서 크게 본다 (새 탭으로 열지 않음).
 * - 어두운 바탕 위에 사진 한 장. 여러 장이면 좌우 화살표 · ← → 키로 넘기고 "1 / 3"을 보여준다
 * - Esc · 바깥 · ✕로 닫는다. 포커스 가두기 · 뒤 화면 inert · 닫으면 연 버튼으로 초점 복귀는 Modal 이 한다
 * - 프로필 사진에는 쓰지 않는다
 */
export default function ImageViewer({ images, index, onClose }: { images: ViewerImage[]; index: number | null; onClose: () => void }) {
  const open = index != null && images.length > 0
  const clamp = (i: number) => Math.min(Math.max(i, 0), Math.max(images.length - 1, 0))
  const [at, setAt] = useState(() => clamp(index ?? 0))
  // 여는 사진이 바뀌면 그 자리에서 바로 맞춤 (effect 로 맞추면 첫 사진이 한 번 비침)
  const [opened, setOpened] = useState(index)
  if (index !== opened) { setOpened(index); if (index != null) setAt(clamp(index)) }
  const many = images.length > 1
  const go = (d: number) => setAt((i) => (i + d + images.length) % images.length)

  useEffect(() => {
    if (!open || !many) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1) }
      else if (e.key === 'ArrowRight') { e.preventDefault(); go(1) }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, many]) // eslint-disable-line react-hooks/exhaustive-deps

  const img = images[at]
  return (
    <Modal open={open} onClose={onClose} hideClose label="사진 크게 보기" backdropClassName={styles.backdrop} boxClassName={styles.box}>
      <button type="button" className={styles.close} onClick={onClose} aria-label="닫기"><CloseIcon size={22} /></button>
      {img && <img className={styles.img} src={img.url} alt={img.alt || `사진 ${at + 1}`} draggable={false} />}
      {many && (
        <>
          <button type="button" className={`${styles.nav} ${styles.prev}`} onClick={() => go(-1)} aria-label="이전 사진"><ChevronLeft size={26} /></button>
          <button type="button" className={`${styles.nav} ${styles.next}`} onClick={() => go(1)} aria-label="다음 사진"><ChevronRight size={26} /></button>
          <p className={styles.count} aria-live="polite">{at + 1} / {images.length}</p>
        </>
      )}
    </Modal>
  )
}
