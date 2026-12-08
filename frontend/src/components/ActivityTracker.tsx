'use client'

import { useEffect } from 'react'
import { useParams, usePathname } from 'next/navigation'
import { ACTIVITY_ENABLED, activity, routePattern } from '@/lib/activity'

/**
 * 행동 기록을 모으는 곳 (lib/activity.ts, docs/api/12-activity.md). 화면에는 아무것도 그리지 않는다.
 *
 * - 화면 진입: 주소가 바뀔 때 경로 틀('/meetups/[id]')을 남긴다. 관리자 화면(/admin)은 남기지 않는다
 * - 클릭: data-track 이 붙은 버튼 · 링크 · 카드를 누르면 그 이름을 남긴다
 * - 노출: data-track 이 붙은 것이 화면에 절반 넘게 보이면 한 화면에서 한 번 남긴다
 * - 탭을 떠나거나 가리면 모은 것을 바로 보낸다
 */
export default function ActivityTracker() {
  const pathname = usePathname()
  const params = useParams()

  useEffect(() => {
    if (!ACTIVITY_ENABLED || !pathname || pathname.startsWith('/admin')) return
    const pattern = routePattern(pathname, params ?? {})
    // 같은 화면인지는 실제 주소로 가른다(보내는 것은 경로 틀뿐이다)
    if (pattern) activity.screen(pattern, pathname)
  }, [pathname, params])

  useEffect(() => {
    if (!ACTIVITY_ENABLED) return
    const nameOf = (el: Element | null) => el?.closest('[data-track]')?.getAttribute('data-track') ?? null

    const onClick = (e: MouseEvent) => {
      const name = e.target instanceof Element ? nameOf(e.target) : null
      if (name) activity.track('CLICK', name)
    }
    document.addEventListener('click', onClick, true)

    // 노출: 지금 있는 것과 나중에 그려지는 것을 모두 지켜본다
    const watched = new Set<Element>()
    const io = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((entries) => {
      for (const entry of entries) {
        // threshold 는 알림이 오는 경계일 뿐이다. 처음 알림은 조금만 보여도 오므로 비율을 직접 본다
        if (!entry.isIntersecting || entry.intersectionRatio < 0.5) continue
        const name = entry.target.getAttribute('data-track')
        if (name) activity.impression(name)
      }
    }, { threshold: 0.5 })
    const watch = (root: ParentNode) => {
      if (!io) return
      // 화면에서 사라진 것은 그만 지켜본다. 이 컴포넌트는 화면을 옮겨도 남아 있어, 두면 옛 화면의 요소가 계속 쌓인다
      for (const el of watched) {
        if (el.isConnected) continue
        io.unobserve(el)
        watched.delete(el)
      }
      root.querySelectorAll('[data-track]').forEach((el) => {
        if (watched.has(el)) return
        watched.add(el)
        io.observe(el)
      })
    }
    watch(document)
    let scheduled = false
    const mo = typeof MutationObserver === 'undefined' ? null : new MutationObserver(() => {
      if (scheduled) return
      scheduled = true
      requestAnimationFrame(() => { scheduled = false; watch(document) })
    })
    mo?.observe(document.body, { childList: true, subtree: true })

    const onHide = () => { if (document.visibilityState === 'hidden') activity.flush(true) }
    const onLeave = () => activity.flush(true)
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onLeave)
    return () => {
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onLeave)
      io?.disconnect()
      watched.clear()
      mo?.disconnect()
    }
  }, [])

  return null
}
