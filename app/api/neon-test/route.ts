import { NextResponse } from 'next/server'
import { getDb } from '@/lib/db'

export const dynamic = 'force-dynamic'

// Public health check. In production it answers only { status, connected } so it cannot be used to
// map the database (no table names, version, server time or error text). Full diagnostics are
// returned only by the local dev server; failures are logged server-side (Vercel logs).
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET() {
  const detailed = process.env.NODE_ENV !== 'production'

  if (!process.env.DATABASE_URL) {
    console.error('[neon-test] DATABASE_URL is not set')
    return NextResponse.json(
      {
        status: 'unconfigured',
        connected: false,
        ...(detailed && { message: 'DATABASE_URL is not set in .env.local.' }),
      },
      { status: 503, headers: NO_STORE }
    )
  }

  try {
    const sql = getDb()
    const [info] = await sql`SELECT NOW() as server_time, version() as pg_version;`

    if (!detailed) {
      return NextResponse.json({ status: 'ready', connected: true }, { headers: NO_STORE })
    }

    const tables = await sql`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      ORDER BY table_name;
    `
    const tableNames = tables.map((t) => String(t.table_name))

    return NextResponse.json(
      {
        status: 'ready',
        connected: true,
        serverTime: info.server_time,
        pgVersion: info.pg_version?.split(',')[0],
        tablesCount: tableNames.length,
        tables: tableNames,
      },
      { headers: NO_STORE }
    )
  } catch (err: unknown) {
    console.error('[neon-test] connection failed:', err instanceof Error ? err.message : err)
    return NextResponse.json(
      {
        status: 'connection_error',
        connected: false,
        ...(detailed && { error: err instanceof Error ? err.message : String(err) }),
      },
      { status: 503, headers: NO_STORE }
    )
  }
}
