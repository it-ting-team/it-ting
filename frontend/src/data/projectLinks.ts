/**
 * 관통 프로젝트 링크의 목 저장소 (KAN-168). 백엔드 대신 메모리 + sessionStorage (data/myBurrow 와 같은 방식)
 * - 내 링크: 'digul.myProjects' 에 저장. 처음에는 비어 있음 (내 땅굴의 "관통 프로젝트를 올려 보세요" 안내가 보임)
 * - 남의 링크: 사람 id 로 정해지는 예시 (0 ~ 5개). 화면은 이 파일을 바로 읽지 않고 목 서버(api/burrow · api/explore mock)만 읽는다
 */
import { ME_ID } from './mock'
import type { ProjectLink } from './types'

const KEY = 'digul.myProjects'
let mine: ProjectLink[] | null = null

export function getMyProjects(): ProjectLink[] {
  if (mine) return mine
  try { const v = sessionStorage.getItem(KEY); if (v) { mine = JSON.parse(v) as ProjectLink[]; return mine } } catch { /* 저장소 없음 */ }
  return []
}
export function setMyProjects(list: ProjectLink[]) {
  mine = list
  try { sessionStorage.setItem(KEY, JSON.stringify(list)) } catch { /* 무시: 메모리로 이 페이지 안에서는 이어짐 */ }
}
let seq = 0
/** 새 줄의 id (서버의 AUTO_INCREMENT 대신) */
export const newProjectId = () => `pl-${Date.now().toString(36)}-${++seq}`

const SAMPLES: Omit<ProjectLink, 'id'>[] = [
  { title: '오늘 뭐 먹지', summary: '점심 메뉴를 같이 고르는 투표 서비스', url: 'https://github.com/ssafy-example/lunch-vote' },
  { title: '싸피 스터디 매칭', summary: '관심 기술로 스터디원을 찾아 줘요', url: 'https://study-match.example.com' },
  { title: '동네 러닝 크루', summary: '', url: 'https://www.notion.so/run-crew-retrospective' },
  { title: '알고리즘 오답 노트', summary: '틀린 문제를 다시 풀게 알려 주는 확장 프로그램', url: 'https://lab.ssafy.com/s14-final/algo-note' },
  { title: '반려 식물 일기', summary: '물 주는 날을 알려 주는 식물 다이어리', url: 'https://plant-diary.example.com/intro' },
]
const COUNTS = [0, 0, 1, 2, 3, 5]
const hash = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h }

/** 그 사람의 프로젝트 링크 (순서대로). 나는 저장한 값, 남은 id 로 정해지는 예시 */
export function projectsOfUser(userId: string): ProjectLink[] {
  if (userId === ME_ID) return getMyProjects()
  const h = hash(userId)
  const n = COUNTS[h % COUNTS.length]
  return Array.from({ length: n }, (_, i) => ({ id: `pl-${userId}-${i + 1}`, ...SAMPLES[(h + i) % SAMPLES.length] }))
}
