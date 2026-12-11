'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from '@/lib/nav'
import { KIND_META } from '../data/notifications'
import { toAppNotice, useNotificationCreated, useReadNotification, type AppNotice } from '../api/notifications'
import { NOTICE_CARD_MS, dropNoticeCard, pushNoticeCard, shouldShowNoticeCard, type NoticeCard } from '../lib/noticeCards'
import { armNoticeSound, noticeSoundOn, playNoticeChime } from '../lib/noticeSound'
import { CloseIcon } from './Icons'
import styles from './NoticeCards.module.css'

/**
 * 카드 한 장: 종류 아이콘(갈래 색 · 한 글자) + 제목 + 보조 설명 + 닫기. 5초 뒤 사라지고, 마우스를 올리거나 초점이 들어가 있는 동안은 세지 않는다.
 * seq 가 바뀌면(같은 알림이 다시 옴) 처음부터 다시 센다
 */
function Card({ card, onOpen, onClose }: { card: NoticeCard; onOpen: (n: AppNotice) => void; onClose: (id: string) => void }) {
  // 마우스가 올라가 있는지와 초점이 안에 있는지는 따로 센다. 하나라도 남아 있으면 멈춘다 (마우스만 나가도 초점이 있으면 남는다)
  const [hover, setHover] = useState(false)
  const [focused, setFocused] = useState(false)
  const held = hover || focused
  const n = card.notice
  const k = KIND_META[n.kind]
  useEffect(() => {
    if (held) return
    const t = setTimeout(() => onClose(card.id), NOTICE_CARD_MS)
    return () => clearTimeout(t)
  }, [held, card.id, card.seq, onClose])
  return (
    <div className={styles.card}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false) }}>
      <button type="button" className={styles.main} onClick={() => onOpen(n)} title={n.label}>
        <span className={styles.kind} style={{ background: k.bg }} aria-hidden>{k.label}</span>
        <span className={styles.body}>
          <strong><span className="sr-only">{n.kind} 알림: </span>{n.title}</strong>
          {n.sub && <small>{n.sub}</small>}
        </span>
      </button>
      <button type="button" className={styles.close} aria-label="알림 닫기" onClick={() => onClose(card.id)}>
        <CloseIcon size={16} />
      </button>
    </div>
  )
}

/**
 * 새 알림 카드 (명세 09 "알림 – 새 알림 카드", KAN-130). 로그인 뒤 화면 틀(AppShell)에 한 번만 둔다.
 * 실시간 소식 NOTIFICATION_CREATED(새 알림 한 줄)를 받으면 GNB 바로 아래 가운데에 카드를 띄우고 차임을 울린다.
 * - 보고 있는 탭에서만. 숨은 탭 · 이미 읽은 알림 · 지금 보고 있는 대화방의 새 메시지는 띄우지 않는다 (lib/noticeCards.ts)
 * - 누르면 그 알림의 화면으로 가고 읽음 처리 (알림 한 줄을 눌렀을 때와 같다). ×는 닫기만 하고 읽음으로 바꾸지 않는다
 * - 3장까지 쌓이고, 같은 알림이 다시 오면 그 카드를 바꾼다
 * - 소리는 설정 › 알림 설정의 "알림 소리"가 켜져 있을 때만 (lib/noticeSound.ts)
 * - 앱 바탕(#root) 밖, body 바로 아래에 그린다. 팝업이 열리면 #root 가 inert 가 되므로(components/Modal.tsx) 그 안에 두면 팝업 위에 보여도 누를 수 없다.
 *   data-over-modal: 팝업의 초점 가두기가 이 영역을 함께 돈다
 */
const noSub = () => () => {}
export default function NoticeCards() {
  const [cards, setCards] = useState<NoticeCard[]>([])
  const seq = useRef(0)
  const { pathname } = useLocation()
  const path = useRef(pathname)
  useEffect(() => { path.current = pathname }, [pathname])
  const navigate = useNavigate()
  const read = useReadNotification()

  useEffect(() => armNoticeSound(), [])

  useNotificationCreated((d) => {
    const visible = typeof document === 'undefined' || document.visibilityState === 'visible'
    if (!shouldShowNoticeCard(d, { pathname: path.current, visible })) return
    const notice = toAppNotice(d)
    seq.current += 1
    const s = seq.current
    setCards((c) => pushNoticeCard(c, notice, s))
    if (noticeSoundOn()) playNoticeChime()
  })

  const close = useCallback((id: string) => setCards((c) => dropNoticeCard(c, id)), [])
  const open = (n: AppNotice) => { read(n); close(n.id); navigate(n.to) }

  // 서버 렌더링 · 첫 그리기에는 body 가 없다 → 붙은 뒤에 그린다
  const mounted = useSyncExternalStore(noSub, () => true, () => false)
  if (!mounted) return null
  // 빈 영역을 늘 둔다: 보조 기술은 이미 있는 live 영역에 내용이 들어올 때 읽어 준다
  return createPortal(
    <div className={styles.stack} role="status" aria-live="polite" aria-label="새 알림" data-over-modal="">
      {cards.map((c) => <Card key={c.id} card={c} onOpen={open} onClose={close} />)}
    </div>,
    document.body,
  )
}
