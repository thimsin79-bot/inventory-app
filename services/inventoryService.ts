'use server'

// Server actions: runs only on the server so DATABASE_URL never reaches the browser.
// Every export of this file must be an async function (a 'use server' rule); shared helpers live
// in ./db.ts. Layout: items, categories, suppliers, departments, purchases, requests,
// maintenance, company settings (+ logo), login users.
import type { Inserts, Tables, Updates } from '@/types/database.types'
import { exec, joinedJson, likePattern, many, nextId, one, setClauses, todayIso, type Row } from './db'

// ---------------------------------------------------------------------------
// Shared SQL fragments
// ---------------------------------------------------------------------------

const CATEGORY_JSON = joinedJson('c', ['id', 'name', 'description', 'created_at', 'updated_at'])
const WAREHOUSE_JSON = joinedJson('w', ['id', 'name', 'location', 'manager', 'capacity', 'created_at', 'updated_at'])
const SUPPLIER_JSON = joinedJson('s', ['id', 'company', 'contact', 'phone', 'email', 'address', 'created_at', 'updated_at'])

const touch = <T extends object>(updates: T): Row => ({ ...updates, updated_at: new Date().toISOString() })

// ---------------------------------------------------------------------------
// Duplicate protection
//
// Serial numbers and category / supplier / department names must be unique (ignoring case and
// surrounding spaces). The screens call the find/is… actions first to show a friendly message
// (errors thrown from a server action are masked in production); the create/update functions
// enforce the same rule, so a duplicate can never be saved even if a screen skips the check.
// ---------------------------------------------------------------------------

type NameKind = 'category' | 'supplier' | 'department'

const NAME_TABLES: Record<NameKind, { table: string; column: string }> = {
  category: { table: 'categories', column: 'name' },
  supplier: { table: 'suppliers', column: 'company' },
  department: { table: 'departments', column: 'name' },
}

export type DuplicateItem = { barcode: string; name: string }

/** The other item that already uses this serial number, or null when it is free. */
export async function findDuplicateSerial(serial: string, excludeId?: string): Promise<DuplicateItem | null> {
  const value = serial.trim()
  if (!value) return null
  const rows = await many<DuplicateItem>(
    `SELECT barcode, name FROM public.items
     WHERE upper(trim(serial_number)) = upper($1) AND ($2::text IS NULL OR id::text <> $2) LIMIT 1`,
    [value, excludeId ?? null],
  )
  return rows[0] ?? null
}

/** True when another category / supplier / department already has this name. */
export async function isNameTaken(kind: NameKind, name: string, excludeId?: string): Promise<boolean> {
  const value = name.trim()
  if (!value) return false
  const { table, column } = NAME_TABLES[kind]
  const rows = await many<Row>(
    `SELECT 1 AS taken FROM public.${table}
     WHERE lower(trim(${column})) = lower($1) AND ($2::text IS NULL OR id <> $2) LIMIT 1`,
    [value, excludeId ?? null],
  )
  return rows.length > 0
}

async function assertNameFree(kind: NameKind, name: string | null | undefined, excludeId?: string) {
  if (name && (await isNameTaken(kind, name, excludeId))) throw new Error(`A ${kind} named "${name.trim()}" already exists.`)
}

async function assertSerialFree(serial: string | null | undefined, excludeId?: string) {
  const dup = serial ? await findDuplicateSerial(serial, excludeId) : null
  if (dup) throw new Error(`Serial number ${serial?.trim()} is already used by ${dup.name} (${dup.barcode}).`)
}

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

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
  const bind = (value: unknown) => `$${params.push(value)}`

  if (options?.categoryId && options.categoryId !== 'all') where.push(`i.category_id = ${bind(options.categoryId)}`)
  if (options?.search?.trim()) {
    const p = bind(likePattern(options.search.trim()))
    const columns = ['name', 'barcode', 'brand', 'model', 'serial_number', 'location', 'department_location']
    where.push(`(${columns.map((c) => `i.${c} ILIKE ${p}`).join(' OR ')})`)
  }
  if (options?.purchaseDate) where.push(`i.purchase_date = ${bind(options.purchaseDate)}`)

  return many<InventoryItem>(
    `SELECT i.*, ${CATEGORY_JSON} AS category, ${WAREHOUSE_JSON} AS warehouse, ${SUPPLIER_JSON} AS supplier
     FROM public.items i
     LEFT JOIN public.categories c ON c.id = i.category_id
     LEFT JOIN public.warehouses w ON w.id = i.warehouse_id
     LEFT JOIN public.suppliers s ON s.id = i.supplier_id
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY i.name ASC`,
    params,
  )
}

/** Next free ICT code (SCH000123 style). */
export async function nextBarcode(): Promise<string> {
  const rows = await many<{ barcode: string }>(
    `SELECT barcode FROM public.items WHERE barcode LIKE 'SCH%' ORDER BY barcode DESC LIMIT 1`,
  )
  const highest = Number.parseInt((rows[0]?.barcode ?? '').slice(3), 10)
  return `SCH${String(Number.isNaN(highest) ? 1 : highest + 1).padStart(6, '0')}`
}

export async function createItem(item: Inserts<'items'>) {
  await assertSerialFree(item.serial_number)
  return one<Row>(
    `INSERT INTO public.items (barcode,name,category_id,brand,model,description,serial_number,unit,cost,price,min_qty,qty,warehouse_id,supplier_id,department_location,location,purchase_date,remark,status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING *`,
    [
      item.barcode, item.name, item.category_id ?? null, item.brand ?? null, item.model ?? null,
      item.description ?? null, item.serial_number ?? null, item.unit ?? 'Pc', item.cost ?? 0,
      item.price ?? 0, item.min_qty ?? 0, item.qty ?? 0, item.warehouse_id ?? null,
      item.supplier_id ?? null, item.department_location ?? null, item.location ?? null,
      item.purchase_date ?? null, item.remark ?? null, item.status ?? 'Active',
    ],
  )
}

export async function updateItem(id: string, updates: Updates<'items'>) {
  if (updates.serial_number !== undefined) await assertSerialFree(updates.serial_number, id)
  const { sql, values } = setClauses(touch(updates))
  return one<Row>(`UPDATE public.items SET ${sql} WHERE id = $${values.length + 1} RETURNING *`, [...values, id])
}

/**
 * Add `delta` (negative to remove) to an item's quantity in one atomic statement, so two people
 * changing stock at the same moment never overwrite each other. Returns null, and changes
 * nothing, when the item is gone or there is not enough stock.
 */
export async function adjustItemQty(id: string, delta: number, minQty?: number) {
  const rows = await many<Row>(
    `UPDATE public.items
     SET qty = qty + $1, min_qty = COALESCE($3, min_qty), updated_at = now()
     WHERE id = $2 AND qty + $1 >= 0 RETURNING *`,
    [delta, id, minQty ?? null],
  )
  return rows[0] ?? null
}

export async function deleteItem(id: string) {
  await exec(`DELETE FROM public.items WHERE id = $1`, [id])
  return true
}

// ---------------------------------------------------------------------------
// Categories, suppliers, departments (reference data)
// ---------------------------------------------------------------------------

export async function getCategories() {
  return many<Tables<'categories'>>(`SELECT * FROM public.categories ORDER BY name ASC`)
}

export async function createCategory(category: Inserts<'categories'>) {
  await assertNameFree('category', category.name)
  return one<Tables<'categories'>>(
    `INSERT INTO public.categories (id, name, description) VALUES ($1,$2,$3) RETURNING *`,
    [nextId('CAT', 4), category.name, category.description ?? null],
  )
}

export async function updateCategory(id: string, updates: Updates<'categories'>) {
  await assertNameFree('category', updates.name, id)
  const { sql, values } = setClauses(touch(updates))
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
  await assertNameFree('supplier', supplier.company)
  return one<Tables<'suppliers'>>(
    `INSERT INTO public.suppliers (id, company, contact, phone, email, address) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [nextId('SUP', 4), supplier.company, supplier.contact ?? null, supplier.phone ?? null, supplier.email ?? null, supplier.address ?? null],
  )
}

export async function updateSupplier(id: string, updates: Updates<'suppliers'>) {
  await assertNameFree('supplier', updates.company, id)
  const { sql, values } = setClauses(touch(updates))
  return one<Tables<'suppliers'>>(`UPDATE public.suppliers SET ${sql} WHERE id = $${values.length + 1} RETURNING *`, [...values, id])
}

export async function deleteSupplier(id: string) {
  await exec(`DELETE FROM public.suppliers WHERE id = $1`, [id])
  return true
}

export async function getDepartments() {
  return many<Tables<'departments'>>(`SELECT * FROM public.departments ORDER BY name ASC`)
}

export async function createDepartment(department: Inserts<'departments'>) {
  await assertNameFree('department', department.name)
  return one<Tables<'departments'>>(
    `INSERT INTO public.departments (id,name,head) VALUES ($1,$2,$3) RETURNING *`,
    [nextId('DEP', 4), department.name, department.head ?? null],
  )
}

export async function updateDepartment(id: string, updates: Updates<'departments'>) {
  await assertNameFree('department', updates.name, id)
  const { sql, values } = setClauses(touch(updates))
  return one<Tables<'departments'>>(`UPDATE public.departments SET ${sql} WHERE id = $${values.length + 1} RETURNING *`, [...values, id])
}

export async function deleteDepartment(id: string) {
  await exec(`DELETE FROM public.departments WHERE id = $1`, [id])
  return true
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export type DashboardItem = Pick<
  Tables<'items'>,
  'id' | 'name' | 'barcode' | 'unit' | 'qty' | 'min_qty' | 'cost' | 'price' | 'status'
> & { category: string | null }

export type DashboardRequest = Pick<
  Tables<'requests'>,
  'id' | 'dept' | 'item_name' | 'qty' | 'date' | 'requested_by' | 'status'
>

export type DashboardPurchase = Pick<Tables<'purchases'>, 'id' | 'date' | 'invoice' | 'total' | 'status'> & {
  supplier: { company: string } | null
}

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
    items: items as unknown as DashboardItem[],
    requests: requests as unknown as DashboardRequest[],
    purchases: purchases as unknown as DashboardPurchase[],
  }
}

// ---------------------------------------------------------------------------
// Purchases and requests
// ---------------------------------------------------------------------------

export async function getPurchases() {
  return many<Row>(
    `SELECT p.*, ${SUPPLIER_JSON} AS supplier
     FROM public.purchases p LEFT JOIN public.suppliers s ON s.id = p.supplier_id ORDER BY p.date DESC`,
  )
}

export async function createPurchase(purchase: Inserts<'purchases'>) {
  const date = purchase.date ?? todayIso()
  return one<Row>(
    `INSERT INTO public.purchases (id,supplier_id,date,invoice,items_count,total,status) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [nextId(`PO-${date.slice(0, 4)}`, 4), purchase.supplier_id ?? null, date, purchase.invoice ?? null, purchase.items_count ?? 0, purchase.total ?? 0, purchase.status ?? 'Pending'],
  )
}

export async function updatePurchase(id: string, updates: Updates<'purchases'>) {
  const { sql, values } = setClauses(updates)
  return one<Row>(`UPDATE public.purchases SET ${sql} WHERE id = $${values.length + 1} RETURNING *`, [...values, id])
}

export async function getRequests() {
  return many<Tables<'requests'>>(`SELECT * FROM public.requests ORDER BY date DESC`)
}

export async function createRequest(request: Inserts<'requests'>) {
  return one<Row>(
    `INSERT INTO public.requests (id,dept,item_name,qty,date,requested_by,status) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [nextId('REQ', 5), request.dept, request.item_name, request.qty, request.date ?? todayIso(), request.requested_by, request.status ?? 'Pending'],
  )
}

export async function updateRequestStatus(id: string, status: string) {
  return one<Row>(`UPDATE public.requests SET status = $1 WHERE id = $2 RETURNING *`, [status, id])
}

// ---------------------------------------------------------------------------
// Maintenance
// ---------------------------------------------------------------------------

export async function getMaintenance() {
  return many<Tables<'maintenance'>>(`SELECT * FROM public.maintenance ORDER BY date DESC`)
}

export async function createMaintenance(record: Inserts<'maintenance'>) {
  return one<Row>(
    `INSERT INTO public.maintenance (id,item_name,brand,model,location,serial_number,category,status,cost,purchase_date,supplier_name,department_name,date,remark)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
    [
      nextId('MNT', 5), record.item_name, record.brand ?? null, record.model ?? null, record.location ?? null,
      record.serial_number ?? null, record.category ?? null, record.status ?? 'Completed', record.cost ?? 0,
      record.purchase_date ?? null, record.supplier_name ?? null, record.department_name ?? null,
      record.date ?? todayIso(), record.remark ?? null,
    ],
  )
}

export async function updateMaintenance(id: string, updates: Updates<'maintenance'>) {
  const { sql, values } = setClauses(updates)
  return one<Row>(`UPDATE public.maintenance SET ${sql} WHERE id = $${values.length + 1} RETURNING *`, [...values, id])
}

export async function deleteMaintenance(id: string) {
  await exec(`DELETE FROM public.maintenance WHERE id = $1`, [id])
  return true
}

// ---------------------------------------------------------------------------
// Company settings and logo
// ---------------------------------------------------------------------------

export async function getCompanySettings() {
  const rows = await many<Tables<'company_settings'>>(`SELECT * FROM public.company_settings WHERE id = 1 LIMIT 1`)
  return rows[0] ?? null
}

export async function saveCompanySettings(settings: Updates<'company_settings'>) {
  return one<Tables<'company_settings'>>(
    `INSERT INTO public.company_settings (id,name,address,phone,email,logo_path,login_subtitle,updated_at)
     VALUES (1,$1,$2,$3,$4,$5,$6, timezone('utc'::text, now()))
     ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name,address=EXCLUDED.address,phone=EXCLUDED.phone,email=EXCLUDED.email,logo_path=EXCLUDED.logo_path,login_subtitle=EXCLUDED.login_subtitle,updated_at=EXCLUDED.updated_at
     RETURNING *`,
    [settings.name ?? '', settings.address ?? null, settings.phone ?? null, settings.email ?? null, settings.logo_path ?? null, settings.login_subtitle ?? null],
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

// ---------------------------------------------------------------------------
// Sign-in accounts (app_users). Password hashes never leave the database.
// ---------------------------------------------------------------------------

type LoginResult = { ok: boolean; display_name: string | null }

export type LoginUserRow = { username: string; display_name: string | null; created_at: string }

const callLogin = async (username: string, password: string): Promise<LoginResult> =>
  (await many<LoginResult>(`SELECT ok, display_name FROM public.login_user($1,$2)`, [username, password]))[0] ?? {
    ok: false,
    display_name: null,
  }

export async function loginUser(username: string, password: string): Promise<LoginResult> {
  const direct = await callLogin(username, password)
  if (direct.ok) return direct
  // Usernames are stored lower-case; retry with the stored spelling when only the case differs.
  const users = await getLoginUsers().catch(() => [])
  const stored = users.find((u) => u.username.toLowerCase() === username.toLowerCase())?.username
  return stored && stored !== username ? callLogin(stored, password) : direct
}

export async function getLoginUsers(): Promise<LoginUserRow[]> {
  return many<LoginUserRow>(`SELECT username, display_name, created_at FROM public.list_login_users()`)
}

/** Returns false when the username is already taken. */
export async function createLoginUser(username: string, password: string, displayName?: string): Promise<boolean> {
  const normalized = username.trim().toLowerCase()
  const existing = await getLoginUsers()
  if (existing.some((u) => u.username.toLowerCase() === normalized)) return false
  const rows = await many<{ created: boolean }>(`SELECT public.create_login_user($1,$2,$3) AS created`, [
    normalized,
    password,
    displayName?.trim() || null,
  ])
  return rows[0]?.created ?? false
}

export async function deleteLoginUser(username: string): Promise<boolean> {
  const rows = await many<{ deleted: boolean }>(`SELECT public.delete_login_user($1) AS deleted`, [username])
  return rows[0]?.deleted ?? false
}
