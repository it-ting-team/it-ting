/**
 * 11 운영 · 관리자 — 기수 · SSAFY 인증 웹후크, 신고 처리, 사용자 조치, 공지의 TanStack Query 훅 (명세 11-admin.md)
 * 바꾼 뒤에는 관리자 목록과 공통 기수 목록(가입 화면 · 추천 친구 설정이 씀)을 함께 다시 받는다
 */
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSessionMutation } from '../sessionMutation'
import { commonKeys } from '../common/queries'
import { settingsKeys } from '../settings/queries'
import { settingsApi } from '../settings/api'
import { onboardingApi } from '../onboarding/api'
import { onboardingKeys } from '../onboarding/queries'
import { adminApi } from './api'
import type { ReportTargetType } from '../community/types'
import type { AdminUserDto, InterestCreateRequest, IntroQuestionSaveRequest, NoticeSaveRequest, ReportActionRequest, ReportTargetStatus, SuspensionCreateRequest, TermOpenRequest, WebhookCreateRequest } from './types'

export const adminKeys = {
  all: ['admin'] as const,
  generations: ['admin', 'generations'] as const,
  reportTargets: ['admin', 'report-targets'] as const,
  users: ['admin', 'users'] as const,
  operators: ['admin', 'operators'] as const,
}

/** 기수(큰 것부터)와 웹후크. enabled: 관리자일 때만 부른다 */
export function useAdminGenerations(enabled = true) {
  return useQuery({ queryKey: adminKeys.generations, queryFn: async ({ signal }) => (await adminApi.generations(signal)).items, enabled })
}

function useGenerationMutation<V>(run: (v: V) => Promise<unknown>) {
  const qc = useQueryClient()
  return useSessionMutation({
    mutationFn: run,
    // 실패해도 다시 받는다: 다른 관리자가 먼저 바꿔서 실패한 것일 수 있다
    onSettled: () => Promise.all([
      qc.invalidateQueries({ queryKey: adminKeys.generations }),
      qc.invalidateQueries({ queryKey: commonKeys.generations }),
    ]),
  })
}

export const useCreateGeneration = () => useGenerationMutation((generation: number) => adminApi.createGeneration(generation))
export const useSetVerification = () => useGenerationMutation((v: { generation: number; on: boolean }) =>
  (v.on ? adminApi.enableVerification(v.generation) : adminApi.disableVerification(v.generation)))
export const useAddWebhook = () => useGenerationMutation((v: { generation: number; req: WebhookCreateRequest }) => adminApi.addWebhook(v.generation, v.req))
export const useDeleteWebhook = () => useGenerationMutation((v: { generation: number; webhookId: number }) => adminApi.deleteWebhook(v.generation, v.webhookId))
/** 시험 보내기: 바뀌는 것이 없어 다시 받지 않는다 */
export function useSendTestMessage() {
  return useSessionMutation({ mutationFn: (v: { generation: number; webhookId: number }) => adminApi.sendTestMessage(v.generation, v.webhookId) })
}

/* ----- 운영자 ----- */
/** 운영자 목록 */
export function useOperators() {
  return useQuery({ queryKey: adminKeys.operators, queryFn: async ({ signal }) => (await adminApi.operators(signal)).operators })
}
/** 이메일로 계정 찾기. 바뀌는 것이 없어 다시 받지 않는다 */
export function useFindOperatorCandidate() {
  return useSessionMutation({ mutationFn: (email: string) => adminApi.operatorCandidate(email) })
}
function useOperatorMutation<V>(run: (v: V) => Promise<unknown>) {
  const qc = useQueryClient()
  // 실패해도 다시 받는다: 다른 운영자가 먼저 바꿔서 실패한 것일 수 있다
  return useSessionMutation({ mutationFn: run, onSettled: () => qc.invalidateQueries({ queryKey: adminKeys.operators }) })
}
export const useGrantOperator = () => useOperatorMutation((userId: number) => adminApi.grantOperator(userId))
export const useRevokeOperator = () => useOperatorMutation((userId: number) => adminApi.revokeOperator(userId))

/* ----- 신고 처리 ----- */
/** 신고 대상 한 페이지. 페이지를 넘기는 동안 앞 페이지를 그대로 보여 준다 */
export function useAdminReportTargets(status: ReportTargetStatus, page: number) {
  return useQuery({
    queryKey: [...adminKeys.reportTargets, 'list', status, page],
    queryFn: ({ signal }) => adminApi.reportTargets({ status, page }, signal),
    placeholderData: keepPreviousData,
  })
}
/** 한 사람이 받은 신고(그 사람이 쓴 대상과 그 사람을 신고한 것)의 첫 페이지. ownerId 가 null 이면 부르지 않는다 */
export function useAdminUserReportTargets(ownerId: number | null, status: ReportTargetStatus) {
  return useQuery({
    queryKey: [...adminKeys.reportTargets, 'owner', ownerId, status],
    queryFn: ({ signal }) => adminApi.reportTargets({ status, ownerId: ownerId! }, signal),
    enabled: ownerId !== null,
  })
}
/** 신고 대상 상세. target 이 null 이면 부르지 않는다 */
export function useAdminReportTarget(target: { targetType: ReportTargetType; targetId: number } | null) {
  return useQuery({
    queryKey: [...adminKeys.reportTargets, 'detail', target?.targetType, target?.targetId],
    queryFn: ({ signal }) => adminApi.reportTarget(target!.targetType, target!.targetId, signal),
    enabled: !!target,
  })
}
/** 복구 · 삭제 · 문제없음. 실패해도 다시 받는다 (다른 관리자가 먼저 처리했을 수 있다) */
export function useHandleReportTarget() {
  const qc = useQueryClient()
  return useSessionMutation({
    mutationFn: (v: { targetType: ReportTargetType; targetId: number; req: ReportActionRequest }) => adminApi.handleReportTarget(v.targetType, v.targetId, v.req),
    onSettled: () => qc.invalidateQueries({ queryKey: adminKeys.reportTargets }),
  })
}

/* ----- 사용자 조치 ----- */
/** 사용자 조치 정보. userId 가 null 이면 부르지 않는다 */
export function useAdminUser(userId: number | null) {
  return useQuery({ queryKey: [...adminKeys.users, userId], queryFn: ({ signal }) => adminApi.adminUser(userId!, signal), enabled: userId !== null })
}
/** 정지 · 해제: 응답이 바뀐 사용자 정보라 바로 담고, 신고 목록의 정지 횟수도 다시 받는다. 실패해도 다시 받는다 (다른 관리자가 먼저 했을 수 있다) */
function useUserActionMutation<V extends { userId: number }>(run: (v: V) => Promise<AdminUserDto>) {
  const qc = useQueryClient()
  return useSessionMutation({
    mutationFn: run,
    onSuccess: (data, v) => qc.setQueryData([...adminKeys.users, v.userId], data),
    onSettled: (_d, _e, v) => Promise.all([
      qc.invalidateQueries({ queryKey: [...adminKeys.users, v.userId] }),
      qc.invalidateQueries({ queryKey: adminKeys.reportTargets }),
    ]),
  })
}
export const useSuspendUser = () => useUserActionMutation((v: { userId: number; req: SuspensionCreateRequest }) => adminApi.suspendUser(v.userId, v.req))
export const useRemoveProfileImage = () => useUserActionMutation((v: { userId: number; reason: string }) => adminApi.removeProfileImage(v.userId, v.reason))
export const useLiftSuspension = () => useUserActionMutation((v: { userId: number; suspensionId: number; reason: string }) =>
  adminApi.liftSuspension(v.userId, v.suspensionId, v.reason))

/* ----- 공지 ----- */
/** 고칠 공지 한 건(분류 코드와 본문 그대로). 읽기는 설정 영역의 GET /notices/{noticeId} 를 쓴다. noticeId 가 null 이면 부르지 않는다 */
export function useAdminNotice(noticeId: number | null) {
  return useQuery({
    queryKey: [...settingsKeys.notices, 'raw', noticeId],
    queryFn: ({ signal }) => settingsApi.notice(noticeId!, signal),
    enabled: noticeId !== null,
    // 고치기 전에는 늘 지금 내용을 다시 받는다 (다른 관리자가 고쳤을 수 있다)
    staleTime: 0, gcTime: 0,
  })
}
/** 올리기(noticeId 가 null) · 고치기. 사용자 쪽 공지 목록 · 상세도 다시 받는다. 실패해도 다시 받는다 (다른 관리자가 지웠을 수 있다) */
export function useSaveNotice() {
  const qc = useQueryClient()
  return useSessionMutation({
    mutationFn: (v: { noticeId: number | null; req: NoticeSaveRequest }) =>
      (v.noticeId === null ? adminApi.createNotice(v.req) : adminApi.updateNotice(v.noticeId, v.req)),
    onSettled: () => qc.invalidateQueries({ queryKey: settingsKeys.notices }),
  })
}
export function useDeleteNotice() {
  const qc = useQueryClient()
  return useSessionMutation({
    mutationFn: (noticeId: number) => adminApi.deleteNotice(noticeId),
    onSettled: () => qc.invalidateQueries({ queryKey: settingsKeys.notices }),
  })
}

/* ----- 관심사 · 자기소개 질문 ----- */
/** 관심사 목록 (서버가 준 그대로: id · 코드 · 이름 · 고른 사람 수). 읽기는 온보딩 영역의 GET /interest-categories 를 쓴다 */
export function useAdminInterestCategories() {
  return useQuery({ queryKey: [...adminKeys.all, 'interest-categories'] as const, queryFn: ({ signal }) => onboardingApi.interestCategories(signal) })
}
/** 질문 목록 (서버가 준 그대로). 읽기는 온보딩 영역의 GET /intro-questions 를 쓴다 */
export function useAdminIntroQuestions() {
  return useQuery({ queryKey: [...adminKeys.all, 'intro-questions'] as const, queryFn: ({ signal }) => onboardingApi.introQuestions(undefined, signal) })
}
/** 관심사를 고치거나 더하면 관리자 목록과 사용자 쪽 관심사 목록(온보딩 · 내 정보 수정)을 다시 받는다 */
function useInterestMutation<V, R>(mutationFn: (v: V) => Promise<R>) {
  const qc = useQueryClient()
  return useSessionMutation({
    mutationFn,
    onSettled: () => Promise.all([
      qc.invalidateQueries({ queryKey: [...adminKeys.all, 'interest-categories'] }),
      qc.invalidateQueries({ queryKey: onboardingKeys.interestCategories }),
    ]),
  })
}
export const useRenameInterest = () => useInterestMutation((v: { interestId: number; name: string }) => adminApi.renameInterest(v.interestId, v.name))
export const useCreateInterest = () => useInterestMutation((req: InterestCreateRequest) => adminApi.createInterest(req))
/** 질문 더하기(introQuestionId 가 null) · 고치기 */
export function useSaveIntroQuestion() {
  const qc = useQueryClient()
  return useSessionMutation({
    mutationFn: (v: { introQuestionId: number | null; req: IntroQuestionSaveRequest }) =>
      (v.introQuestionId === null ? adminApi.createIntroQuestion(v.req) : adminApi.updateIntroQuestion(v.introQuestionId, v.req)),
    onSettled: () => Promise.all([
      qc.invalidateQueries({ queryKey: [...adminKeys.all, 'intro-questions'] }),
      qc.invalidateQueries({ queryKey: onboardingKeys.introQuestions }),
    ]),
  })
}

/* ----- 새 학기 · 현황 ----- */
/** 지금 학기의 다음 반기 (2026 하반기 → 2027 상반기 → 2027 하반기) */
export function nextTermOf(t: { year: number; half: 1 | 2 }): TermOpenRequest {
  return t.half === 1 ? { year: t.year, half: 2 } : { year: t.year + 1, half: 1 }
}
/** 현황. 열 때마다 새로 읽는다 */
export function useAdminDashboard() {
  return useQuery({ queryKey: [...adminKeys.all, 'dashboard'] as const, queryFn: ({ signal }) => adminApi.dashboard(signal), staleTime: 0 })
}
/** 지표. 열 때마다 새로 읽는다 */
export function useWeeklyMetrics(weeks: number) {
  return useQuery({ queryKey: [...adminKeys.all, 'weekly-metrics', weeks] as const, queryFn: ({ signal }) => adminApi.weeklyMetrics(weeks, signal), staleTime: 0 })
}
/** 지표를 지금 다시 집계하고, 끝나면 표를 다시 읽는다 */
export function useRefreshWeeklyMetrics() {
  const qc = useQueryClient()
  return useSessionMutation({
    mutationFn: () => adminApi.refreshWeeklyMetrics(),
    onSettled: () => qc.invalidateQueries({ queryKey: [...adminKeys.all, 'weekly-metrics'] }),
  })
}
/**
 * 새 학기 열기. 성공하든 409(다른 관리자가 먼저 엶)든 학기가 바뀌었을 수 있어 모든 조회를 다시 읽는다:
 * 학기 목록, 내 다음 단계(GET /me 의 새 학기 고르기), 들판
 */
export function useOpenTerm() {
  const qc = useQueryClient()
  return useSessionMutation({
    mutationFn: (req: TermOpenRequest) => adminApi.openTerm(req),
    onSettled: () => qc.invalidateQueries(),
  })
}
