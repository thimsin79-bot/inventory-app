import { neon } from '@neondatabase/serverless'

/**
 * The one Neon client for the whole app (server-side only): used by services/db.ts for every
 * query and by the /api/neon-test health check. It reads DATABASE_URL on each call so the
 * environment is always fresh.
 */
export function getDb() {
  const databaseUrl = process.env.DATABASE_URL

  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not configured. Add your Neon connection string to .env.local.')
  }

  return neon(databaseUrl)
}
