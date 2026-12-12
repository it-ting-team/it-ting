/**
 * 11 운영 · 관리자 DTO. 명세: docs/api/11-admin.md. 명세 모양 그대로다 (숫자 id = Id, 시각 = UtcInstant, 사람 = UserDisplayDto). 공통 타입은 '../common'
 */
import type { Id, UserDisplayDto, UtcInstant } from '../common/types'
import type { ReportReason, ReportTargetType } from '../community/types'

/* ===== 기수 · SSAFY 인증 웹후크 (명세 11-admin.md, KAN-95) ===== */
/** 웹후크 하나. 주소 전체는 서버가 다시 주지 않는다 (끝 4글자만) */
export interface MattermostWebhookDto { id: number; memo: string; urlTail: string; createdAt: string }
/** GET /admin/generations 의 items[] · POST /admin/generations 의 data */
export interface AdminGenerationDto { generation: number; isVerificationEnabled: boolean; webhooks: MattermostWebhookDto[] }
/** POST /admin/generations/{generation}/webhooks 요청 */
export interface WebhookCreateRequest { url: string; memo: string }

/* ===== 신고 처리 (명세 11-admin.md, KAN-96). 명세 모양 그대로다 ===== */
/** 대상의 지금 상태. DELETED 는 지운 방명록 글처럼 줄이 없는 것도 */
export type ReportTargetState = 'PUBLIC' | 'HIDDEN' | 'DELETED'
/** OPEN: 닫지 않은 신고가 있음, CLOSED: 모두 닫음 */
export type ReportTargetStatus = 'OPEN' | 'CLOSED'
/** 복구 · 삭제 · 문제없음 */
export type ReportHandling = 'RESTORE' | 'DELETE' | 'DISMISS'
export interface ReportAdminDto { id: Id; nickname: string | null }
export interface ReportHandlingDto { action: ReportHandling; reason: string; admin: ReportAdminDto; createdAt: UtcInstant }
/** GET /admin/report-targets 의 items[] : 신고 대상 하나 */
export interface AdminReportTargetDto {
  targetType: ReportTargetType
  targetId: Id
  targetState: ReportTargetState
  /** 글이면 그 글, 댓글이면 달린 글 */
  postId: Id | null
  title: string | null
  content: string | null
  /** 신고당한 사람: 대상을 쓴 사람(사용자 신고면 그 사용자). 알 수 없으면 null */
  owner: UserDisplayDto | null
  ownerHistory: { actionedCount: number; suspensionCount: number } | null
  reasons: ReportReason[]
  /** OPEN 이면 닫지 않은 신고 수, CLOSED 면 지금까지 받은 신고 수 */
  reportCount: number
  lastReportedAt: UtcInstant
  status: ReportTargetStatus
  /** 지금 할 수 있는 처리. CLOSED 면 비어 있다 */
  allowedActions: ReportHandling[]
  lastAction: ReportHandlingDto | null
}
/** GET /admin/report-targets/{targetType}/{targetId} */
export interface AdminReportTargetDetailDto {
  target: AdminReportTargetDto
  versions: { version: number; title: string | null; content: string; createdAt: UtcInstant }[]
  reports: {
    id: Id
    /**
     * 신고한 사람 (KAN-160). 탈퇴했으면 id 와 isWithdrawn 만.
     * 내가 신고당한 대상이거나 신고당한 사람을 알 수 없는 대상(target.owner 가 null: 지워진 방명록 글)이면 null (신고당한 사람에게는 알리지 않는다)
     */
    reporter: UserDisplayDto | null
    reason: ReportReason; detail: string | null; targetVersion: number | null; createdAt: UtcInstant
    closing: { result: 'ACTIONED' | 'DISMISSED'; reason: string; admin: ReportAdminDto; createdAt: UtcInstant } | null
  }[]
  restores: { reason: string; admin: ReportAdminDto; createdAt: UtcInstant }[]
}
/** POST …/actions 요청 */
export interface ReportActionRequest { action: ReportHandling; reason: string }

/* ===== 사용자 조치 (명세 11-admin.md, KAN-97). 명세 모양 그대로다 ===== */
/** 정지할 때 고르는 사유 */
export type SuspensionReason = 'SPAM' | 'ABUSE' | 'OBSCENE' | 'SERVICE_ABUSE' | 'PRIVACY_EXPOSURE' | 'ETC'
/** 정지 기록 하나. reason 은 고른 사유와 덧붙인 글을 합친 글이다 (정지된 사람의 로그인 팝업에 그대로 보인다) */
export interface AdminSuspensionDto {
  id: Id
  reason: string
  startsAt: UtcInstant
  endsAt: UtcInstant
  imposedBy: ReportAdminDto
  isActive: boolean
  liftedAt: UtcInstant | null
  liftedBy: ReportAdminDto | null
  liftReason: string | null
}
/** GET /admin/users/{userId} · 정지 · 해제의 data. 계정 정보(이메일 …)는 없다 */
export interface AdminUserDto {
  user: UserDisplayDto
  isAdmin: boolean
  currentSuspension: AdminSuspensionDto | null
  /** 최근 것부터. 지금 정지 중인 것도 들어 있다 */
  suspensions: AdminSuspensionDto[]
  /** 관리자가 프로필 사진을 지운 기록. 최근 것부터 */
  profileImageRemovals: ProfileImageRemovalDto[]
}
/** 관리자가 프로필 사진을 지운 기록 하나 */
export interface ProfileImageRemovalDto {
  id: Id
  reason: string
  removedBy: ReportAdminDto
  removedAt: UtcInstant
}
/** POST /admin/users/{userId}/suspensions 요청. 기간은 늘 7일 */
export interface SuspensionCreateRequest { reason: SuspensionReason; note: string | null }

/* ===== 운영자 (명세 11-admin.md "운영자", KAN-112) ===== */
/** 운영자 한 명. 화면에서 지정한 운영자만 grantedBy · grantedAt 이 있다 (DB에서 직접 지정했으면 null) */
export interface OperatorDto {
  user: UserDisplayDto
  /** 가입 이메일, 없으면 Google 이메일 */
  email: string | null
  isMe: boolean
  grantedBy: ReportAdminDto | null
  grantedAt: UtcInstant | null
}
/** GET /admin/operators */
export interface OperatorListDto { operators: OperatorDto[] }
/** POST /admin/operators/candidate 응답. 이메일이 정확히 같은 계정 하나 */
export interface OperatorCandidateDto {
  userId: Id
  /** 프로필이 없는 계정은 null */
  user: UserDisplayDto | null
  email: string | null
  isOperator: boolean
  /** 이미 운영자이거나, 온보딩을 마치지 않았거나, 정지 중이면 false */
  canGrant: boolean
}

/* ===== 공지 (명세 11-admin.md, KAN-98). 목록과 한 건 읽기는 설정 영역의 GET /notices 를 쓴다 ===== */
/** POST /admin/notices · PUT /admin/notices/{noticeId} 요청. 제목 1 ~ 100자, 본문 1 ~ 5000자 (줄바꿈만 있는 글) */
export interface NoticeSaveRequest { category: 'NOTICE' | 'UPDATE' | 'EVENT'; title: string; content: string }

/* ===== 관심사 · 자기소개 질문 (명세 11-admin.md, KAN-99). 목록은 온보딩 영역의 GET /interest-categories · /intro-questions 를 쓴다 ===== */
/** PUT /admin/interests/{interestId} · POST /admin/interests 응답 */
export interface AdminInterestDto { id: number; interestCategoryId: number; code: string; name: string; displayOrder: number }
/** POST /admin/interests 요청. code = 앱에 들어 있는 가구의 코드 (영어 소문자 · 숫자 · 밑줄 1 ~ 40자), name 1 ~ 30자 */
export interface InterestCreateRequest { interestCategoryId: number; code: string; name: string }
/** POST /admin/intro-questions · PUT /admin/intro-questions/{introQuestionId} 요청. 관심사 질문이면 대분류가 꼭 있고 TMI 면 null. content 1 ~ 100자 */
export interface IntroQuestionSaveRequest { type: 'INTEREST' | 'TMI'; interestCategoryId: number | null; content: string }

/* ===== 새 학기 · 현황 (명세 11-admin.md, KAN-100) ===== */
/** POST /admin/terms 요청. 열려는 학기 = 지금 학기의 다음 반기 */
export interface TermOpenRequest { year: number; half: 1 | 2 }
export interface DashboardCampusDto { campusId: Id; name: string; userCount: number }
export interface DashboardGenerationDto { generation: number; userCount: number }
/** GET /admin/dashboard. 가입자 · 방문자에서 관리자 계정은 빠진다. 날짜는 한국 시간 */
export interface AdminDashboardDto {
  totalUsers: number
  newUsersToday: number
  visitorsToday: number
  /** 이번 주 월요일부터 오늘까지 */
  visitorsThisWeek: number
  openReportTargets: number
  campuses: DashboardCampusDto[]
  generations: DashboardGenerationDto[]
}

/* ===== 지표 (명세 11-admin.md "지표", KAN-94) ===== */
/** 한 주의 지표 하나. 무엇을 어떻게 보일지는 screens/admin/metricsCatalog.ts */
export interface WeeklyMetricItemDto {
  /** 그 주의 월요일 (한국 날짜, 'YYYY-MM-DD') */
  weekStart: string
  metric: string
  /** 같은 지표를 나누는 값 (버튼의 이름). 없으면 '' */
  dimension: string
  /** 수, 또는 비율의 분자 */
  numerator: number | null
  /** 비율의 분모. 비율이 아니면 null */
  denominator: number | null
  /** 평균 · 중앙값 · 횟수 */
  value: number | null
  /** 관찰 기간이 끝났는지. false 면 아직 바뀔 수 있다 (집계 중) */
  complete: boolean
}
/** GET /admin/weekly-metrics */
export interface WeeklyMetricsDto {
  /** 이번 주부터 지난 주 순서 */
  weeks: string[]
  /** 마지막으로 집계한 시각. 한 번도 안 했으면 null */
  computedAt: string | null
  items: WeeklyMetricItemDto[]
}
