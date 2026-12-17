'use client'

import { useCallback, useState } from 'react'
import { createRealtimeClient, type SealedLiveQuery } from '@neon/realtime/client'
import { RealtimeProvider, useLiveQuery } from '@neon/realtime-react'
import { Button, Card, Input, Notice, PageHeader } from '@/components/ui'
import type { DemoMessage } from '@/lib/realtime/server'

async function fetchSealedMessages(): Promise<SealedLiveQuery<DemoMessage>> {
  const res = await fetch('/api/realtime-demo/messages', { cache: 'no-store' })
  if (!res.ok) throw new Error('Failed to fetch sealed query')
  return (await res.json()) as SealedLiveQuery<DemoMessage>
}

function MessagesDemo() {
  const [sealedQuery, setSealedQuery] = useState<SealedLiveQuery<DemoMessage> | null>(null)
  const [connectError, setConnectError] = useState<string | null>(null)
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const refreshQuery = useCallback(() => fetchSealedMessages(), [])

  const connect = useCallback(async () => {
    setConnectError(null)
    try {
      const sealed = await fetchSealedMessages()
      setSealedQuery(sealed)
    } catch (error) {
      setConnectError(error instanceof Error ? error.message : 'Failed to connect')
    }
  }, [])

  if (!sealedQuery) {
    return (
      <Card className="p-4 space-y-3">
        <p className="text-sm text-zinc-600 dark:text-zinc-300">
          Connect to subscribe to the <code className="font-mono">realtime_demo_messages</code> table.
        </p>
        {connectError && <Notice tone="bad">{connectError}</Notice>}
        <Button type="button" variant="primary" onClick={connect}>
          Connect live query
        </Button>
      </Card>
    )
  }

  return <LiveMessages sealedQuery={sealedQuery} refreshQuery={refreshQuery} body={body} setBody={setBody} sending={sending} setSending={setSending} notice={notice} setNotice={setNotice} />
}

function LiveMessages({
  sealedQuery,
  refreshQuery,
  body,
  setBody,
  sending,
  setSending,
  notice,
  setNotice,
}: {
  sealedQuery: SealedLiveQuery<DemoMessage>
  refreshQuery: () => Promise<SealedLiveQuery<DemoMessage>>
  body: string
  setBody: (v: string) => void
  sending: boolean
  setSending: (v: boolean) => void
  notice: string | null
  setNotice: (v: string | null) => void
}) {
  const { data, status, error, utils } = useLiveQuery(sealedQuery, { refreshQuery })

  async function send() {
    const text = body.trim()
    if (!text) return
    setSending(true)
    setNotice(null)
    try {
      const res = await fetch('/api/realtime-demo/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: text }),
      })
      const json = (await res.json()) as { kind?: string; txid?: string; error?: string }
      if (!res.ok) throw new Error(json.error || 'Insert failed')
      if (json.kind === 'committed' && json.txid) {
        await utils.awaitTxId(json.txid, 10_000)
      }
      setBody('')
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Send failed')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">Live messages</p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Status: <span className="font-mono">{status}</span>
              {error ? ` — ${error.message}` : ''}
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <Input
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Type a message..."
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void send()
              }
            }}
          />
          <Button type="button" variant="primary" onClick={() => void send()} disabled={sending}>
            {sending ? 'Sending...' : 'Send'}
          </Button>
        </div>
        {notice && <Notice tone="bad">{notice}</Notice>}
      </Card>

      <Card className="p-4">
        <p className="mb-3 text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          Rows ({data?.length ?? 0})
        </p>
        {data === undefined ? (
          <p className="text-sm text-zinc-500">Loading…</p>
        ) : data.length === 0 ? (
          <p className="text-sm text-zinc-500">No rows yet. Insert one to see it arrive live.</p>
        ) : (
          <ul className="space-y-2">
            {data.map((row) => (
              <li key={row.id} className="rounded-md border border-zinc-200 px-3 py-2 text-sm dark:border-zinc-800">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium text-zinc-900 dark:text-zinc-100">{row.body}</span>
                  <span className="font-mono text-xs text-zinc-500">#{row.id}</span>
                </div>
                <p className="mt-1 text-xs text-zinc-500">{String(row.created_at)}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

export default function RealtimeDemoPage() {
  const [client] = useState(() => {
    const url = process.env.NEXT_PUBLIC_NEON_REALTIME_URL
    if (!url) return null
    return createRealtimeClient({ url })
  })

  if (!client) {
    return (
      <>
        <PageHeader
          title="Realtime Demo"
          description="Live query over realtime_demo_messages (Neon Realtime)."
        />
        <Notice tone="bad">NEXT_PUBLIC_NEON_REALTIME_URL is not set.</Notice>
      </>
    )
  }

  return (
    <RealtimeProvider client={client}>
      <PageHeader
        title="Realtime Demo"
        description="Live query over realtime_demo_messages (Neon Realtime)."
      />
      <MessagesDemo />
    </RealtimeProvider>
  )
}
