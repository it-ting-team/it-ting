import { createStore } from '../lib/store'
import { GENERATIONS } from './auth'

/**
 * 기수와 SSAFY 인증 웹후크 — 목 서버의 "DB" (api/common/mock.ts 의 기수 목록 · api/admin/mock.ts 의 관리자 화면이 함께 씀).
 * 실제 서버의 generation · mattermost_webhook 테이블에 해당. 새로 고치면 처음 값으로 돌아간다(저장하지 않음).
 */
export interface MockWebhook { id: number; memo: string; url: string; createdAt: string }
export interface MockGeneration { generation: number; enabled: boolean; webhooks: MockWebhook[] }

const SEEDED_AT = '2026-12-01T03:00:00Z'
const INIT: { seq: number; list: MockGeneration[] } = {
  seq: 100,
  list: GENERATIONS.map((g, i) => {
    const generation = parseInt(g, 10)
    return { generation, enabled: true, webhooks: [{ id: i + 1, memo: '팀 계정', url: `https://mm.example.com/hooks/seed${generation}a1b2`, createdAt: SEEDED_AT }] }
  }),
}

export const generationStore = createStore(INIT)
