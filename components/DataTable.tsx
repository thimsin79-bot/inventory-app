'use client'

import { useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { Button, Select } from './ui'
import { usePreferences } from '@/components/PreferencesProvider'
import { PAGE_SIZE_OPTIONS } from '@/lib/preferences'

// The row-actions column pins to the right edge so Edit / Delete stay reachable
// when a wide table scrolls sideways inside its container (tablet / laptop widths).
const STICKY_ACTIONS =
  'sticky right-0 bg-white shadow-[-6px_0_6px_-6px_rgba(0,0,0,0.2)] dark:bg-zinc-950 dark:shadow-[-6px_0_6px_-6px_rgba(0,0,0,0.8)]'
const pin = (key: string) => (key === 'actions' ? STICKY_ACTIONS : '')

export type Column<T> = {
  key: string
  header: string
  render: (row: T) => ReactNode
  className?: string
}

/**
 * Responsive table with client-side pagination. On `sm` and up the rows render
 * as a real table; below that they stack as label/value cards so no screen ever
 * needs horizontal scrolling. Columns are declared by the caller so each screen
 * controls its own layout without a data-grid dependency. The page size comes
 * from the user's browser preference (Settings → rows per page); the pager only
 * renders when a table overflows it.
 */
// Page numbers to show: always first and last, a window around the current page,
// and '…' where pages are skipped.
function pageItems(current: number, count: number): (number | 'gap-start' | 'gap-end')[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i)
  const items: (number | 'gap-start' | 'gap-end')[] = [0]
  const from = Math.max(1, current - 1)
  const to = Math.min(count - 2, current + 1)
  if (from > 1) items.push('gap-start')
  for (let i = from; i <= to; i++) items.push(i)
  if (to < count - 2) items.push('gap-end')
  items.push(count - 1)
  return items
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  empty,
  rowClassName,
  onRowClick,
  showAll,
}: {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
  empty?: ReactNode
  rowClassName?: (row: T) => string
  /** Makes each row clickable (e.g. open a detail view). Clicks on buttons, links and form controls are ignored. */
  onRowClick?: (row: T) => void
  /** Render every row and hide the pager (used while printing). */
  showAll?: boolean
}) {
  const rowProps = (row: T) =>
    onRowClick
      ? {
          onClick: (e: MouseEvent<HTMLElement>) => {
            const target = e.target as HTMLElement
            // Portalled menus bubble through React but are not inside the row's DOM.
            if (!e.currentTarget.contains(target)) return
            if (target.closest('button, a, input, select, textarea, label, [role=menu]')) return
            onRowClick(row)
          },
          onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
            if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault()
              onRowClick(row)
            }
          },
          tabIndex: 0,
        }
      : {}
  const clickable = onRowClick ? 'cursor-pointer' : ''

  const { preferences, update } = usePreferences()
  const pageSize = preferences.pageSize

  // Reset to the first page when the data or page size changes. This is the
  // render-time adjustment React documents for derived state; an effect that
  // called setState would cascade a second render for nothing.
  const dataKey = `${rows.length}:${pageSize}`
  const [pageState, setPageState] = useState<{ key: string; page: number }>({ key: dataKey, page: 0 })
  if (pageState.key !== dataKey) {
    setPageState({ key: dataKey, page: 0 })
  }

  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const safePage = Math.min(pageState.page, pageCount - 1)
  const start = safePage * pageSize
  const visible = !showAll && rows.length > pageSize ? rows.slice(start, start + pageSize) : rows

  if (rows.length === 0 && empty) return <>{empty}</>

  return (
    <div>
      <div className="hidden overflow-x-auto sm:block print:block print:overflow-visible">
        <table className="w-full border-collapse text-sm print:text-[9px] print:[&_*]:!text-[9px] print:[&_*]:!max-w-none">
          <thead>
            <tr className="border-b border-zinc-200 dark:border-zinc-800">
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={`whitespace-nowrap print:whitespace-normal px-4 py-2.5 print:px-1 print:py-1 text-left text-xs font-bold uppercase tracking-wide text-zinc-900 dark:text-zinc-100 ${pin(c.key)} ${c.className ?? ''}`}
                >
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr
                key={rowKey(row)}
                {...rowProps(row)}
                className={`border-b border-zinc-100 last:border-0 hover:bg-zinc-50 dark:border-zinc-800/60 dark:hover:bg-zinc-800/40 ${clickable} ${
                  rowClassName?.(row) ?? ''
                }`}
              >
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={`px-4 py-2.5 print:px-1 print:py-1 align-middle text-zinc-700 dark:text-zinc-300 ${pin(c.key)} ${c.className ?? ''}`}
                  >
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-3 sm:hidden print:hidden">
        {visible.map((row) => (
          <div
            key={rowKey(row)}
            {...rowProps(row)}
            className={`rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 ${clickable} ${rowClassName?.(row) ?? ''}`}
          >
            <dl>
              {columns.map((c) => (
                <div
                  key={c.key}
                  className="border-b border-zinc-100 py-2 first:pt-0 last:border-0 last:pb-0 dark:border-zinc-800/60"
                >
                  <dt className="text-[11px] font-bold uppercase tracking-wide text-zinc-900 dark:text-zinc-100">
                    {c.header}
                  </dt>
                  <dd className="mt-0.5 text-sm leading-6 text-zinc-900 dark:text-zinc-50">{c.render(row)}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
      {!showAll && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 px-4 py-2.5 text-xs text-zinc-500 print:hidden dark:border-zinc-800 dark:text-zinc-400">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              {rows.length === 0 ? 'Showing 0 of 0' : `Showing ${start + 1}–${Math.min(start + pageSize, rows.length)} of ${rows.length}`}
            </span>
            <label className="flex items-center gap-1.5">
              <span>Rows per page</span>
              <Select
                value={pageSize}
                onChange={(e) => update({ pageSize: Number(e.target.value) })}
                aria-label="Rows per page"
                className="!w-auto !py-1 text-xs"
              >
                {PAGE_SIZE_OPTIONS.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            </label>
          </div>
          <nav className="flex flex-wrap items-center gap-1" aria-label="Pagination">
            <Button size="sm" variant="secondary" onClick={() => setPageState((p) => ({ ...p, page: 0 }))} disabled={safePage === 0} aria-label="First page">
              «
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setPageState((p) => ({ ...p, page: Math.max(0, safePage - 1) }))} disabled={safePage === 0}>
              Previous
            </Button>
            {pageItems(safePage, pageCount).map((it) =>
              typeof it === 'number' ? (
                <Button
                  key={it}
                  size="sm"
                  variant={it === safePage ? 'primary' : 'secondary'}
                  onClick={() => setPageState((p) => ({ ...p, page: it }))}
                  aria-label={`Page ${it + 1}`}
                  aria-current={it === safePage ? 'page' : undefined}
                  className="min-w-7"
                >
                  {it + 1}
                </Button>
              ) : (
                <span key={it} className="px-1">
                  …
                </span>
              ),
            )}
            <Button size="sm" variant="secondary" onClick={() => setPageState((p) => ({ ...p, page: Math.min(pageCount - 1, safePage + 1) }))} disabled={safePage >= pageCount - 1}>
              Next
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setPageState((p) => ({ ...p, page: pageCount - 1 }))} disabled={safePage >= pageCount - 1} aria-label="Last page">
              »
            </Button>
          </nav>
        </div>
      )}
    </div>
  )
}
