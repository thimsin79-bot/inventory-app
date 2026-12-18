'use client'

import { useSyncExternalStore, useEffect, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { readSession } from '@/lib/session'

function subscribe(callback: () => void) {
  window.addEventListener('storage', callback)
  return () => window.removeEventListener('storage', callback)
}

function getSnapshot(): boolean {
  return readSession() !== null
}

function getServerSnapshot(): boolean {
  return false
}

/**
 * Client-side gate for the (app) layout.
 *
 * Checks for a valid session flag in localStorage before rendering the app shell.
 * If missing, immediately redirects to /login without flashing the protected UI.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter()
  const isAuthed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  useEffect(() => {
    // Re-read storage here instead of trusting `isAuthed`: on a hard load the
    // first committed render uses the server snapshot (false), and redirecting
    // on that stale value would bounce signed-in users to /login.
    if (readSession() === null) router.replace('/login')
  }, [isAuthed, router])

  if (!isAuthed) {
    return null
  }

  return <>{children}</>
}
