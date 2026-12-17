import { NextResponse } from 'next/server'
import { neon } from '@neondatabase/serverless'
import { demoMessagesQuery, getRealtime } from '@/lib/realtime/server'

function getSql() {
  const raw = process.env.DATABASE_URL
  if (!raw) throw new Error('DATABASE_URL is not set')
  const url = new URL(raw)
  url.searchParams.delete('channel_binding')
  return neon(url.toString())
}

export async function GET() {
  try {
    const sealed = await getRealtime().seal({ query: demoMessagesQuery() })
    return NextResponse.json(sealed)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { body?: string }
    const text = (body.body ?? '').trim()
    if (!text) {
      return NextResponse.json({ error: 'body is required' }, { status: 400 })
    }

    const sql = getSql()
    const rows = await sql`
      INSERT INTO realtime_demo_messages (body)
      VALUES (${text})
      RETURNING id, pg_current_xact_id()::text AS txid
    `
    const row = rows[0] as { id: number; txid: string }
    return NextResponse.json({ kind: 'committed', txid: row.txid, id: row.id })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
