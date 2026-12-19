'use client'

import { useMemo } from 'react'
import { hrefFor } from '@/lib/screens'
import { getDashboardData, type DashboardItem } from '@/services/inventoryService'
import { formatDate, formatMoney } from '@/utils/format'
import { useAsyncData } from '@/hooks/useAsyncData'
import { AsyncBoundary } from '@/components/AsyncBoundary'
import { DataTable, type Column } from '@/components/DataTable'
import { Badge, Button, Card, EmptyState, PageHeader, StatusBadge } from '@/components/ui'
import { BarList, ChartCard, ChartEmpty, ColumnChart, SegmentedBar, type BarDatum } from '@/components/charts'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const TOP_CATEGORIES = 7

function toneText(tone: 'warn' | 'bad' | 'info' | 'good' | undefined): string {
  if (tone === 'warn') return 'text-amber-700 dark:text-amber-400'
  if (tone === 'bad') return 'text-red-700 dark:text-red-400'
  if (tone === 'info') return 'text-sky-700 dark:text-sky-400'
  return 'text-zinc-900 dark:text-zinc-50'
}

export default function DashboardPage() {
  const state = useAsyncData(getDashboardData)

  const stats = useMemo(() => {
    const items = state.data?.items ?? []
    const requests = state.data?.requests ?? []
    const purchases = state.data?.purchases ?? []

    let units = 0
    let costValue = 0
    let low = 0
    let out = 0
    for (const i of items) {
      units += i.qty
      costValue += i.qty * Number(i.cost)
      if (i.qty <= 0) out++
      else if (i.qty <= i.min_qty) low++
    }

    return {
      totalItems: items.length,
      units,
      costValue,
      low,
      out,
      atOrBelowMin: low + out,
      pendingRequests: requests.filter((r) => r.status.toLowerCase() === 'pending').length,
      openPurchases: purchases.filter((p) => !/received|completed|delivered/i.test(p.status)).length,
    }
  }, [state.data])

  const charts = useMemo(() => {
    const items = state.data?.items ?? []
    const requests = state.data?.requests ?? []
    const purchases = state.data?.purchases ?? []

    // Units on hand by category: top N, the tail folded into Other.
    const byCategory = new Map<string, number>()
    for (const i of items) {
      const key = i.category || 'Uncategorized'
      byCategory.set(key, (byCategory.get(key) ?? 0) + i.qty)
    }
    const ranked: BarDatum[] = [...byCategory.entries()]
      .map(([label, value]) => ({ label, value }))
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value)
    const categories =
      ranked.length > TOP_CATEGORIES + 1
        ? [
            ...ranked.slice(0, TOP_CATEGORIES),
            { label: 'Other', value: ranked.slice(TOP_CATEGORIES).reduce((s, d) => s + d.value, 0) },
          ]
        : ranked

    // Purchase totals for the last six calendar months (oldest first).
    const now = new Date()
    const months: (BarDatum & { key: string })[] = []
    for (let k = 5; k >= 0; k--) {
      const d = new Date(now.getFullYear(), now.getMonth() - k, 1)
      const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')
      const yearTag = k === 5 || d.getMonth() === 0 ? ' ' + String(d.getFullYear()).slice(2) : ''
      months.push({ key, label: MONTHS[d.getMonth()] + yearTag, value: 0 })
    }
    for (const p of purchases) {
      const m = months.find((x) => x.key === String(p.date).slice(0, 7))
      if (m) m.value += Number(p.total) || 0
    }

    // Requests by status, largest first.
    const byStatus = new Map<string, number>()
    for (const r of requests) byStatus.set(r.status, (byStatus.get(r.status) ?? 0) + 1)
    const requestStatuses: BarDatum[] = [...byStatus.entries()]
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)

    return { categories, months, requestStatuses, purchasesTotal: months.reduce((s, m) => s + m.value, 0) }
  }, [state.data])

  const lowStockItems = useMemo(() => {
    const items = state.data?.items ?? []
    return items
      .filter((i) => i.qty <= i.min_qty)
      .sort((a, b) => a.qty - a.min_qty - (b.qty - b.min_qty) || a.qty - b.qty)
      .slice(0, 10)
  }, [state.data])

  const pendingRequests = useMemo(
    () => (state.data?.requests ?? []).filter((r) => r.status.toLowerCase() === 'pending').slice(0, 5),
    [state.data],
  )

  const recentPurchases = useMemo(() => (state.data?.purchases ?? []).slice(0, 5), [state.data])

  const lowColumns: Column<DashboardItem>[] = [
    {
      key: 'name',
      header: 'Item',
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-zinc-900 dark:text-zinc-100">{r.name}</p>
          <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">{r.barcode}</p>
        </div>
      ),
    },
    {
      key: 'qty',
      header: 'On hand',
      render: (r) => (
        <span
          className={`tabular-nums font-semibold ${
            r.qty <= 0 ? 'text-red-700 dark:text-red-400' : 'text-amber-700 dark:text-amber-400'
          }`}
        >
          {r.qty}
        </span>
      ),
    },
    {
      key: 'min',
      header: 'Min',
      render: (r) => <span className="tabular-nums text-zinc-500 dark:text-zinc-400">{r.min_qty}</span>,
    },
    { key: 'unit', header: 'Unit', render: (r) => r.unit },
  ]

  const tiles = [
    { label: 'Items tracked', value: stats.totalItems.toLocaleString() },
    { label: 'Units on hand', value: stats.units.toLocaleString() },
    { label: 'Stock value (cost)', value: formatMoney(stats.costValue) },
    { label: 'Low stock', value: stats.low.toLocaleString(), tone: stats.low > 0 ? 'warn' : 'good' },
    { label: 'Out of stock', value: stats.out.toLocaleString(), tone: stats.out > 0 ? 'bad' : 'good' },
    {
      label: 'Pending requests',
      value: stats.pendingRequests.toLocaleString(),
      tone: stats.pendingRequests > 0 ? 'info' : 'good',
    },
  ] as const

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Inventory position, stock alerts and recent activity in one view."
        actions={
          <>
            <Button size="sm" onClick={state.reload} disabled={state.loading}>
              Refresh
            </Button>
            <a
              href={hrefFor('stock-in')}
              className="inline-flex items-center justify-center rounded-md bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
            >
              Stock In
            </a>
          </>
        }
      />

      <AsyncBoundary loading={state.loading} error={state.error} errorCode={state.errorCode} onRetry={state.reload}>
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
          {tiles.map((t) => (
            <Card key={t.label} className="px-4 py-3">
              <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                {t.label}
              </p>
              <p
                className={`mt-1 text-2xl font-semibold tabular-nums ${toneText(
                  'tone' in t ? t.tone : undefined,
                )}`}
              >
                {t.value}
              </p>
            </Card>
          ))}
        </div>

        <div className="mb-6 grid gap-6 lg:grid-cols-2">
          <div className="lg:col-span-2">
            <ChartCard title="Stock health" subtitle="Items by stock level against their minimum quantity">
              {stats.totalItems === 0 ? (
                <ChartEmpty>No items yet.</ChartEmpty>
              ) : (
                <SegmentedBar
                  segments={[
                    { label: 'Healthy', value: stats.totalItems - stats.atOrBelowMin, tone: 'good', icon: '✓' },
                    { label: 'Low stock', value: stats.low, tone: 'warning', icon: '!' },
                    { label: 'Out of stock', value: stats.out, tone: 'critical', icon: '✕' },
                  ]}
                />
              )}
            </ChartCard>
          </div>

          <ChartCard title="Units by category" subtitle="Units on hand, largest first">
            {charts.categories.length === 0 ? <ChartEmpty>No stock on hand.</ChartEmpty> : <BarList data={charts.categories} />}
          </ChartCard>

          <ChartCard title="Purchases by month" subtitle="Total value of purchase orders, last 6 months">
            {charts.purchasesTotal === 0 ? (
              <ChartEmpty>No purchases in the last 6 months.</ChartEmpty>
            ) : (
              <ColumnChart data={charts.months} />
            )}
          </ChartCard>

          <ChartCard title="Requests by status" subtitle="All department requests">
            {charts.requestStatuses.length === 0 ? (
              <ChartEmpty>No requests yet.</ChartEmpty>
            ) : (
              <BarList data={charts.requestStatuses} />
            )}
          </ChartCard>
        </div>

        <Card className="mb-6">
          <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">Needs restocking</h2>
              {stats.atOrBelowMin > 0 && <Badge tone="warn">{stats.atOrBelowMin} at risk</Badge>}
            </div>
            <a href={hrefFor('inventory')} className="text-xs text-sky-700 hover:underline dark:text-sky-400">
              View inventory
            </a>
          </div>
          <DataTable
            columns={lowColumns}
            rows={lowStockItems}
            rowKey={(r) => r.id}
            rowClassName={(r) => (r.qty <= 0 ? 'bg-red-50/60 dark:bg-red-950/20' : '')}
            empty={
              <EmptyState
                title="Stock levels healthy"
                hint="No item is at or below its minimum quantity."
              />
            }
          />
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">Pending requests</h2>
                {stats.pendingRequests > 0 && <Badge tone="info">{stats.pendingRequests}</Badge>}
              </div>
              <a href={hrefFor('requests')} className="text-xs text-sky-700 hover:underline dark:text-sky-400">
                Review
              </a>
            </div>
            {pendingRequests.length === 0 ? (
              <p className="px-4 py-6 text-sm text-zinc-500 dark:text-zinc-400">
                No requests awaiting approval.
              </p>
            ) : (
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
                {pendingRequests.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {r.item_name}
                      </p>
                      <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                        {r.dept} · {r.qty} · {formatDate(r.date)}
                      </p>
                    </div>
                    <StatusBadge status={r.status} />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">Recent purchases</h2>
                {stats.openPurchases > 0 && <Badge tone="warn">{stats.openPurchases} open</Badge>}
              </div>
              <a href={hrefFor('stock-in')} className="text-xs text-sky-700 hover:underline dark:text-sky-400">
                Stock In
              </a>
            </div>
            {recentPurchases.length === 0 ? (
              <p className="px-4 py-6 text-sm text-zinc-500 dark:text-zinc-400">No purchase orders yet.</p>
            ) : (
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
                {recentPurchases.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {p.invoice || p.id}
                      </p>
                      <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                        {p.supplier?.company ?? 'No supplier'} · {formatDate(p.date)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-sm tabular-nums text-zinc-700 dark:text-zinc-300">
                        {formatMoney(p.total)}
                      </span>
                      <StatusBadge status={p.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </AsyncBoundary>
    </>
  )
}
