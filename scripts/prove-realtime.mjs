import fs from 'node:fs'
import { neon } from '@neondatabase/serverless'
import { createRealtime, rawSql } from '@neon/realtime/server'

function readEnv(name) {
  const env = fs.readFileSync('.env.local', 'utf8')
  const m = env.match(new RegExp(`^${name}=(.+)$`, 'm'))
  const value = m?.[1]?.trim()?.replace(/^["']|["']$/g, '')
  if (!value) throw new Error(`${name} is missing`)
  return value
}

function sanitizeDbUrl(raw) {
  const u = new URL(raw)
  u.searchParams.delete('channel_binding')
  return u.toString()
}

const databaseUrl = sanitizeDbUrl(readEnv('DATABASE_URL'))
const realtimeUrl = readEnv('NEON_REALTIME_URL')
const realtimeSecret = readEnv('NEON_REALTIME_SECRET')
const dbName = new URL(databaseUrl).pathname.replace(/^\//, '') || 'neondb'

const sql = neon(databaseUrl)
const realtime = createRealtime({
  secret: realtimeSecret,
  url: realtimeUrl,
  db: dbName,
})

const query = rawSql(
  `SELECT id, body, created_at
   FROM realtime_demo_messages
   ORDER BY id DESC
   LIMIT 50`,
  [],
)

const marker = `realtime-proof-${Date.now()}`

let subscription
try {
  subscription = await realtime.subscribe(query)
  console.log('subscribed, initial state:', JSON.stringify(subscription.getState?.()))
  console.log('initial snapshot:', JSON.stringify(subscription.getSnapshot?.()))

  subscription.onStateChange?.((state) => {
    console.log('state:', JSON.stringify(state))
    console.log('snapshot:', JSON.stringify(subscription.getSnapshot?.()))
  })

  subscription.onChange((snapshot) => {
    const rows = snapshot.rows ?? []
    console.log('change: rows=', rows.length, 'status=', snapshot.status, 'error=', JSON.stringify(snapshot.error ?? null))
  })

  await new Promise((r) => setTimeout(r, 3000))
  console.log('state after wait:', JSON.stringify(subscription.getState?.()))

  const inserted = await sql`
    INSERT INTO realtime_demo_messages (body)
    VALUES (${marker})
    RETURNING id, pg_current_xact_id()::text AS txid
  `
  const txid = inserted[0].txid
  console.log(`inserted row id=${inserted[0].id} txid=${txid}`)

  const row = await subscription.awaitRows((rows) => rows.some((r) => r.body === marker), 15000)
  const hit = row.find((r) => r.body === marker)
  console.log('subscriber received row:')
  console.log(JSON.stringify({ id: hit?.id, body: hit?.body }, null, 2))
} finally {
  if (subscription) subscription.unsubscribe()
  realtime.close()
}
