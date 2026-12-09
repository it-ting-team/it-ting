import type { ReactNode } from 'react'
import woodSign from '../assets/wood-sign.png'

/**
 * 화면 제목 나무 팻말 (Figma 03. Screens 채팅 1308:13332 · 모임 494:13712, 225×75 나무 판 + Do Hyeon 28px).
 * 모임 · 내 모임 · 게시판 · 내가 쓴 글 · 댓글 단 글 · 저장한 글 · 채팅 · 알림 · 설정 제목이 같이 씀 (KAN-121, 2026-12-09 팀 피드백).
 * 나무 판 그림(assets/wood-sign.png)은 Figma 그림을 225×75의 3배로 줄인 것. Figma 처럼 위아래를 뒤집어 깐다.
 * 글자가 길면 판이 옆으로 늘어난다. 모양은 styles/global.css 의 .page-sign
 */
export default function PageSign({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h1 className={className ? `page-sign ${className}` : 'page-sign'}>
      <img className="page-sign-board" src={woodSign} alt="" aria-hidden draggable={false} />
      <span>{children}</span>
    </h1>
  )
}
