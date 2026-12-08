/**
 * 00 공통 — TanStack Query 훅과 캐시 키. 캠퍼스는 운영자가 DB 에서 고치는 값이라 한 번 받으면 다시 받지 않음.
 * 기수는 관리자가 화면에서 켜고 끄므로(11 관리자) 화면을 열 때마다 다시 받는다
 */
import { useQuery } from '@tanstack/react-query'
import { commonApi } from './api'
import { toCampuses, toGenerations, toVerifiableGenerations } from './mappers'

/** 캐시 키 (영역마다 첫 칸이 영역 이름) */
export const commonKeys = {
  all: ['common'] as const,
  campuses: ['common', 'campuses'] as const,
  generations: ['common', 'generations'] as const,
}

export function useCampuses() {
  return useQuery({ queryKey: commonKeys.campuses, queryFn: async ({ signal }) => toCampuses(await commonApi.campuses(signal)), staleTime: Infinity })
}
/** 등록된 기수 모두. SSAFY 인증이 꺼진 기수도 들어 있다 (05 추천 친구 설정) */
export function useGenerations() {
  return useQuery({ queryKey: commonKeys.generations, queryFn: ({ signal }) => commonApi.generations(signal), select: toGenerations, staleTime: 0 })
}
/** 지금 가입할 수 있는 기수만 (02 회원가입 3). 같은 캐시를 쓴다 */
export function useSignupGenerations() {
  return useQuery({ queryKey: commonKeys.generations, queryFn: ({ signal }) => commonApi.generations(signal), select: toVerifiableGenerations, staleTime: 0 })
}

/** 목 모드: 이 영역 저장소가 바뀌면 캐시를 새로 받는 훅 (api/mockSync.tsx 가 부름). 필요하면 useMockStoreSync(…) 를 여기에 */
export function useCommonMockSync() { /* 아직 지켜볼 저장소 없음 */ }
