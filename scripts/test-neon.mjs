import { readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { neon } from '@neondatabase/serverless'

const __dirname = dirname(fileURLToPath(import.meta.url))
const rootDir = join(__dirname, '..')
const envPath = join(rootDir, '.env.local')

function loadEnv() {
  if (!existsSync(envPath)) return {}
  const content = readFileSync(envPath, 'utf8')
  const env = {}
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/)
    if (match) {
      env[match[1]] = match[2].replace(/^['"]|['"]$/g, '').trim()
    }
  }
  return env
}

const env = loadEnv()
const databaseUrl = process.env.DATABASE_URL || env.DATABASE_URL

console.log('--- Testing Neon Database Connection ---')

if (!databaseUrl) {
  console.error('\x1b[31m[FAIL]\x1b[0m DATABASE_URL is not set in .env.local')
  console.log('Please get your Neon connection string from https://console.neon.tech and add:')
  console.log('DATABASE_URL=postgresql://user:password@ep-xyz.us-east-2.aws.neon.tech/neondb?sslmode=require')
  process.exit(1)
}

// Mask password for display
const masked = databaseUrl.replace(/:([^:@]+)@/, ':****@')
console.log(`Connecting to: \x1b[36m${masked}\x1b[0m`)

try {
  const sql = neon(databaseUrl)
  const [res] = await sql`SELECT NOW() as current_time, version() as pg_version;`
  console.log('\x1b[32m[PASS]\x1b[0m Connection successful!')
  console.log(`Server Time: ${res.current_time}`)
  console.log(`PostgreSQL:  ${res.pg_version.split(',')[0]}`)

  // Check tables
  const tables = await sql`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
    ORDER BY table_name;
  `
  console.log(`\nFound ${tables.length} tables in schema 'public':`)
  if (tables.length > 0) {
    console.log(tables.map((t) => ` - ${t.table_name}`).join('\n'))
  } else {
    console.log('\x1b[33m[NOTE]\x1b[0m No tables found yet. Please run neon/schema.sql in your Neon SQL Editor.')
  }
  console.log('\n\x1b[32mNeon database is ready for use!\x1b[0m')
} catch (err) {
  console.error('\x1b[31m[ERROR]\x1b[0m Failed to connect to Neon:')
  console.error(err.message || err)
  process.exit(1)
}

