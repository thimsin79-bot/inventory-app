// Low-level database helpers for services/inventoryService.ts.
//
// Server-only: this file is imported by the 'use server' module and must never be imported from
// client code. It has no 'use server' directive on purpose, so its exports can be plain
// (non-async) helpers instead of server actions.
import { getDb } from '@/lib/db'

export type Row = Record<string, unknown>

// ---------------------------------------------------------------------------
// Value normalisation: the UI expects numbers and 'YYYY-MM-DD' / ISO strings.
// ---------------------------------------------------------------------------

const NUMERIC_COLUMNS = ['cost', 'price', 'min_qty', 'qty', 'capacity', 'items_count', 'total']

function toNumber(v: unknown): number {
  if (typeof v === 'number') return v
  if (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))) return Number(v)
  return 0
}

const pad = (v: number) => String(v).padStart(2, '0')

// The driver parses DATE columns into local-midnight Dates; the app expects 'YYYY-MM-DD'
// strings (and ISO strings for real timestamps).
function serializeDate(d: Date): string | null {
  if (Number.isNaN(d.getTime())) return null
  const isMidnight = d.getHours() === 0 && d.getMinutes() === 0 && d.getSeconds() === 0 && d.getMilliseconds() === 0
  return isMidnight ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : d.toISOString()
}

export function normalizeRow(row: Row): Row {
  const out = { ...row }
  for (const key of NUMERIC_COLUMNS) {
    if (out[key] !== null && out[key] !== undefined) out[key] = toNumber(out[key])
  }
  for (const key of Object.keys(out)) {
    if (out[key] instanceof Date) out[key] = serializeDate(out[key] as Date)
  }
  return out
}

export function normalizeRows<T extends Row>(rows: T[]): T[] {
  return rows.map((r) => normalizeRow(r) as T)
}

// ---------------------------------------------------------------------------
// Ids and SQL builders
// ---------------------------------------------------------------------------

/** Readable text id such as `CAT-7K2P` (no look-alike characters). */
export function nextId(prefix: string, length: number): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
  let out = ''
  for (let i = 0; i < length; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)]
  return `${prefix}-${out}`
}

/**
 * `"col" = $1, "col2" = $2` for an UPDATE. Column names are quoted from the object keys, so only
 * pass objects built by this app, never raw user input.
 */
export function setClauses(updates: Row): { sql: string; values: unknown[] } {
  const keys = Object.keys(updates).filter((k) => updates[k] !== undefined)
  return {
    sql: keys.map((k, i) => `"${k}" = $${i + 1}`).join(', '),
    values: keys.map((k) => updates[k]),
  }
}

/** `jsonb_build_object` for a LEFT JOINed table: NULL when the join found nothing. */
export function joinedJson(alias: string, columns: string[]): string {
  const pairs = columns.map((c) => `'${c}', ${alias}.${c}`).join(', ')
  return `CASE WHEN ${alias}.id IS NULL THEN NULL ELSE jsonb_build_object(${pairs}) END`
}

/** Escape LIKE wildcards so a search for `50%` or `a_b` matches literally. */
export function likePattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
}

// ---------------------------------------------------------------------------
// Query helpers
// ---------------------------------------------------------------------------

/** Rows as plain objects, normalised for the UI. */
export async function many<T extends Row>(query: string, params: unknown[] = []): Promise<T[]> {
  return normalizeRows((await getDb().query(query, params)) as T[])
}

/** Exactly one row (INSERT/UPDATE ... RETURNING); throws 'Not found' when there is none. */
export async function one<T extends Row>(query: string, params: unknown[] = []): Promise<T> {
  const rows = await many<T>(query, params)
  if (!rows[0]) throw new Error('Not found')
  return rows[0]
}

/** A statement whose result is not needed (DELETE). */
export async function exec(query: string, params: unknown[] = []): Promise<void> {
  await getDb().query(query, params)
}

const SCHOOL_TIME_ZONE = 'Asia/Phnom_Penh'

/**
 * Today's date as YYYY-MM-DD in the school's time zone. The server runs in UTC, so
 * `new Date().toISOString()` would give yesterday's date between midnight and 07:00 local time.
 */
export function todayIso(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: SCHOOL_TIME_ZONE }).format(new Date())
}
