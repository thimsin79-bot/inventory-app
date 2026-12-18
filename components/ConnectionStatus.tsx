'use client'

import { useCallback, useEffect, useState } from 'react'
import { getCategories } from '@/services/inventoryService'

type Status = 'checking' | 'connected' | 'schema_missing' | 'error' | 'unconfigured'
const REFRESH_MS = 60000
const VIEW: Record<Status, { label: string; dot: string; text: string }> = {
  checking: { label: 'Checking', dot: 'bg-zinc-400 animate-pulse', text: 'text-zinc-600 dark:text-zinc-300' },
  connected: { label: 'Connected', dot: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-400' },
  schema_missing: { label: 'No schema', dot: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-400' },
  error: { label: 'Offline', dot: 'bg-red-500', text: 'text-red-700 dark:text-red-400' },
  unconfigured: { label: 'Not configured', dot: 'bg-red-500', text: 'text-red-700 dark:text-red-400' },
}
type Probe = { status: Status; detail: string }

export function ConnectionStatus() {
  const [probe, setProbe] = useState<Probe>({ status: 'checking', detail: 'Checking Neon connection...' })

  const runProbe = useCallback(async (): Promise<Probe> => {
    try {
      await getCategories()
      return { status: 'connected', detail: 'Connected to Neon (DATABASE_URL)' }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Could not reach database'
      if (msg.includes('DATABASE_URL is not configured')) return { status: 'unconfigured', detail: msg }
      if (msg.includes('does not exist') || msg.includes('relation')) return { status: 'schema_missing', detail: msg }
      return { status: 'error', detail: msg }
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const refresh = () => { runProbe().then((r) => { if (!cancelled) setProbe(r) }) }
    refresh()
    const timer = setInterval(refresh, REFRESH_MS)
    function onFocus() { refresh() }
    window.addEventListener('focus', onFocus)
    return () => { cancelled = true; clearInterval(timer); window.removeEventListener('focus', onFocus) }
  }, [runProbe])

  const view = VIEW[probe.status]
  return (
    <span title={probe.detail} aria-live="polite" className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-xs dark:border-zinc-800 dark:bg-zinc-900">
      <span className={`size-2 shrink-0 rounded-full ${view.dot}`} aria-hidden="true" />
      <span className={`font-medium whitespace-nowrap ${view.text}`}>Neon {view.label}</span>
    </span>
  )
}
