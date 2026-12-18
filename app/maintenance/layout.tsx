import type { ReactNode } from 'react'
import Link from 'next/link'
import { AuthGate } from '@/components/AuthGate'
import { ConnectionStatus } from '@/components/ConnectionStatus'

/**
 * Standalone shell for /maintenance.
 *
 * This route lives outside the `(app)` group on purpose: it renders without the
 * sidebar so the wide maintenance table gets the whole window. The login gate is
 * kept (AuthGate) and a slim top bar carries the brand, connection indicator and
 * a way back, so it is still part of the app experience.
 */
export default function MaintenanceLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGate>
      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/90 backdrop-blur print:hidden dark:border-zinc-800 dark:bg-zinc-950/90">
          <div className="flex w-full items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <Link
                href="/"
                className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-50"
              >
                Inventory
              </Link>
              <span className="hidden text-xs text-zinc-400 sm:inline dark:text-zinc-500">
                Maintenance
              </span>
            </div>
            <div className="flex items-center gap-2">
              <ConnectionStatus />
              <Link
                href="/"
                className="inline-flex items-center justify-center rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                Back to app
              </Link>
            </div>
          </div>
        </header>
        <main className="w-full flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </AuthGate>
  )
}
