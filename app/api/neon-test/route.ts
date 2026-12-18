import { NextResponse } from 'next/server'
import { getDb } from '@/lib/db'

export async function GET() {
  const databaseUrl = process.env.DATABASE_URL

  if (!databaseUrl) {
    return NextResponse.json(
      {
        status: 'unconfigured',
        connected: false,
        message: 'DATABASE_URL is not set in environment variables.',
        instruction:
          'Add DATABASE_URL=postgresql://user:password@ep-xyz.us-east-2.aws.neon.tech/neondb?sslmode=require in .env.local, then restart dev server.',
      },
      { status: 200 }
    )
  }

  try {
    const sql = getDb()
    const [info] = await sql`SELECT NOW() as server_time, version() as pg_version;`

    const tables = await sql`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      ORDER BY table_name;
    `

    const tableNames = tables.map((t) => String(t.table_name))

    return NextResponse.json({
      status: 'ready',
      connected: true,
      message: 'Successfully connected to Neon PostgreSQL database!',
      serverTime: info.server_time,
      pgVersion: info.pg_version?.split(',')[0],
      tablesCount: tableNames.length,
      tables: tableNames,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    return NextResponse.json(
      {
        status: 'connection_error',
        connected: false,
        error: message,
      },
      { status: 200 }
    )
  }
}

