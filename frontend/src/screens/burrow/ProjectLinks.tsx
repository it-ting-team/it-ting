import { useId, useRef, useState } from 'react'
import { ExternalLinkIcon, PlusIcon } from '../../components/Icons'
import type { ProjectLink } from '../../data/types'
import { domainOf, isHttpUrl } from '../../lib/validation'
import p from './ProjectLinks.module.css'

/** 접힌 채로 보이는 카드 수. 넘으면 "더 보기 (N)" */
export const PROJECTS_SHOWN = 3

/**
 * "관통 프로젝트" 칸 (KAN-168, 명세 04 내 땅굴 · 05 방노트). 내 땅굴 "내 정보" · 남의 땅굴 방노트 · 탐색 방노트의 Q&A 바로 위
 * - 링크마다 카드 한 장: 제목(굵게) · 한 줄 소개(있을 때만) · 도메인 + 바깥 링크 아이콘. 누르면 새 탭 (rel="noopener noreferrer")
 * - 3개까지 보이고 넘으면 "더 보기 (N)" ↔ "접기"
 * - 비었을 때: 내 땅굴(onAdd 를 줌)은 안내 + [추가], 그 밖에는 칸을 그리지 않음
 * - http(s) 가 아닌 주소는 링크로 그리지 않음 (서버가 막지만 화면도 한 번 더 봄)
 */
export function ProjectLinks({ projects, onAdd }: { projects: ProjectLink[]; onAdd?: () => void }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const list = useRef<HTMLUListElement>(null)
  if (!projects.length && !onAdd) return null

  const more = projects.length - PROJECTS_SHOWN
  const shown = open ? projects : projects.slice(0, PROJECTS_SHOWN)
  const toggle = (e: React.MouseEvent) => {
    const next = !open
    setOpen(next)
    // 키보드로 펼쳤으면 새로 나온 첫 카드로 초점 (마우스면 그대로)
    if (next && e.detail === 0) requestAnimationFrame(() => list.current?.querySelectorAll<HTMLElement>('a')[PROJECTS_SHOWN]?.focus())
  }

  return (
    <section className={p.sec} aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className={`display ${p.title}`}>관통 프로젝트</h3>
      {projects.length ? (
        <>
          <ul ref={list} id={`${id}-list`} className={p.list}>
            {shown.map((x) => <li key={x.id}><ProjectCard project={x} /></li>)}
          </ul>
          {more > 0 && (
            <button type="button" className={p.more} aria-expanded={open} aria-controls={`${id}-list`} onClick={toggle}>
              {open ? '접기' : `더 보기 (${more})`}
            </button>
          )}
        </>
      ) : (
        <div className={p.empty}>
          <p>관통 프로젝트를 올려 보세요.</p>
          <button type="button" className={p.add} onClick={onAdd}><PlusIcon size={12} /> 추가</button>
        </div>
      )}
    </section>
  )
}

function ProjectCard({ project: x }: { project: ProjectLink }) {
  const body = (
    <>
      <strong className={p.cardTitle}>{x.title}</strong>
      {x.summary && <span className={p.cardSummary}>{x.summary}</span>}
      <span className={p.cardDomain}><span>{domainOf(x.url)}</span><ExternalLinkIcon size={12} /></span>
    </>
  )
  if (!isHttpUrl(x.url)) return <div className={p.card}>{body}</div>
  return (
    <a className={`${p.card} ${p.cardLink}`} href={x.url} target="_blank" rel="noopener noreferrer">
      {body}
      <span className="sr-only"> (새 탭에서 열림)</span>
    </a>
  )
}
