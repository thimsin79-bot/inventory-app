'use client'

import { useSyncExternalStore } from 'react'

/**
 * The app is one page (`/`): every screen lives in `screens/` and is switched
 * in place. The current screen is the URL hash (`/#inventory`), so refresh,
 * back/forward and shared links keep working without a route change.
 */
export const SCREEN_IDS = [
  'dashboard',
  'inventory',
  'stock-in',
  'stock-out',
  'purchases',
  'requests',
  'maintenance',
  'reports',
  'import-export',
  'categories',
  'suppliers',
  'departments',
  'users',
  'settings',
] as const

export type ScreenId = (typeof SCREEN_IDS)[number]

export const DEFAULT_SCREEN: ScreenId = 'dashboard'

export function isScreenId(value: string): value is ScreenId {
  return (SCREEN_IDS as readonly string[]).includes(value)
}

/** '/inventory' (the stored landing-page preference) -> 'inventory'; '/' -> 'dashboard'. */
export function screenFromPath(path: string): ScreenId {
  const id = path.replace(/^\/+/, '') || DEFAULT_SCREEN
  return isScreenId(id) ? id : DEFAULT_SCREEN
}

export function hrefFor(id: ScreenId): string {
  return `/#${id}`
}

const CHANGE_EVENT = 'inventory:screenchange'

function readHash(): ScreenId {
  if (typeof window === 'undefined') return DEFAULT_SCREEN
  const id = window.location.hash.replace(/^#/, '')
  return isScreenId(id) ? id : DEFAULT_SCREEN
}

function subscribe(callback: () => void) {
  window.addEventListener('hashchange', callback)
  window.addEventListener(CHANGE_EVENT, callback)
  return () => {
    window.removeEventListener('hashchange', callback)
    window.removeEventListener(CHANGE_EVENT, callback)
  }
}

export function useCurrentScreen(): ScreenId {
  return useSyncExternalStore(subscribe, readHash, () => DEFAULT_SCREEN)
}

/** True when the URL carries no (valid) screen hash yet. */
export function hasScreenHash(): boolean {
  return typeof window !== 'undefined' && isScreenId(window.location.hash.replace(/^#/, ''))
}

/** Switch screen without adding a history entry (used for the landing redirect). */
export function replaceScreen(id: ScreenId) {
  window.history.replaceState(null, '', hrefFor(id))
  window.dispatchEvent(new Event(CHANGE_EVENT))
}
