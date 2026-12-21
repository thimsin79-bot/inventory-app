'use server'

// Server actions: runs only on the server so DATABASE_URL never reaches the browser.
import { neon } from '@neondatabase/serverless'
import type { Inserts, Tables, Updates } from '@/types/database.types'

type Row = Record<string, unknown>

function getSql() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not configured')
  return neon(url)
}

function n(v: unknown): number {
  if (typeof v === 'number') return v
  if (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))) return Number(v)
  return 0
}

function pad(v: number): string {
  return String(v).padStart(2, '0')
}

// The driver parses DATE columns into local-midnight Dates; the app expects
// 'YYYY-MM-DD' strings (and ISO strings for timestamps), as in the Supabase era.
function serializeDate(d: Date): string | null {
  if (Number.isNaN(d.getTime())) return null
  if (d.getHours() === 0 && d.getMinutes() === 0 && d.getSeconds() === 0 && d.getMilliseconds() === 0) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
  }
  return d.toISOString()
}

function normalizeRow(row: Row): Row {
  const r = { ...row }
  for (const k of ['cost', 'price', 'min_qty', 'qty', 'capacity', 'items_count', 'total']) {
    if (k in r && r[k] !== null && r[k] !== undefined) r[k] = n(r[k])
  }
  for (const k of Object.keys(r)) {
    if (r[k] instanceof Date) r[k] = serializeDate(r[k] as Date)
  }
  return r
}

function normalizeRows<T extends Row>(rows: T[]): T[] {
  return rows.map((r) => normalizeRow(r) as T)
}

function nextId(prefix: string, length: number): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
  let out = ''
  for (let i = 0; i < length; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)]
  return prefix + '-' + out
}

function setClauses(updates: Row): { sql: string; values: unknown[] } {
  const keys = Object.keys(updates).filter((k) => updates[k] !== undefined)
  const values = keys.map((k) => updates[k])
  const sql = keys.map((k, i) => '"' + k + '" = $' + (i + 1)).join(', ')
  return { sql, values }
}

async function one<T extends Row>(query: string, params: unknown[] = []): Promise<T> {
  const sql = getSql()
  const rows = normalizeRows((await sql.query(query, params)) as T[])
  if (!rows[0]) throw new Error('Not found')
  return rows[0]
}

async function many<T extends Row>(query: string, params: unknown[] = []): Promise<T[]> {
  const sql = getSql()
  return normalizeRows((await sql.query(query, params)) as T[])
}

async function exec(query: string, params: unknown[] = []): Promise<void> {
  const sql = getSql()
  await sql.query(query, params)
}

export type InventoryItem = Tables<'items'> & {
  category: Tables<'categories'> | null
  warehouse: Tables<'warehouses'> | null
  supplier: Tables<'suppliers'> | null
}

export async function getInventoryItems(options?: {
  categoryId?: string
  search?: string
  purchaseDate?: string
}): Promise<InventoryItem[]> {
  const where: string[] = []
  const params: unknown[] = []
  if (options?.categoryId && options.categoryId !== 'all') {
    params.push(options.categoryId)
    where.push(`i.category_id = $${params.length}`)
  }
  if (options?.search) {
    params.push(`%${options.search}%`)
    const p = `$${params.length}`
    where.push(`(i.name ILIKE ${p} OR i.barcode ILIKE ${p} OR i.brand ILIKE ${p})`)
  }
  if (options?.purchaseDate) {
    params.push(options.purchaseDate)
    where.push(`i.purchase_date = $${params.length}`)
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''
  const rows = await many<InventoryItem>(
    `SELECT i.*,
      CASE WHEN c.id IS NULL THEN NULL ELSE jsonb_build_object('id',c.id,'name',c.name,'description',c.description,'created_at',c.created_at,'updated_at',c.updated_at) END AS category,
      CASE WHEN w.id IS NULL THEN NULL ELSE jsonb_build_object('id',w.id,'name',w.name,'location',w.location,'manager',w.manager,'capacity',w.capacity,'created_at',w.created_at,'updated_at',w.updated_at) END AS warehouse,
      CASE WHEN s.id IS NULL THEN NULL ELSE jsonb_build_object('id',s.id,'company',s.company,'contact',s.contact,'phone',s.phone,'email',s.email,'address',s.address,'created_at',s.created_at,'updated_at',s.updated_at) END AS supplier
     FROM public.items i
     LEFT JOIN public.categories c ON c.id = i.category_id
     LEFT JOIN public.warehouses w ON w.id = i.warehouse_id
     LEFT JOIN public.suppliers s ON s.id = i.supplier_id
     ${whereSql}
     ORDER BY i.name ASC`,
    params,
  )
  return normalizeRows(rows)
}

export async function getItemByBarcode(barcode: string) {
  const row = await one<Row>(
    `SELECT i.*,
      CASE WHEN c.id IS NULL THEN NULL ELSE jsonb_build_object('id',c.id,'name',c.name,'description',c.description,'created_at',c.created_at,'updated_at',c.updated_at) END AS category,
      CASE WHEN w.id IS NULL THEN NULL ELSE jsonb_build_object('id',w.id,'name',w.name,'location',w.location,'manager',w.manager,'capacity',w.capacity,'created_at',w.created_at,'updated_at',w.updated_at) END AS warehouse
     FROM public.items i
     LEFT JOIN public.categories c ON c.id = i.category_id
     LEFT JOIN public.warehouses w ON w.id = i.warehouse_id
     WHERE i.barcode = $1 LIMIT 1`,
    [barcode],
  )
  return normalizeRow(row)
}

export async function getCategories() {
  return many<Tables<'categories'>>(`SELECT * FROM public.categories ORDER BY name ASC`)
}

export async function createCategory(category: Inserts<'categories'>) {
  const id = nextId('CAT', 4)
  return one<Tables<'categories'>>(
    `INSERT INTO public.categories (id, name, description) VALUES ($1,$2,$3) RETURNING *`,
    [id, category.name, category.description ?? null],
  )
}

export async function updateCategory(id: string, updates: Updates<'categories'>) {
  const data = { ...updates, updated_at: new Date().toISOString() }
  const { sql, values } = setClauses(data as Row)
  return one<Tables<'categories'>>(`UPDATE public.categories SET ${sql} WHERE id = $${values.length + 1} RETURNING *`, [...values, id])
}

export async function deleteCategory(id: string) {
  await exec(`DELETE FROM public.categories WHERE id = $1`, [id])
  return true
}

export async function getWarehouses() {
  return many<Tables<'warehouses'>>(`SELECT * FROM public.warehouses ORDER BY name ASC`)
}

export async function getSuppliers() {
  return many<Tables<'suppliers'>>(`SELECT * FROM public.suppliers ORDER BY company ASC`)
}

export async function createSupplier(supplier: Inserts<'suppliers'>) {
  const id = nextId('SUP', 4)
  return one<Tables<'suppliers'>>(
    `INSERT INTO public.suppliers (id, company, contact, phone, email, address) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [id, supplier.company, supplier.contact ?? null, supplier.phone ?? null, supplier.email ?? null, supplier.address ?? null],
  )
}

export async function updateSupplier(id: string, updates: Updates<'suppliers'>) {
  const data = { ...updates, updated_at: new Date().toISOString() }
  const { sql, values } = setClauses(data as Row)
  return one<Tables<'suppliers'>>(`UPDATE public.suppliers SET ${sql} WHERE id = $${values.length + 1} RETURNING *`, [...values, id])
}

export async function deleteSupplier(id: string) {
  await exec(`DELETE FROM public.suppliers WHERE id = $1`, [id])
  return true
}

export async function getRequests() {
  return many<Tables<'requests'>>(`SELECT * FROM public.requests ORDER BY date DESC`)
}

export type DashboardItem = Pick<
  Tables<'items'>,
  'id' | 'name' | 'barcode' | 'unit' | 'qty' | 'min_qty' | 'cost' | 'price' | 'status'
> & { category: string | null }

export type DashboardRequest = Pick<
  Tables<'requests'>,
  'id' | 'dept' | 'item_name' | 'qty' | 'date' | 'requested_by' | 'status'
>

export type DashboardPurchase = Pick<
  Tables<'purchases'>,
  'id' | 'date' | 'invoice' | 'total' | 'status'
> & { supplier: { company: string } | null }

export async function getDashboardData() {
  const [items, requests, purchases] = await Promise.all([
    many<Row>(`SELECT i.id, i.name, i.barcode, i.unit, i.qty, i.min_qty, i.cost, i.price, i.status, c.name AS category
      FROM public.items i LEFT JOIN public.categories c ON c.id = i.category_id ORDER BY i.name ASC`),
    many<Row>(`SELECT id, dept, item_name, qty, date, requested_by, status FROM public.requests ORDER BY date DESC`),
    many<Row>(`SELECT p.id, p.date, p.invoice, p.total, p.status,
      CASE WHEN s.id IS NULL THEN NULL ELSE jsonb_build_object('company', s.company) END AS supplier
      FROM public.purchases p LEFT JOIN public.suppliers s ON s.id = p.supplier_id ORDER BY p.date DESC`),
  ])
  return {
    items: normalizeRows(items) as unknown as DashboardItem[],
    requests: normalizeRows(requests) as unknown as DashboardRequest[],
    purchases: normalizeRows(purchases) as unknown as DashboardPurchase[],
  }
}

export async function nextBarcode(): Promise<string> {
  const rows = await many<{ barcode: string }>(`SELECT barcode FROM public.items WHERE barcode LIKE 'SCH%' ORDER BY barcode DESC LIMIT 1`)
  const top = rows[0]?.barcode ?? ''
  const highest = Number.parseInt(top.slice(3), 10)
  const next = Number.isNaN(highest) ? 1 : highest + 1
  return `SCH${String(next).padStart(6, '0')}`
}

export async function createItem(item: Inserts<'items'>) {
  const r = item as Record<string, unknown>
  return normalizeRow(await one<Row>(
    `INSERT INTO public.items (barcode,name,category_id,brand,model,description,serial_number,unit,cost,price,min_qty,qty,warehouse_id,supplier_id,department_location,location,purchase_date,remark,status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING *`,
    [r.barcode,r.name,r.category_id ?? null,r.brand ?? null,r.model ?? null,r.description ?? null,r.serial_number ?? null,r.unit ?? 'Pc',r.cost ?? 0,r.price ?? 0,r.min_qty ?? 0,r.qty ?? 0,r.warehouse_id ?? null,r.supplier_id ?? null,r.department_location ?? null,r.location ?? null,r.purchase_date ?? null,r.remark ?? null,r.status ?? 'Active'],
  ))
}

export async function updateItem(id: string, updates: Updates<'items'>) {
  const data = { ...updates, updated_at: new Date().toISOString() } as Row
  const { sql, values } = setClauses(data)
  return normalizeRow(await one<Row>(`UPDATE public.items SET ${sql} WHERE id = $${values.length + 1} RETURNING *`, [...values, id]))
}

export async function deleteItem(id: string) {
  await exec(`DELETE FROM public.items WHERE id = $1`, [id])
  return true
}

export async function getDepartments() {
  return many<Tables<'departments'>>(`SELECT * FROM public.departments ORDER BY name ASC`)
}

export async function createDepartment(department: Inserts<'departments'>) {
  const id = nextId('DEP', 4)
  return one<Tables<'departments'>>(`INSERT INTO public.departments (id,name,head) VALUES ($1,$2,$3) RETURNING *`, [id, department.name, department.head ?? null])
}

export async function updateDepartment(id: string, updates: Updates<'departments'>) {
  const data = { ...updates, updated_at: new Date().toISOString() } as Row
  const { sql, values } = setClauses(data)
  return one<Tables<'departments'>>(`UPDATE public.departments SET ${sql} WHERE id = $${values.length + 1} RETURNING *`, [...values, id])
}

export async function deleteDepartment(id: string) {
  await exec(`DELETE FROM public.departments WHERE id = $1`, [id])
  return true
}

export async function getPurchases() {
  const rows = await many<Row>(
    `SELECT p.*, CASE WHEN s.id IS NULL THEN NULL ELSE jsonb_build_object('id',s.id,'company',s.company,'contact',s.contact,'phone',s.phone,'email',s.email,'address',s.address,'created_at',s.created_at,'updated_at',s.updated_at) END AS supplier
     FROM public.purchases p LEFT JOIN public.suppliers s ON s.id = p.supplier_id ORDER BY p.date DESC`,
  )
  return normalizeRows(rows)
}

export async function createPurchase(purchase: Inserts<'purchases'>) {
  const year = new Date().getFullYear()
  const id = nextId(`PO-${year}`, 4)
  const r = purchase as Record<string, unknown>
  return normalizeRow(await one<Row>(
    `INSERT INTO public.purchases (id,supplier_id,date,invoice,items_count,total,status) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [id, r.supplier_id ?? null, r.date ?? new Date().toISOString().slice(0,10), r.invoice ?? null, r.items_count ?? 0, r.total ?? 0, r.status ?? 'Pending'],
  ))
}

export async function updatePurchase(id: string, updates: Updates<'purchases'>) {
  const { sql, values } = setClauses(updates as Row)
  return normalizeRow(await one<Row>(`UPDATE public.purchases SET ${sql} WHERE id = $${values.length + 1} RETURNING *`, [...values, id]))
}
export async function getMaintenance() {
  const data = normalizeRows(await many<Row>(`SELECT * FROM public.maintenance ORDER BY date DESC`))
  return data.map((row) => {
    const raw = row as unknown as Record<string, unknown>
    if (raw.description && typeof raw.description === 'string' && !raw.brand && !raw.model && !raw.category) {
      const parts = raw.description.split(' | ')
      const meta: Record<string, string> = {}
      for (const part of parts) {
        const colonIdx = part.indexOf(': ')
        if (colonIdx !== -1) {
          meta[part.slice(0, colonIdx).trim()] = part.slice(colonIdx + 2).trim()
        }
      }
      return {
        ...row,
        brand: (raw.brand as string | null) ?? meta['Brand'] ?? null,
        model: (raw.model as string | null) ?? meta['Model'] ?? null,
        location: (raw.location as string | null) ?? meta['Location'] ?? null,
        serial_number: (raw.serial_number as string | null) ?? meta['Serial'] ?? null,
        category: (raw.category as string | null) ?? meta['Category'] ?? null,
        supplier_name: (raw.supplier_name as string | null) ?? meta['Supplier'] ?? null,
        department_name: (raw.department_name as string | null) ?? meta['Department'] ?? null,
        purchase_date: (raw.purchase_date as string | null) ?? meta['Purchase Date'] ?? null,
        remark: (raw.remark as string | null) ?? meta['Remark'] ?? (parts.length === 1 && !parts[0].includes(': ') ? parts[0] : null),
      }
    }
    return row
  })
}

export async function createMaintenance(record: Inserts<'maintenance'>) {
  const id = nextId('MNT', 5)
  const r = record as Record<string, unknown>
  try {
    return normalizeRow(await one<Row>(
      `INSERT INTO public.maintenance (id,item_name,brand,model,location,serial_number,category,status,cost,purchase_date,supplier_name,department_name,date,remark)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
      [id,r.item_name,r.brand ?? null,r.model ?? null,r.location ?? null,r.serial_number ?? null,r.category ?? null,r.status ?? 'Completed',r.cost ?? 0,r.purchase_date ?? null,r.supplier_name ?? null,r.department_name ?? null,r.date ?? new Date().toISOString().slice(0,10),r.remark ?? null],
    ))
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    if (msg.includes('"brand"') || msg.includes('schema cache')) {
      const details = [
        r.brand && `Brand: ${r.brand}`, r.model && `Model: ${r.model}`, r.location && `Location: ${r.location}`,
        r.serial_number && `Serial: ${r.serial_number}`, r.category && `Category: ${r.category}`,
        r.supplier_name && `Supplier: ${r.supplier_name}`, r.department_name && `Department: ${r.department_name}`,
        r.purchase_date && `Purchase Date: ${r.purchase_date}`, r.remark && `Remark: ${r.remark}`,
      ].filter(Boolean).join(' | ')
      return normalizeRow(await one<Row>(
        `INSERT INTO public.maintenance (id,item_name,date,cost,status,description) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [id,r.item_name,r.date ?? new Date().toISOString().slice(0,10),r.cost ?? 0,r.status ?? 'Completed',details || null],
      ))
    }
    throw error
  }
}

export async function updateMaintenance(id: string, updates: Updates<'maintenance'>) {
  const r = updates as Record<string, unknown>
  try {
    const data = { ...updates } as Row
    const { sql, values } = setClauses(data)
    return normalizeRow(await one<Row>(`UPDATE public.maintenance SET ${sql} WHERE id = $${values.length + 1} RETURNING *`, [...values, id]))
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    if (msg.includes('"brand"') || msg.includes('schema cache')) {
      const details = [
        r.brand && `Brand: ${r.brand}`, r.model && `Model: ${r.model}`, r.location && `Location: ${r.location}`,
        r.serial_number && `Serial: ${r.serial_number}`, r.category && `Category: ${r.category}`,
        r.supplier_name && `Supplier: ${r.supplier_name}`, r.department_name && `Department: ${r.department_name}`,
        r.purchase_date && `Purchase Date: ${r.purchase_date}`, r.remark && `Remark: ${r.remark}`,
      ].filter(Boolean).join(' | ')
      const fallback: Row = {}
      for (const k of ['item_name','date','cost','status']) if (r[k] !== undefined) fallback[k] = r[k]
      const hasExpanded = ['brand','model','location','serial_number','category','supplier_name','department_name','purchase_date','remark'].some((k) => r[k] !== undefined)
      if (hasExpanded) fallback.description = details || null
      const { sql, values } = setClauses(fallback)
      return normalizeRow(await one<Row>(`UPDATE public.maintenance SET ${sql} WHERE id = $${values.length + 1} RETURNING *`, [...values, id]))
    }
    throw error
  }
}

export async function deleteMaintenance(id: string) {
  await exec(`DELETE FROM public.maintenance WHERE id = $1`, [id])
  return true
}

export async function getCompanySettings() {
  const rows = await many<Tables<'company_settings'>>(`SELECT * FROM public.company_settings WHERE id = 1 LIMIT 1`)
  return rows[0] ?? null
}

export async function saveCompanySettings(settings: Updates<'company_settings'>) {
  const r = settings as Record<string, unknown>
  return one<Tables<'company_settings'>>(
    `INSERT INTO public.company_settings (id,name,address,phone,email,logo_path,login_subtitle,updated_at)
     VALUES (1,$1,$2,$3,$4,$5,$6, timezone('utc'::text, now()))
     ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name,address=EXCLUDED.address,phone=EXCLUDED.phone,email=EXCLUDED.email,logo_path=EXCLUDED.logo_path,login_subtitle=EXCLUDED.login_subtitle,updated_at=EXCLUDED.updated_at
     RETURNING *`,
    [r.name ?? '', r.address ?? null, r.phone ?? null, r.email ?? null, r.logo_path ?? null, r.login_subtitle ?? null],
  )
}

const LOGO_BUCKET = 'logos'
const LOGO_MAX_BYTES = 5 * 1024 * 1024
const LOGO_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
}

// Uploads to the public-read `logos` bucket on Neon Object Storage and returns the
// public URL, which is what company_settings.logo_path stores.
export async function uploadCompanyLogo(file: File): Promise<string> {
  const endpoint = process.env.AWS_ENDPOINT_URL_S3
  if (!endpoint || !process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) {
    throw new Error('Object storage is not configured (AWS_* variables are missing)')
  }
  const ext = LOGO_TYPES[file.type]
  if (!ext) throw new Error('Logo must be a PNG, JPEG, WebP or GIF image')
  if (file.size > LOGO_MAX_BYTES) throw new Error('Logo must be 5 MB or smaller')

  const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3')
  const s3 = new S3Client({ forcePathStyle: true }) // Neon needs path-style addressing
  // A new key per upload, so browsers never show a stale cached logo.
  const key = `company/${crypto.randomUUID()}.${ext}`
  await s3.send(
    new PutObjectCommand({
      Bucket: LOGO_BUCKET,
      Key: key,
      Body: new Uint8Array(await file.arrayBuffer()),
      ContentType: file.type,
      CacheControl: 'public, max-age=31536000, immutable',
    }),
  )
  return `${endpoint.replace(/\/+$/, '')}/${LOGO_BUCKET}/${key}`
}


export async function createRequest(request: Inserts<'requests'>) {
  const id = nextId('REQ', 5)
  const r = request as Record<string, unknown>
  return normalizeRow(await one<Row>(
    `INSERT INTO public.requests (id,dept,item_name,qty,date,requested_by,status) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [id,r.dept,r.item_name,r.qty,r.date ?? new Date().toISOString().slice(0,10),r.requested_by,r.status ?? 'Pending'],
  ))
}

export async function updateRequestStatus(id: string, status: string) {
  return normalizeRow(await one<Row>(`UPDATE public.requests SET status = $1 WHERE id = $2 RETURNING *`, [status, id]))
}

export async function loginUser(username: string, password: string): Promise<{ ok: boolean; display_name: string | null }> {
  const rows = await many<{ ok: boolean; display_name: string | null }>(`SELECT ok, display_name FROM public.login_user($1,$2)`, [username, password])
  const direct = rows[0] ?? { ok: false, display_name: null }
  if (direct.ok) return direct
  try {
    const users = await getLoginUsers()
    const lower = username.toLowerCase()
    const canonical = users.find((u) => u.username.toLowerCase() === lower)?.username ?? null
    if (canonical && canonical !== username) {
      const retry = await many<{ ok: boolean; display_name: string | null }>(`SELECT ok, display_name FROM public.login_user($1,$2)`, [canonical, password])
      return retry[0] ?? direct
    }
  } catch {}
  return direct
}

export type LoginUserRow = { username: string; display_name: string | null; created_at: string }

export async function getLoginUsers(): Promise<LoginUserRow[]> {
  return many<LoginUserRow>(`SELECT username, display_name, created_at FROM public.list_login_users()`)
}

export async function createLoginUser(username: string, password: string, displayName?: string): Promise<boolean> {
  const normalized = username.trim().toLowerCase()
  const existing = await getLoginUsers()
  if (existing.some((u) => u.username.toLowerCase() === normalized)) return false
  const rows = await many<{ create_login_user: boolean }>(`SELECT public.create_login_user($1,$2,$3) AS create_login_user`, [normalized, password, displayName?.trim() || null])
  return rows[0]?.create_login_user ?? false
}

export async function deleteLoginUser(username: string): Promise<boolean> {
  const rows = await many<{ delete_login_user: boolean }>(`SELECT public.delete_login_user($1) AS delete_login_user`, [username])
  return rows[0]?.delete_login_user ?? false
}
