'use client'

import { useMemo, useState } from 'react'
import { getMaintenance, createMaintenance, updateMaintenance, deleteMaintenance } from '@/services/inventoryService'
import type { Tables } from '@/types/database.types'
import { errorMessage } from '@/utils/errors'
import { formatDate, formatMoney, today } from '@/utils/format'
import { useAsyncData } from '@/hooks/useAsyncData'
import { AsyncBoundary } from '@/components/AsyncBoundary'
import { DataTable, type Column } from '@/components/DataTable'
import { Modal } from '@/components/Modal'
import { Button, Card, EmptyState, Field, Input, Notice, PageHeader, SegmentedStatus, StatusBadge, Textarea } from '@/components/ui'

type Row = Tables<'maintenance'>

const STATUSES = ['1st', '2nd', '3rd'] as const
// Updating a record (copy) offers the same statuses as a new record.
const UPDATE_STATUSES = STATUSES

const emptyForm = () => ({
  item_name: '',
  brand: '',
  model: '',
  location: '',
  serial_number: '',
  category: '',
  status: '1st',
  cost: '0',
  purchase_date: '',
  supplier_name: '',
  department_name: '',
  date: today(),
  remark: '',
})

type Form = ReturnType<typeof emptyForm>
type ErrorMap = Partial<Record<'item_name' | 'date' | 'cost', string>>

const trimmed = (value: string) => value.trim() || null

/** Suggestions for a text field, taken from what is already in the log. */
function Suggest({ id, values }: { id: string; values: string[] }) {
  return (
    <datalist id={id}>
      {values.map((v) => (
        <option key={v} value={v} />
      ))}
    </datalist>
  )
}

export default function MaintenancePage() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<Row | null>(null)
  const [copyingFrom, setCopyingFrom] = useState<Row | null>(null)
  const [choosing, setChoosing] = useState<Row | null>(null)
  const [deleting, setDeleting] = useState<Row | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [formErrors, setFormErrors] = useState<ErrorMap>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  const state = useAsyncData(getMaintenance)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const rows = state.data ?? []
    if (!q) return rows
    return rows.filter((r) =>
      [
        r.item_name,
        r.brand,
        r.model,
        r.location,
        r.serial_number,
        r.category,
        r.status,
        r.supplier_name,
        r.department_name,
        r.remark,
        r.date,
        r.purchase_date,
        String(r.cost),
      ].some((value) => String(value ?? '').toLowerCase().includes(q)),
    )
  }, [state.data, query])

  const suggestions = useMemo(() => {
    const rows = state.data ?? []
    const uniq = (pick: (r: (typeof rows)[number]) => unknown) =>
      [...new Set(rows.map((r) => String(pick(r) ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b))
    return {
      brand: uniq((r) => r.brand),
      model: uniq((r) => r.model),
      location: uniq((r) => r.location),
      category: uniq((r) => r.category),
      supplier: uniq((r) => r.supplier_name),
      department: uniq((r) => r.department_name),
    }
  }, [state.data])

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }))

  function openCreate() {
    setForm(emptyForm())
    setFormErrors({})
    setFormError(null)
    setEditing(null)
    setCopyingFrom(null)
    setCreating(true)
  }

  function openCopy(row: Row, targetStatus: string) {
    setForm({
      item_name: row.item_name,
      brand: row.brand ?? '',
      model: row.model ?? '',
      location: row.location ?? '',
      serial_number: row.serial_number ?? '',
      category: row.category ?? '',
      status: targetStatus,
      cost: '0',
      purchase_date: row.purchase_date ?? '',
      supplier_name: row.supplier_name ?? '',
      department_name: row.department_name ?? '',
      date: today(),
      remark: row.remark ?? '',
    })
    setFormErrors({})
    setFormError(null)
    setEditing(null)
    setCreating(false)
    setCopyingFrom(row)
  }

  function openEdit(row: Row) {
    setForm({
      item_name: row.item_name,
      brand: row.brand ?? '',
      model: row.model ?? '',
      location: row.location ?? '',
      serial_number: row.serial_number ?? '',
      category: row.category ?? '',
      status: row.status,
      cost: String(row.cost),
      purchase_date: row.purchase_date ?? '',
      supplier_name: row.supplier_name ?? '',
      department_name: row.department_name ?? '',
      date: row.date,
      remark: row.remark ?? '',
    })
    setFormErrors({})
    setFormError(null)
    setCreating(false)
    setCopyingFrom(null)
    setEditing(row)
  }

  async function submit(forceAsCopy = false) {
    const cost = Number(form.cost)
    const errors: ErrorMap = {}
    if (!form.item_name.trim()) errors.item_name = 'Item name is required.'
    if (!form.date) errors.date = 'A maintenance date is required.'
    if (!Number.isFinite(cost) || cost < 0) errors.cost = 'Zero or a positive number.'
    setFormErrors(errors)
    if (Object.keys(errors).length > 0) return

    setBusy(true)
    setFormError(null)
    try {
      const payload = {
        item_name: form.item_name.trim(),
        brand: trimmed(form.brand),
        model: trimmed(form.model),
        location: trimmed(form.location),
        serial_number: trimmed(form.serial_number),
        category: trimmed(form.category),
        status: form.status,
        cost,
        purchase_date: trimmed(form.purchase_date),
        supplier_name: trimmed(form.supplier_name),
        department_name: trimmed(form.department_name),
        date: form.date,
        remark: trimmed(form.remark),
      }

      if (editing && !forceAsCopy) {
        await updateMaintenance(editing.id, payload)
        setEditing(null)
        setNotice(`Maintenance record for ${payload.item_name} updated`)
      } else {
        await createMaintenance(payload)
        if (copyingFrom) {
          setNotice(`Updated ${payload.item_name} — added a ${payload.status} maintenance record (original preserved)`)
          setCopyingFrom(null)
        } else if (editing && forceAsCopy) {
          setNotice(`Saved as new maintenance record for ${payload.item_name} (original history preserved)`)
          setEditing(null)
        } else {
          setNotice('Maintenance record added')
          setCreating(false)
        }
      }
      state.reload()
    } catch (e) {
      setFormError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!deleting) return
    setBusy(true)
    setError(null)
    try {
      await deleteMaintenance(deleting.id)
      setNotice('Maintenance record deleted')
      setDeleting(null)
      state.reload()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const columns: Column<Row>[] = [
    { key: 'item', header: 'Item', render: (r) => <span className="font-medium text-zinc-900 dark:text-zinc-100">{r.item_name}</span> },
    { key: 'brand', header: 'Brand', render: (r) => r.brand ?? <span className="text-zinc-400">—</span> },
    { key: 'model', header: 'Model', render: (r) => r.model ?? <span className="text-zinc-400">—</span> },
    { key: 'location', header: 'Location', render: (r) => r.location ?? <span className="text-zinc-400">—</span> },
    { key: 'serial_number', header: 'Serial Number', render: (r) => <span className="font-mono text-xs">{r.serial_number ?? <span className="font-sans text-zinc-400">—</span>}</span> },
    { key: 'category', header: 'Category Maintenance', render: (r) => r.category ?? <span className="text-zinc-400">—</span> },
    { key: 'status', header: 'Status', render: (r) => (r.status ? <StatusBadge status={r.status} /> : <span className="text-zinc-400">—</span>) },
    { key: 'cost', header: 'Cost', render: (r) => <span className="tabular-nums">{formatMoney(r.cost)}</span> },
    { key: 'purchase_date', header: 'Date of Purchase', render: (r) => <span className="tabular-nums">{formatDate(r.purchase_date)}</span> },
    { key: 'supplier_name', header: 'Service Supplier', render: (r) => r.supplier_name ?? <span className="text-zinc-400">—</span> },
    { key: 'department_name', header: 'Department', render: (r) => r.department_name ?? <span className="text-zinc-400">—</span> },
    { key: 'date', header: 'Date Maintenance', render: (r) => <span className="tabular-nums">{formatDate(r.date)}</span> },
    { key: 'remark', header: 'User', render: (r) => r.remark ?? <span className="text-zinc-400">—</span> },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button size="sm" onClick={() => { setError(null); setChoosing(r) }} title="Update: choose 1st, 2nd or 3rd, then edit a copy of this row (the original is kept)">
            Update
          </Button>
          <Button size="sm" onClick={() => { setError(null); openEdit(r) }}>
            Edit
          </Button>
          <Button size="sm" variant="danger" onClick={() => { setError(null); setDeleting(r) }}>
            Delete
          </Button>
        </div>
      ),
    },
  ]

  return (
    <>
      <PageHeader
        title="Maintenance History"
        description="Servicing and repair log for equipment across the school."
        actions={
          <>
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search item, brand, serial, supplier…"
              aria-label="Search maintenance records"
              className="sm:w-80"
            />
            {query.trim() && (
              <>
                <span className="whitespace-nowrap text-xs text-zinc-500 dark:text-zinc-400">
                  {filtered.length} {filtered.length === 1 ? 'match' : 'matches'}
                </span>
                <Button size="sm" variant="secondary" onClick={() => setQuery('')}>
                  Clear
                </Button>
              </>
            )}
            <Button variant="primary" onClick={openCreate}>
              New record
            </Button>
          </>
        }
      />

      {notice && <Notice className="mb-3">{notice}</Notice>}
      {error && <Notice tone="bad" className="mb-3">{error}</Notice>}

      <Card>
        <AsyncBoundary loading={state.loading} error={state.error} errorCode={state.errorCode} onRetry={state.reload}>
          <DataTable
            columns={columns}
            rows={filtered as unknown as Tables<"maintenance">[]}
            rowKey={(r) => r.id}
            empty={
              query.trim() ? (
                <EmptyState title="No matching records" hint={`Nothing matches “${query.trim()}”.`} />
              ) : (
                <EmptyState title="No maintenance records" hint="Log servicing and repairs to keep an equipment history." />
              )
            }
          />
        </AsyncBoundary>
      </Card>

      <Modal
        open={choosing !== null}
        title="Update record — choose status"
        onClose={() => setChoosing(null)}
        footer={
          <Button variant="secondary" onClick={() => setChoosing(null)}>
            Cancel
          </Button>
        }
      >
        {choosing && (
          <div>
            <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-300">
              Update <span className="font-semibold">{choosing.item_name}</span> (currently {choosing.status}). Which maintenance status should the new record have? The original record is kept.
            </p>
            <div className="flex gap-3">
              {UPDATE_STATUSES.map((st) => (
                <Button
                  key={st}
                  variant="primary"
                  className="flex-1"
                  onClick={() => {
                    const row = choosing
                    setChoosing(null)
                    openCopy(row, st)
                  }}
                >
                  {st}
                </Button>
              ))}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        size="wide"
        open={creating || editing !== null || copyingFrom !== null}
        title={
          copyingFrom
            ? `Update via copy — ${copyingFrom.item_name} (${form.status})`
            : editing
            ? `Edit ${editing.item_name}`
            : 'New maintenance record'
        }
        onClose={() => { setCreating(false); setEditing(null); setCopyingFrom(null) }}
        footer={
          <>
            <Button variant="secondary" onClick={() => { setCreating(false); setEditing(null); setCopyingFrom(null) }} disabled={busy}>
              Cancel
            </Button>
            {editing && (
              <Button variant="secondary" onClick={() => submit(true)} disabled={busy} title="Create a new maintenance record from this row and preserve original">
                {busy ? 'Saving…' : 'Save as copy'}
              </Button>
            )}
            <Button variant="primary" onClick={() => submit(false)} disabled={busy}>
              {busy ? 'Saving…' : copyingFrom ? 'Save update' : editing ? 'Update' : 'Add record'}
            </Button>
          </>
        }
      >
        {copyingFrom && (
          <div className="mb-3 rounded-md border border-purple-200 bg-purple-50 p-2.5 text-xs text-purple-900 dark:border-purple-800 dark:bg-purple-950/50 dark:text-purple-200">
            Updating equipment details from <span className="font-semibold">{copyingFrom.item_name}</span> ({copyingFrom.status} maintenance). Edit the copy below and click <strong>&ldquo;Save update&rdquo;</strong> to add a new history entry while preserving the previous record.
          </div>
        )}
        {formError && <Notice tone="bad" className="mb-3">{formError}</Notice>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Item" htmlFor="mt-item" required error={formErrors.item_name} className="sm:col-span-2">
            <Input
              id="mt-item"
              value={form.item_name}
              onChange={(e) => set({ item_name: e.target.value })}
              placeholder="e.g. Dell Latitude 5420"
              autoComplete="off"
              maxLength={120}
              autoFocus={creating}
              aria-invalid={formErrors.item_name ? true : undefined}
            />
          </Field>
          <Field label="Brand" htmlFor="mt-brand">
            <Input id="mt-brand" value={form.brand} onChange={(e) => set({ brand: e.target.value })} placeholder="e.g. Dell" list="mt-brand-list" autoComplete="off" maxLength={60} />
            <Suggest id="mt-brand-list" values={suggestions.brand} />
          </Field>
          <Field label="Model" htmlFor="mt-model">
            <Input id="mt-model" value={form.model} onChange={(e) => set({ model: e.target.value })} placeholder="e.g. Latitude 5420" list="mt-model-list" autoComplete="off" maxLength={60} />
            <Suggest id="mt-model-list" values={suggestions.model} />
          </Field>
          <Field label="Location" htmlFor="mt-location">
            <Input id="mt-location" value={form.location} onChange={(e) => set({ location: e.target.value })} placeholder="e.g. Room 100" list="mt-location-list" autoComplete="off" maxLength={80} />
            <Suggest id="mt-location-list" values={suggestions.location} />
          </Field>
          <Field label="Serial Number" htmlFor="mt-serial">
            <Input
              id="mt-serial"
              value={form.serial_number}
              onChange={(e) => set({ serial_number: e.target.value })}
              placeholder="e.g. DL5420-001"
              className="font-mono"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={60}
            />
          </Field>
          <Field label="Category Maintenance" htmlFor="mt-category">
            <Input id="mt-category" value={form.category} onChange={(e) => set({ category: e.target.value })} placeholder="e.g. Battery, toner" list="mt-category-list" autoComplete="off" maxLength={80} />
            <Suggest id="mt-category-list" values={suggestions.category} />
          </Field>
          <Field label="Status" htmlFor="mt-status">
            <div id="mt-status" className="pt-1">
              <SegmentedStatus
                options={copyingFrom ? UPDATE_STATUSES : STATUSES}
                value={form.status}
                onChange={(val) => set({ status: val })}
              />
            </div>
          </Field>
          <Field label="Cost" htmlFor="mt-cost" required error={formErrors.cost}>
            <Input
              id="mt-cost"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              value={form.cost}
              onChange={(e) => set({ cost: e.target.value })}
              placeholder="0.00"
              className="tabular-nums"
              aria-invalid={formErrors.cost ? true : undefined}
            />
          </Field>
          <Field label="Date of Purchase" htmlFor="mt-purchase">
            <Input id="mt-purchase" type="date" value={form.purchase_date} onChange={(e) => set({ purchase_date: e.target.value })} />
          </Field>
          <Field label="Service Supplier" htmlFor="mt-supplier">
            <Input id="mt-supplier" value={form.supplier_name} onChange={(e) => set({ supplier_name: e.target.value })} placeholder="e.g. Pc Magic" list="mt-supplier-list" autoComplete="off" maxLength={80} />
            <Suggest id="mt-supplier-list" values={suggestions.supplier} />
          </Field>
          <Field label="Department" htmlFor="mt-department">
            <Input id="mt-department" value={form.department_name} onChange={(e) => set({ department_name: e.target.value })} placeholder="e.g. ICT" list="mt-department-list" autoComplete="off" maxLength={80} />
            <Suggest id="mt-department-list" values={suggestions.department} />
          </Field>
          <Field label="Date Maintenance" htmlFor="mt-date" required error={formErrors.date}>
            <Input id="mt-date" type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} aria-invalid={formErrors.date ? true : undefined} />
          </Field>
          <Field label="User Remark" htmlFor="mt-remark" className="sm:col-span-2 lg:col-span-3">
            <Textarea id="mt-remark" value={form.remark} onChange={(e) => set({ remark: e.target.value })} placeholder="Notes from the user…" maxLength={500} />
          </Field>
        </div>
      </Modal>

      <Modal
        open={deleting !== null}
        title="Delete maintenance record"
        onClose={() => setDeleting(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleting(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="danger" onClick={remove} disabled={busy}>
              {busy ? 'Deleting…' : 'Delete permanently'}
            </Button>
          </>
        }
      >
        <p className="text-sm text-zinc-600 dark:text-zinc-300">
          Delete the record for <span className="font-medium text-zinc-900 dark:text-zinc-100">{deleting?.item_name}</span> on{' '}
          {deleting ? formatDate(deleting.date) : ''}? This cannot be undone.
        </p>
      </Modal>
    </>
  )
}
