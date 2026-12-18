import type { ReactNode } from 'react'
import { Badge } from '@/components/ui'
import { formatDate, formatMoney } from '@/utils/format'
import type { InventoryItem } from '@/services/inventoryService'

function Row({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? 'sm:col-span-2' : undefined}>
      <dt className="text-[11px] font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-zinc-900 dark:text-zinc-50">
        {children === null || children === undefined || children === '' ? (
          <span className="text-zinc-400">—</span>
        ) : (
          children
        )}
      </dd>
    </div>
  )
}

/** Read-only view of one inventory item (opened by clicking a row). */
export function ItemDetails({ item }: { item: InventoryItem }) {
  const low = item.qty <= item.min_qty
  return (
    <dl className="grid gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
      <Row label="Barcode">
        <span className="font-mono text-xs">{item.barcode}</span>
      </Row>
      <Row label="Item Name">
        <span className="font-medium">{item.name}</span>
      </Row>
      <Row label="Category">{item.category?.name}</Row>
      <Row label="Status">{item.status}</Row>
      <Row label="Brand">{item.brand}</Row>
      <Row label="Model">{item.model}</Row>
      <Row label="Serial Number">{item.serial_number}</Row>
      <Row label="Date of Purchase">{item.purchase_date ? formatDate(item.purchase_date) : null}</Row>
      <Row label="Quantity">
        <span className="tabular-nums font-semibold">{item.qty}</span>{' '}
        <span className="text-xs text-zinc-500 dark:text-zinc-400">{item.unit}</span>{' '}
        {low && <Badge tone={item.qty <= 0 ? 'bad' : 'warn'}>{item.qty <= 0 ? 'Out of stock' : 'Low'}</Badge>}
      </Row>
      <Row label="Minimum Stock">{String(item.min_qty)}</Row>
      <Row label="Unit Price">{formatMoney(Number(item.price))}</Row>
      <Row label="Cost">{formatMoney(Number(item.cost))}</Row>
      <Row label="Supplier">{item.supplier?.company}</Row>
      <Row label="Warehouse">{item.warehouse?.name}</Row>
      <Row label="Department">{item.department_location}</Row>
      <Row label="Location">{item.location}</Row>
      <Row label="Description" wide>
        {item.description}
      </Row>
      <Row label="User Remark" wide>
        {item.remark}
      </Row>
    </dl>
  )
}
