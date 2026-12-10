import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { burrowKeys } from '../../api/burrow'
import { useReadGuestbookNotices, useUnreadGuestbookNotices } from '../../api/notifications'

/**
 * 내 땅굴 우체통을 켤지 (KAN-122, 명세 04 내 땅굴 8). 기준은 안 읽은 새 방명록 알림(GUESTBOOK_ENTRY_CREATED)
 * - 안 읽은 알림이 있으면 켜짐. 방에 있는 동안 새 글 알림이 오면 새로고침 없이 켜짐(실시간 소식 → 다시 받음)
 * - 방명록 전체 보기를 열면 그 알림들을 읽음으로. 열려 있는 동안 새로 온 알림도 바로 읽음으로
 * - 열려 있는 동안은 연 순간의 모습을 그대로 두고, 닫으면 지금 값으로 → 방이 다시 보일 때 깃발이 내려가는 모션이 보임
 * - 읽음 요청 중인 id 는 다시 받아도 켜지 않음(useUnreadGuestbookNotices 가 거름). 실패하면 알리지 않고 닫으면 다시 켜짐.
 *   같은 열림 동안에는 실패한 id 를 다시 요청하지 않음 (서버가 계속 실패할 때 요청이 되풀이되지 않게). 다음에 열면 다시 요청
 * - 새 알림이 오면 방명록 목록 · 글 수(GET /me/burrow)도 다시 받음 (열려 있으면 새 글이 목록에 바로 보임)
 */
export function useMailboxLight(open: boolean, burrowId: string): boolean {
  const qc = useQueryClient()
  const q = useUnreadGuestbookNotices()
  const markRead = useReadGuestbookNotices()
  const failed = useRef(new Set<string>())
  const seen = useRef<Set<string> | null>(null)
  const ids = q.data ?? []
  const key = ids.map(String).join(',')
  // 받기 전(undefined)과 빈 목록을 가름: 첫 응답이 빈 목록이어도 "처음 받은 값"으로 기록되게
  const seenKey = q.data ? `ok:${key}` : null

  // 새로 들어온 알림 → 방명록 목록 · 글 수를 다시 받음 (처음 받은 값은 새 글이 아님)
  useEffect(() => {
    if (!q.data) return
    const now = new Set(q.data.map(String))
    const before = seen.current
    seen.current = now
    if (before && [...now].some((x) => !before.has(x))) {
      void qc.invalidateQueries({ queryKey: burrowKeys.guestbook(burrowId) })
      void qc.invalidateQueries({ queryKey: burrowKeys.mine })
    }
  }, [seenKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // 열려 있는 동안: 아직 요청하지 않은 안 읽은 알림을 읽음으로
  useEffect(() => {
    if (!open) { failed.current.clear(); return }
    const todo = ids.filter((x) => !failed.current.has(String(x)))
    if (!todo.length) return
    void markRead(todo).then((bad) => { for (const x of bad) failed.current.add(String(x)) })
  }, [open, key]) // eslint-disable-line react-hooks/exhaustive-deps

  const lit = ids.length > 0
  const [shown, setShown] = useState(lit)
  // 닫혀 있을 때만 지금 값을 따름 (렌더 중에 이전 값과 비교해 맞춤)
  if (!open && shown !== lit) setShown(lit)
  return shown
}
