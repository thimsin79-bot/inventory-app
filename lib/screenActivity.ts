'use client'

import { createContext, useContext } from 'react'

/**
 * Screens stay mounted once visited, so each one needs to know whether it is
 * the visible screen. `useAsyncData` uses this to refresh quietly when a screen
 * becomes visible again.
 */
export const ScreenActiveContext = createContext(true)

export function useScreenActive(): boolean {
  return useContext(ScreenActiveContext)
}
