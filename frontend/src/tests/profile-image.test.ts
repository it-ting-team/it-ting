/**
 * 프로필 사진 (KAN-113, 명세 00 공통 4 · 04 내 정보 수정 8 · 11 사용자 조치 5): 목 서버 규칙과 매퍼
 * - 사진은 POST /images 로 올리고 PATCH /me/profile 의 profileImageId 로 붙인다. 키를 빼면 그대로, null 이면 없앤다
 * - 관리자는 사유를 남기고 지운다 (사진이 없으면 409)
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { ApiError } from '../api/client'
import { toDtoId } from '../api/common/ids'
import { toPersonFromDisplay } from '../api/common/mappers'
import { mock as onboarding } from '../api/onboarding/mock'
import { mock as burrow } from '../api/burrow/mock'
import { mock as community } from '../api/community/mock'
import { mock as admin } from '../api/admin/mock'
import { toInterestCatalog } from '../api/onboarding/mappers'
import { toMyBurrow, toProfileUpdate, type ProfileDraft } from '../api/burrow/mappers'
import { ME_ID } from '../data/mock'

beforeAll(() => { sessionStorage.setItem('digul.api.knobs', 'fast') })

async function failure(p: Promise<unknown>) {
  try { await p } catch (e) { if (e instanceof ApiError) return { status: e.status, code: e.code, fields: e.fields?.map((f) => f.field) ?? [] } }
  throw new Error('실패하지 않음')
}
const photoFile = () => new File([new Uint8Array([1, 2, 3])], 'me.png', { type: 'image/png' })

/** 지금 내 땅굴 값으로 만든 내 정보 수정 값 (사진만 바꿔 저장하려고) */
async function draftNow(photo: Pick<ProfileDraft, 'photoId' | 'photoUrl'> = {}) {
  const now = toMyBurrow(await burrow.myBurrow())
  const catalog = toInterestCatalog(await onboarding.interestCategories())
  const draft: ProfileDraft = { nickname: now.nickname, intro: now.intro, campus: now.campus, floor: now.floor, interests: now.interests, savedInterestIds: now.interestIds, qna: now.answers.map((a) => ({ qid: a.questionId, a: a.answer })), ...photo }
  return toProfileUpdate(draft, catalog, now.campusFloorId)
}

describe('프로필 사진', () => {
  it('사용자 표시의 profileImageUrl 은 앱 사람의 photo 가 되고, 없으면 photo 가 없다', () => {
    const d = { id: 9001, nickname: '사진두더지', profileImageUrl: 'https://img.test/a.webp', mole: { head: null, face: null, neck: null, hand: null }, campusName: '서울', generation: 16, floor: 2, isWithdrawn: false }
    expect(toPersonFromDisplay(d).photo).toBe('https://img.test/a.webp')
    expect(toPersonFromDisplay({ ...d, id: 9002, profileImageUrl: null }).photo).toBeUndefined()
  })

  it('사진 값을 뺀 저장은 profileImageId 키를 보내지 않고, 지우면 null 을 보낸다', async () => {
    expect('profileImageId' in (await draftNow())).toBe(false)
    expect((await draftNow({ photoId: null, photoUrl: null })).profileImageId).toBeNull()
  })

  it('올린 사진을 붙여 저장하면 내 땅굴과 사용자 표시에 나오고, 키를 빼면 그대로, null 이면 없어진다', async () => {
    const up = await community.uploadImage(photoFile())
    const saved = await burrow.updateProfile({ ...(await draftNow()), profileImageId: up.imageId })
    expect(saved.profileImageId).toBe(up.imageId)
    expect(saved.owner.profileImageUrl).toBe(up.url)
    expect(toMyBurrow(saved).owner.photo).toBe(up.url)

    const kept = await burrow.updateProfile(await draftNow())
    expect(kept.owner.profileImageUrl).toBe(up.url)

    const cleared = await burrow.updateProfile({ ...(await draftNow()), profileImageId: null })
    expect(cleared.profileImageId).toBeNull()
    expect(cleared.owner.profileImageUrl).toBeNull()
  })

  it('올리지 않은 사진의 id 는 400 INVALID_INPUT (profileImageId)', async () => {
    expect(await failure(burrow.updateProfile({ ...(await draftNow()), profileImageId: 987_654 })))
      .toMatchObject({ status: 400, code: 'INVALID_INPUT', fields: ['profileImageId'] })
  })

  it('관리자가 사유를 남기고 지우면 사진이 없어지고 기록이 남는다. 사진이 없으면 409', async () => {
    const me = toDtoId(ME_ID)
    expect(await failure(admin.removeProfileImage(me, '사유'))).toMatchObject({ status: 409, code: 'PROFILE_IMAGE_NOT_SET' })
    const up = await community.uploadImage(photoFile())
    await burrow.updateProfile({ ...(await draftNow()), profileImageId: up.imageId })
    expect(await failure(admin.removeProfileImage(me, '   '))).toMatchObject({ status: 400, code: 'INVALID_INPUT', fields: ['reason'] })

    const after = await admin.removeProfileImage(me, ' 다른 사람의 사진을 올림 ')
    expect(after.user.profileImageUrl).toBeNull()
    expect(after.profileImageRemovals[0].reason).toBe('다른 사람의 사진을 올림')
    expect((await burrow.myBurrow()).profileImageId).toBeNull()
  })
})
