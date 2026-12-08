/**
 * 11 운영 · 관리자 — 기수 · SSAFY 인증 웹후크와 신고 처리의 TanStack Query 훅 (명세 11-admin.md)
 * 바꾼 뒤에는 관리자 목록과 공통 기수 목록(가입 화면 · 추천 친구 설정이 씀)을 함께 다시 받는다
 */
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSessionMutation } from '../sessionMutation'
import { commonKeys } from '../common/queries'
import { adminApi } from './api'
import type { ReportTargetType } from '../community/types'
import type { ReportActionRequest, ReportTargetStatus, WebhookCreateRequest } from './types'

export const adminKeys = {
  all: ['admin'] as const,
  generations: ['admin', 'generations'] as const,
  reportTargets: ['admin', 'report-targets'] as const,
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

/* ----- 신고 처리 ----- */
/** 신고 대상 한 페이지. 페이지를 넘기는 동안 앞 페이지를 그대로 보여 준다 */
export function useAdminReportTargets(status: ReportTargetStatus, page: number) {
  return useQuery({
    queryKey: [...adminKeys.reportTargets, 'list', status, page],
    queryFn: ({ signal }) => adminApi.reportTargets({ status, page }, signal),
    placeholderData: keepPreviousData,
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
