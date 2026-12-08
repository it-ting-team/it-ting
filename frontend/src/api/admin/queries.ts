/**
 * 11 운영 · 관리자 — 기수 · SSAFY 인증 웹후크의 TanStack Query 훅 (명세 11-admin.md)
 * 바꾼 뒤에는 관리자 목록과 공통 기수 목록(가입 화면 · 추천 친구 설정이 씀)을 함께 다시 받는다
 */
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSessionMutation } from '../sessionMutation'
import { commonKeys } from '../common/queries'
import { adminApi } from './api'
import type { WebhookCreateRequest } from './types'

export const adminKeys = {
  all: ['admin'] as const,
  generations: ['admin', 'generations'] as const,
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
