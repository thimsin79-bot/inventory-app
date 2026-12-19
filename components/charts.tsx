import type { ReactNode } from 'react'
import { Card } from '@/components/ui'

// Dependency-free charts. Colors are the validated default palette: series
// blue (slot 1) for magnitude, and the fixed status colors for state. A status
// color always ships with an icon + label, never color alone.

const BAR = 'bg-[#257de0] dark:bg-[#338ced]'

export const STATUS_FILL = {
  good: 'bg-[#0aac23]',
  warning: 'bg-[#fbb315]',
  critical: 'bg-[#dc3c3d]',
} as const

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

export function formatCompact(value: number): string {
  return compact.format(value)
}

export function ChartCard({
  title,
  subtitle,
  action,
  children,
}: {
  title: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <Card className="flex flex-col overflow-hidden">
      <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className="flex-1 px-4 py-4">{children}</div>
    </Card>
  )
}

export function ChartEmpty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-zinc-500 dark:text-zinc-400">{children}</p>
}

export type BarDatum = { label: string; value: number }

/** Ranked horizontal bars, one hue, value printed at the end of each bar. */
export function BarList({ data, unit = '' }: { data: BarDatum[]; unit?: string }) {
  const max = Math.max(...data.map((d) => d.value), 1)
  return (
    <ul className="space-y-2.5" role="list">
      {data.map((d) => (
        <li
          key={d.label}
          title={`${d.label}: ${d.value.toLocaleString()}${unit}`}
          className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 sm:grid-cols-[minmax(0,11rem)_1fr_auto]"
        >
          <span className="truncate text-xs text-zinc-700 dark:text-zinc-300">{d.label}</span>
          <div className="h-3 min-w-0">
            <div
              className={`h-full rounded-r-[4px] ${BAR}`}
              style={{ width: `${Math.max((d.value / max) * 100, d.value > 0 ? 1.5 : 0)}%` }}
            />
          </div>
          <span className="w-12 text-right text-xs font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
            {d.value.toLocaleString()}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Vertical columns over an ordered axis (months), value printed above each. */
export function ColumnChart({ data }: { data: BarDatum[] }) {
  const max = Math.max(...data.map((d) => d.value), 1)
  return (
    <div className="flex h-44 items-stretch gap-2 sm:gap-3" role="list">
      {data.map((d) => (
        <div
          key={d.label}
          role="listitem"
          title={`${d.label}: ${d.value.toLocaleString(undefined, { maximumFractionDigits: 2 })}`}
          className="flex min-w-0 flex-1 flex-col"
        >
          <span className="mb-1 truncate text-center text-xs font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
            {d.value > 0 ? formatCompact(d.value) : ''}
          </span>
          <div className="flex flex-1 items-end border-b border-zinc-300 dark:border-zinc-700">
            <div
              className={`mx-auto w-full max-w-10 rounded-t-[4px] ${BAR}`}
              style={{ height: `${d.value > 0 ? Math.max((d.value / max) * 100, 2) : 0}%` }}
            />
          </div>
          <span className="mt-1.5 truncate text-center text-xs text-zinc-500 dark:text-zinc-400">{d.label}</span>
        </div>
      ))}
    </div>
  )
}

export type Segment = { label: string; value: number; tone: keyof typeof STATUS_FILL; icon: string }

/** One whole split into status parts: thin bar + legend with icon, label and count. */
export function SegmentedBar({ segments }: { segments: Segment[] }) {
  const total = segments.reduce((s, x) => s + x.value, 0)
  return (
    <div>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-[4px]" role="img" aria-label={segments.map((s) => `${s.label} ${s.value}`).join(', ')}>
        {segments
          .filter((s) => s.value > 0)
          .map((s) => (
            <div
              key={s.label}
              title={`${s.label}: ${s.value.toLocaleString()} (${Math.round((s.value / total) * 100)}%)`}
              className={`${STATUS_FILL[s.tone]} h-full`}
              style={{ width: `${(s.value / total) * 100}%` }}
            />
          ))}
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-3">
        {segments.map((s) => (
          <li key={s.label} className="flex items-center gap-2">
            <span
              aria-hidden
              className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] text-xs font-bold ${STATUS_FILL[s.tone]} ${
                s.tone === 'warning' ? 'text-zinc-900' : 'text-white'
              }`}
            >
              {s.icon}
            </span>
            <span className="text-xs text-zinc-600 dark:text-zinc-400">{s.label}</span>
            <span className="ml-auto text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
              {s.value.toLocaleString()}
              {total > 0 && (
                <span className="ml-1 text-xs font-normal text-zinc-500 dark:text-zinc-400">
                  {Math.round((s.value / total) * 100)}%
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
