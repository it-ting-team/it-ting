/**
 * 04 내 땅굴 DTO → 앱 모양 (화면은 이 결과만 쓴다), 화면 값 → 요청 본문.
 * 관심사 id ↔ 앱 이름은 api/onboarding interestMap (이름으로 잇기), 두더지 코드는 api/common/moleCodes (대문자)
 */
import { toAppId, toDtoId } from '../common/ids'
import { toPersonFromDisplay, toProjectLinks, type CampusOption, type Person } from '../common/mappers'
import type { Id, PageDto } from '../common/types'
import { interestIdsOf, wornOfMole, type InterestCatalog } from '../onboarding'
import { tagName } from '../common'
import { wallpaperIdOfCode } from '../common/wallpaperCodes'
import type { GuestbookEntry, ProjectLink } from '../../data/types'
import type { GuestbookEntryDto, MyBurrowDto, ProfileUpdateRequest } from './types'

/** 내 땅굴 (앱 모양). id 는 앱 id 글자 */
export interface MyBurrowVM {
  burrowId: string
  owner: Person
  nickname: string
  campus: string
  gen: number | null
  floor: number
  campusFloorId: string
  /** 안 썼으면 '' */
  intro: string
  /** 프로필 사진으로 쓰는 사진의 앱 id. 없으면 null (주소는 owner.photo) */
  profileImageId: string | null
  /** 직접 고른 벽지의 앱 id (data/wallpapers). 고르지 않았거나 모르는 코드면 null → 대표 관심사로 그림 */
  wallpaperId: string | null
  /** 앱 관심사 이름 (고른 순서, 첫 번째가 대표 관심사 → 벽지를 고르지 않았으면 땅굴 무드) */
  interests: string[]
  /** 저장돼 있는 관심사의 (이름 → 서버 id). 내 정보 수정이 전부터 골라 둔 관심사를 원래 id 로 저장하는 데 쓴다 */
  interestIds: Record<string, Id>
  /** 질문 3개와 답변 (자리 순서). questionId 는 앱 id 글자 */
  answers: { slot: number; questionId: string; question: string; answer: string }[]
  /** 관통 프로젝트 링크 (순서대로, KAN-168) */
  projects: ProjectLink[]
  /** 입은 아이템 id (두더지) */
  worn: string[]
  regularCount: number
  guestbookCount: number
  entrance: { termId: string; campusFloorId: string; slot: number }
}

export function toMyBurrow(d: MyBurrowDto): MyBurrowVM {
  const interests = d.interests.map(tagName)
  const worn = wornOfMole(d.owner.mole)
  const projects = toProjectLinks(d.projects)
  const owner = { ...toPersonFromDisplay(d.owner, d.interests), interests, worn, intro: d.intro ?? '', projects }
  return {
    burrowId: toAppId(d.burrowId), owner,
    nickname: d.owner.nickname ?? '', campus: d.owner.campusName ?? '', gen: d.owner.generation, floor: d.owner.floor ?? 0,
    campusFloorId: toAppId(d.campusFloorId), intro: d.intro ?? '', profileImageId: d.profileImageId == null ? null : toAppId(d.profileImageId),
    wallpaperId: wallpaperIdOfCode(d.wallpaper), interests, interestIds: Object.fromEntries(d.interests.map((i) => [i.name, i.id])),
    answers: [...d.answers].sort((a, b) => a.slot - b.slot).map((a) => ({ slot: a.slot, questionId: toAppId(a.introQuestionId), question: a.question, answer: a.answer })),
    projects, worn, regularCount: d.regularCount, guestbookCount: d.guestbookCount,
    entrance: { termId: toAppId(d.entrance.termId), campusFloorId: toAppId(d.entrance.campusFloorId), slot: d.entrance.slot },
  }
}

/** 내 정보 수정 화면 값 */
export interface ProfileDraft {
  nickname: string
  intro: string
  campus: string
  floor: number
  interests: string[]
  /**
   * 화면을 열 때 저장돼 있던 관심사의 (이름 → 서버 id). 그대로 둔 관심사는 이 id 로 저장한다.
   * 관심사를 다시 고르면 새로 고른 이름은 여기에서 뺀다 (그때의 목록에서 고른 것이므로 목록의 id 가 맞다)
   */
  savedInterestIds?: Record<string, Id>
  qna: { qid: string; a: string }[]
  /** 프로필 사진: 올린 사진의 앱 id 와 주소. 없으면 둘 다 null. 빼면(undefined) 저장할 때 사진을 건드리지 않는다 */
  photoId?: string | null
  photoUrl?: string | null
  /** 관통 프로젝트 링크 (KAN-168). 빼면(undefined) 저장할 때 프로젝트를 건드리지 않는다 */
  projects?: ProjectDraft[]
}
/** 수정 화면의 프로젝트 한 줄. key 는 화면에서만 쓰는 이름표(저장된 줄은 id, 새 줄은 'new-n'), id 가 null 이면 새 줄 */
export interface ProjectDraft {
  key: string
  id: string | null
  title: string
  summary: string
  url: string
}
export const projectDraftsOf = (list: ProjectLink[]): ProjectDraft[] => list.map((p) => ({ key: p.id, id: p.id, title: p.title, summary: p.summary, url: p.url }))
/** 아무것도 적지 않은 새 줄 ("추가"만 누르고 둔 것). 저장 · 바뀐 것 확인 · 검사에서 뺀다 */
export const isBlankProject = (p: ProjectDraft) => !p.id && !p.title.trim() && !p.summary.trim() && !p.url.trim()
/** 저장할 줄 (빈 새 줄은 뺌) */
export const filledProjects = (list: ProjectDraft[] | undefined): ProjectDraft[] => (list ?? []).filter((p) => !isBlankProject(p))

/** 캠퍼스 이름 + 층 → 캠퍼스-층 id (GET /campuses 목록에서). 없으면 null */
export function campusFloorIdOf(campuses: CampusOption[] | undefined, campus: string, floor: number): string | null {
  return campuses?.find((c) => c.name === campus)?.floors.find((f) => f.floor === floor)?.id ?? null
}

/** 내 정보 수정 값 → PATCH /me/profile 본문 (다섯 값 모두). 관심사 목록 · 캠퍼스 목록이 있어야 id 를 앎 */
export function toProfileUpdate(d: ProfileDraft, catalog: InterestCatalog, campusFloorId: string): ProfileUpdateRequest {
  return {
    nickname: d.nickname.trim(),
    campusFloorId: toDtoId(campusFloorId),
    interestIds: interestIdsOf(d.interests, catalog, d.savedInterestIds),
    answers: d.qna.map((x) => ({ introQuestionId: toDtoId(x.qid), answer: x.a.trim() })),
    intro: d.intro.trim() || null, // 앞뒤 공백을 지우고, 비었으면 null (명세 04, 서버도 같은 규칙)
    ...(d.photoId !== undefined ? { profileImageId: d.photoId ? toDtoId(d.photoId) : null } : {}),
    ...(d.projects !== undefined ? {
      projects: filledProjects(d.projects).map((p) => ({ ...(p.id ? { id: toDtoId(p.id) } : {}), title: p.title.trim(), summary: p.summary.trim() || null, url: p.url.trim() })),
    } : {}),
  }
}

/* ===== 방명록 ===== */
/** 방명록 글 (화면 모양). GuestbookEntry 에 쓴 사람 · 할 수 있는 일이 붙음 */
export interface GuestbookItemVM extends GuestbookEntry {
  author: Person
  canDelete: boolean
  canReport: boolean
}
export interface GuestbookPageVM {
  items: GuestbookItemVM[]
  page: number
  totalItems: number
  /** 글이 없으면 0 */
  totalPages: number
}
export function toGuestbookItem(d: GuestbookEntryDto): GuestbookItemVM {
  const author = { ...toPersonFromDisplay(d.author), worn: wornOfMole(d.author.mole) }
  return { id: toAppId(d.id), authorId: author.id, author, text: d.content, createdAt: d.createdAt, canDelete: d.canDelete, canReport: d.canReport }
}
export const toGuestbookPage = (d: PageDto<GuestbookEntryDto>): GuestbookPageVM => ({
  items: d.items.map(toGuestbookItem), page: d.page, totalItems: d.totalItems, totalPages: d.totalPages,
})
