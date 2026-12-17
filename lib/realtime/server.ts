import { createRealtime, rawSql } from '@neon/realtime/server'

export type DemoMessage = {
  id: number
  body: string
  created_at: string
}

function dbNameFromEnv(): string {
  const raw = process.env.DATABASE_URL
  if (!raw) throw new Error('DATABASE_URL is not set')
  const url = new URL(raw)
  const name = url.pathname.replace(/^\//, '')
  return name || 'neondb'
}

let _realtime: ReturnType<typeof createRealtime> | null = null

export function getRealtime() {
  if (_realtime) return _realtime
  const secret = process.env.NEON_REALTIME_SECRET
  if (!secret) throw new Error('NEON_REALTIME_SECRET is not set')
  _realtime = createRealtime({
    secret,
    db: dbNameFromEnv(),
  })
  return _realtime
}

export function demoMessagesQuery() {
  return rawSql<DemoMessage>(
    `SELECT id, body, created_at
     FROM realtime_demo_messages
     ORDER BY id DESC
     LIMIT 50`,
    [],
  )
}
