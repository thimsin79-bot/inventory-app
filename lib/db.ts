import { neon } from '@neondatabase/serverless'

/**
 * Neon Serverless PostgreSQL Client.
 *
 * Runs over HTTP / WebSocket pooler with instant auto-scaling and zero TCP connection overhead.
 * Designed for Next.js App Router Server Components, Server Actions, and Route Handlers.
 */
export function getDb() {
  const databaseUrl = process.env.DATABASE_URL

  if (!databaseUrl) {
    throw new Error(
      'DATABASE_URL is not defined. Please add your Neon connection string to .env.local (e.g. postgresql://user:password@ep-xyz.us-east-2.aws.neon.tech/neondb?sslmode=require)'
    )
  }

  return neon(databaseUrl)
}

/**
 * Shorthand tagged template sql client.
 * Calls getDb() on invocation so runtime environment variables are always fresh.
 */
export const sql = ((strings: TemplateStringsArray, ...values: unknown[]) => {
  const db = getDb()
  return db(strings, ...values)
}) as ReturnType<typeof neon>

