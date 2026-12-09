import { createStore } from '../lib/store'

/**
 * 운영자 — 목 서버의 "DB" (api/admin/mock.ts 의 운영자 메뉴가 씀). 실제 서버의 user.role 과 admin_role_history 에 해당.
 * 새로 고치면 처음 값으로 돌아간다(저장하지 않음). 목의 관리자는 나(ME_ID)이고 DB에서 직접 지정한 것으로 본다.
 */
export interface MockOperator { userId: string; grantedBy: string | null; grantedAt: string | null }

export const operatorStore = createStore<{ list: MockOperator[] }>({ list: [{ userId: 'me', grantedBy: null, grantedAt: null }] })

/** 목 계정의 이메일: 목 데이터에는 이메일이 없어 id 로 만든다 */
export const mockEmailOf = (userId: string) => `${userId}@example.com`
