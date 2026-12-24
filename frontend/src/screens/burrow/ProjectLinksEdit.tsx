import { useEffect, useId, useRef, useState } from 'react'
import { ArrowDownIcon, ArrowUpIcon, CloseIcon, PenIcon, PlusIcon } from '../../components/Icons'
import { filledProjects, isBlankProject, type ProjectDraft } from '../../api/burrow'
import { MSG, PROJECT_LINKS_MAX, RULES, clampText, domainOf, lengthOf, projectUrlMessage } from '../../lib/validation'
import s from './Burrow.module.css'
import m from './MyBurrow.module.css'
import p from './ProjectLinks.module.css'

const T = RULES.projectTitle, S = RULES.projectSummary, U = RULES.projectUrl

let seq = 0
/** 새 줄 (아직 저장하지 않음). key 는 화면에서만 쓰는 이름표 */
export const blankProject = (): ProjectDraft => ({ key: `new-${++seq}`, id: null, title: '', summary: '', url: '' })

/** 한 줄의 칸별 안내 (괜찮으면 null). 빈 필수 칸도 여기서는 오류다 */
export function projectDraftErrors(x: ProjectDraft): { title: string | null; summary: string | null; url: string | null } {
  const title = x.title.trim(), url = x.url.trim()
  return {
    title: !title ? MSG.required(T.label) : lengthOf(title) > T.max ? MSG.tooLong(T.label, T.max) : null,
    summary: lengthOf(x.summary.trim()) > S.max ? MSG.tooLong(S.label, S.max) : null,
    url: !url ? MSG.required(U.label) : projectUrlMessage(url),
  }
}
const hasError = (x: ProjectDraft) => Object.values(projectDraftErrors(x)).some(Boolean)
/** 저장할 수 있는지: 적다 만 줄이 없고 30개 이하 ("추가"만 누른 빈 줄은 세지 않음) */
export function projectsValid(list: ProjectDraft[] | undefined): boolean {
  const filled = filledProjects(list)
  return filled.length <= PROJECT_LINKS_MAX && !filled.some(hasError)
}

/**
 * 내 정보 수정의 "관통 프로젝트" 영역 (KAN-168, 명세 04 내 정보 수정). 여기서 바꾼 것은 "저장하기"를 눌러야 반영된다
 * - 링크마다 한 줄: 제목 · 도메인 + ↑ ↓(순서) · 수정 · 삭제. "추가" · "수정"을 누르면 그 자리에서 제목 · 한 줄 소개 · 주소 칸이 펼쳐짐
 * - 주소가 http:// · https:// 로 시작하지 않거나 형식이 틀리면 칸 밑에 바로 안내. 빈 필수 칸은 그 칸을 떠난 뒤에 안내
 * - 적다 만 줄은 접히지 않고, 아무것도 적지 않은 새 줄은 다른 줄을 열거나 저장할 때 사라짐
 * - 30개가 되면 "추가"를 끄고 까닭을 보여 줌 (서버 안전 상한)
 */
export default function ProjectLinksEdit({ value, onChange, initialOpenKey = null }: {
  value: ProjectDraft[]
  onChange: (next: ProjectDraft[]) => void
  /** 처음부터 펼쳐 초점을 줄 줄 (내 땅굴의 빈 칸 [추가]로 들어왔을 때의 새 줄) */
  initialOpenKey?: string | null
}) {
  const uid = useId()
  const [openKey, setOpenKey] = useState<string | null>(initialOpenKey)
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set())
  const [live, setLive] = useState('')
  // 바꾼 뒤 초점을 줄 곳 (요소 id). 다시 그린 다음에 옮김
  const focusNext = useRef<string | null>(initialOpenKey ? `${uid}-${initialOpenKey}-title` : null)
  useEffect(() => {
    const id = focusNext.current
    if (!id) return
    focusNext.current = null
    const el = document.getElementById(id) as HTMLButtonElement | HTMLInputElement | null
    if (!el) return
    // 맨 위 · 맨 아래로 옮겨 그 버튼이 꺼졌으면 맞은편 버튼으로
    const alt = el instanceof HTMLButtonElement && el.disabled ? document.getElementById(id.endsWith('-up') ? id.replace(/-up$/, '-down') : id.replace(/-down$/, '-up')) : null
    ;(alt ?? el).focus()
  })

  const full = filledProjects(value).length >= PROJECT_LINKS_MAX
  const nameOf = (x: ProjectDraft) => x.title.trim() || '새 프로젝트'
  /** 한 줄만 엶 (null 이면 모두 접음). 아무것도 적지 않은 다른 새 줄은 지움 */
  const open = (key: string | null, list: ProjectDraft[] = value) => {
    const next = list.filter((x) => x.key === key || !isBlankProject(x))
    if (next.length !== value.length || list !== value) onChange(next)
    setOpenKey(key)
  }
  const add = () => {
    const x = blankProject()
    focusNext.current = `${uid}-${x.key}-title`
    open(x.key, [...value, x])
  }
  const edit = (x: ProjectDraft) => { focusNext.current = `${uid}-${x.key}-title`; open(x.key) }
  const done = (x: ProjectDraft) => { focusNext.current = `${uid}-${x.key}-edit`; open(null) }
  const remove = (i: number) => {
    const x = value[i]
    const after = value[i + 1] ?? value[i - 1]
    focusNext.current = after ? `${uid}-${after.key}-edit` : `${uid}-add`
    if (openKey === x.key) setOpenKey(null)
    onChange(value.filter((_, j) => j !== i))
    setLive(`${nameOf(x)}을(를) 지웠어요`)
  }
  const move = (i: number, by: -1 | 1) => {
    const j = i + by
    if (j < 0 || j >= value.length) return
    const next = [...value]
    ;[next[i], next[j]] = [next[j], next[i]]
    focusNext.current = `${uid}-${value[i].key}-${by < 0 ? 'up' : 'down'}`
    onChange(next)
    setLive(`${nameOf(value[i])}을(를) ${j + 1}번째로 옮겼어요`)
  }
  const patch = (key: string, part: Partial<ProjectDraft>) => onChange(value.map((x) => (x.key === key ? { ...x, ...part } : x)))
  const touch = (key: string, field: string) => setTouched((t) => (t.has(`${key}:${field}`) ? t : new Set(t).add(`${key}:${field}`)))

  return (
    <>
      {value.length > 0 && (
        <ul className={p.editList}>
          {value.map((x, i) => {
            const err = projectDraftErrors(x)
            const blank = isBlankProject(x)
            // 적다 만 줄은 접히지 않음 (어디가 틀렸는지 보여야 저장할 수 있음)
            const isOpen = openKey === x.key || (!blank && hasError(x))
            // 빈 필수 칸은 그 칸을 떠났거나, 다른 줄을 보러 갔는데도 남아 있을 때 안내. 형식이 틀린 주소는 바로
            const show = (field: 'title' | 'url', filled: boolean) => (filled || touched.has(`${x.key}:${field}`) || (openKey !== x.key && !blank) ? err[field] : null)
            const titleMsg = show('title', !!x.title.trim())
            const urlMsg = show('url', !!x.url.trim())
            const base = `${uid}-${x.key}`
            const name = nameOf(x)
            return (
              <li key={x.key} className={`${p.item} ${isOpen ? p.itemOpen : ''}`}>
                <div className={p.itemHead}>
                  <div className={`${p.itemName} ${x.title.trim() ? '' : p.itemNew}`}>
                    <strong>{name}</strong>
                    {domainOf(x.url) && <span>{domainOf(x.url)}</span>}
                  </div>
                  <button type="button" id={`${base}-up`} className={p.tool} onClick={() => move(i, -1)} disabled={i === 0} aria-label={`${name} 위로`} title="위로"><ArrowUpIcon size={14} /></button>
                  <button type="button" id={`${base}-down`} className={p.tool} onClick={() => move(i, 1)} disabled={i === value.length - 1} aria-label={`${name} 아래로`} title="아래로"><ArrowDownIcon size={14} /></button>
                  <button type="button" id={`${base}-edit`} className={p.tool} onClick={() => edit(x)} disabled={isOpen} aria-label={`${name} 수정`} title="수정"><PenIcon size={14} /></button>
                  <button type="button" className={`${p.tool} ${p.toolDanger}`} onClick={() => remove(i)} aria-label={`${name} 삭제`} title="삭제"><CloseIcon size={14} /></button>
                </div>
                {isOpen && (
                  <div className={p.itemBody}>
                    <div className={p.sub}>
                      <label htmlFor={`${base}-title`}>제목 <span>{lengthOf(x.title)} / {T.max}</span></label>
                      <input id={`${base}-title`} value={x.title} autoComplete="off" placeholder="프로젝트 이름" aria-invalid={!!titleMsg} aria-describedby={titleMsg ? `${base}-title-msg` : undefined}
                        onChange={(e) => patch(x.key, { title: clampText(e.target.value, T.max) })} onBlur={() => touch(x.key, 'title')} />
                      {titleMsg && <small id={`${base}-title-msg`} className={m.msgBad} role="alert">{titleMsg}</small>}
                    </div>
                    <div className={p.sub}>
                      <label htmlFor={`${base}-summary`}>한 줄 소개 <span>{lengthOf(x.summary)} / {S.max}</span></label>
                      <input id={`${base}-summary`} value={x.summary} autoComplete="off" placeholder="어떤 프로젝트인지 한 줄로 (선택)"
                        onChange={(e) => patch(x.key, { summary: clampText(e.target.value, S.max) })} />
                    </div>
                    <div className={p.sub}>
                      <label htmlFor={`${base}-url`}>주소</label>
                      <input id={`${base}-url`} type="url" inputMode="url" value={x.url} autoComplete="off" spellCheck={false} placeholder="https://" aria-invalid={!!urlMsg} aria-describedby={urlMsg ? `${base}-url-msg` : undefined}
                        onChange={(e) => patch(x.key, { url: clampText(e.target.value, U.max) })} onBlur={() => touch(x.key, 'url')} />
                      {urlMsg && <small id={`${base}-url-msg`} className={m.msgBad} role="alert">{urlMsg}</small>}
                    </div>
                    {!hasError(x) && <button type="button" className={p.done} onClick={() => done(x)}>접기</button>}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <button type="button" id={`${uid}-add`} className={s.dashedBtn} onClick={add} disabled={full}><PlusIcon size={14} /> 프로젝트 추가</button>
      {full && <small className={m.msgInfo}>{PROJECT_LINKS_MAX}개까지 올릴 수 있어요.</small>}
      <span className="sr-only" role="status">{live}</span>
    </>
  )
}
