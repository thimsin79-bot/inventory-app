'use client'

import dynamic from 'next/dynamic'
import { useEffect, useRef, useState, type ComponentType } from 'react'
import { Spinner } from '@/components/ui'
import { usePreferences } from '@/components/PreferencesProvider'
import { ScreenActiveContext } from '@/lib/screenActivity'
import {
  SCREEN_IDS,
  hasScreenHash,
  replaceScreen,
  screenFromPath,
  useCurrentScreen,
  type ScreenId,
} from '@/lib/screens'

const Loading = () => <Spinner />

// One code-split chunk per screen, fetched the first time it is shown (or
// preloaded while the browser is idle).
const SCREENS: Record<ScreenId, ComponentType> = {
  dashboard: dynamic(() => import('@/screens/dashboard'), { ssr: false, loading: Loading }),
  inventory: dynamic(() => import('@/screens/inventory'), { ssr: false, loading: Loading }),
  'stock-in': dynamic(() => import('@/screens/stock-in'), { ssr: false, loading: Loading }),
  'stock-out': dynamic(() => import('@/screens/stock-out'), { ssr: false, loading: Loading }),
  purchases: dynamic(() => import('@/screens/purchases'), { ssr: false, loading: Loading }),
  requests: dynamic(() => import('@/screens/requests'), { ssr: false, loading: Loading }),
  maintenance: dynamic(() => import('@/screens/maintenance'), { ssr: false, loading: Loading }),
  reports: dynamic(() => import('@/screens/reports'), { ssr: false, loading: Loading }),
  'import-export': dynamic(() => import('@/screens/import-export'), { ssr: false, loading: Loading }),
  categories: dynamic(() => import('@/screens/categories'), { ssr: false, loading: Loading }),
  suppliers: dynamic(() => import('@/screens/suppliers'), { ssr: false, loading: Loading }),
  departments: dynamic(() => import('@/screens/departments'), { ssr: false, loading: Loading }),
  users: dynamic(() => import('@/screens/users'), { ssr: false, loading: Loading }),
  settings: dynamic(() => import('@/screens/settings'), { ssr: false, loading: Loading }),
}

const SESSION_GUARD_KEY = 'inventory.landed'
const PRELOAD_START_MS = 1500
const PRELOAD_STEP_MS = 400

/**
 * The whole app on one page. A screen mounts the first time it is shown and
 * then stays mounted (hidden), so switching back is instant and keeps its
 * data, filters and scroll state. Visible screens refresh in the background
 * (see useAsyncData), and the remaining screens are preloaded one by one while
 * the browser is idle, so the first click on any of them is instant too.
 */
export function Workspace() {
  const current = useCurrentScreen()
  const { preferences } = usePreferences()
  const [visited, setVisited] = useState<ReadonlySet<ScreenId>>(() => new Set<ScreenId>())

  // Mount the current screen the first time it is shown (render-time
  // adjustment, the pattern React documents for derived state).
  if (!visited.has(current)) {
    setVisited(new Set(visited).add(current))
  }

  // First visit in a session with no screen in the URL: honour the landing-page
  // preference once, as the old route redirect did.
  useEffect(() => {
    if (hasScreenHash()) return
    const target = screenFromPath(preferences.defaultPage)
    if (target === 'dashboard') return
    try {
      if (sessionStorage.getItem(SESSION_GUARD_KEY) === '1') return
      sessionStorage.setItem(SESSION_GUARD_KEY, '1')
    } catch {
      // sessionStorage unavailable: still honour the preference.
    }
    replaceScreen(target)
  }, [preferences.defaultPage])

  // Preload every other screen, one at a time, after the first one has settled.
  useEffect(() => {
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    if (saveData) return
    const timers: number[] = []
    SCREEN_IDS.forEach((id, i) => {
      timers.push(
        window.setTimeout(
          () => setVisited((prev) => (prev.has(id) ? prev : new Set(prev).add(id))),
          PRELOAD_START_MS + i * PRELOAD_STEP_MS,
        ),
      )
    })
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [])

  // Each screen starts at the top when you switch to it.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    window.scrollTo(0, 0)
  }, [current])

  return (
    <>
      {SCREEN_IDS.filter((id) => visited.has(id)).map((id) => {
        const Screen = SCREENS[id]
        const active = id === current
        return (
          <div key={id} data-screen={id} className={active ? undefined : 'hidden'}>
            <ScreenActiveContext.Provider value={active}>
              <Screen />
            </ScreenActiveContext.Provider>
          </div>
        )
      })}
    </>
  )
}
