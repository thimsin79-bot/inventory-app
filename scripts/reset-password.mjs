// Reset (or create) a sign-in account's password in the app_users table.
//
//   PowerShell:  $env:NEW_PASSWORD = 'your-new-password'; node scripts/reset-password.mjs admin
//   bash:        NEW_PASSWORD='your-new-password' node scripts/reset-password.mjs admin
//
// The password is read from the NEW_PASSWORD environment variable, never from
// the command line, so it does not end up in shell history or chat.
// DATABASE_URL comes from the environment or .env.local. Hashing is done by
// Postgres (pgcrypto bcrypt), the same way public.create_login_user does it.
import { readFileSync } from 'node:fs'
import { neon } from '@neondatabase/serverless'

function readEnv(name) {
  if (process.env[name]) return process.env[name]
  try {
    const m = readFileSync('.env.local', 'utf8').match(new RegExp(`^${name}=(.*)$`, 'm'))
    return m ? m[1].trim().replace(/^['"]|['"]$/g, '') : undefined
  } catch {
    return undefined
  }
}

const username = (process.argv[2] ?? '').trim().toLowerCase()
const password = process.env.NEW_PASSWORD ?? ''
const url = readEnv('DATABASE_URL')

if (!username) {
  console.error('Usage: node scripts/reset-password.mjs <username>   (set NEW_PASSWORD first)')
  process.exit(1)
}
if (password.length < 8) {
  console.error('Set NEW_PASSWORD to a password of at least 8 characters.')
  process.exit(1)
}
if (!url) {
  console.error('DATABASE_URL is not set (environment or .env.local).')
  process.exit(1)
}

const sql = neon(url)
const updated = await sql.query(
  `UPDATE public.app_users SET password_hash = crypt($2, gen_salt('bf', 10)) WHERE username = $1 RETURNING username`,
  [username, password],
)
if (updated.length === 0) {
  console.error(`No account named "${username}". Nothing changed.`)
  process.exit(1)
}
const check = await sql.query(`SELECT ok FROM public.login_user($1, $2)`, [username, password])
console.log(check[0]?.ok ? `Password for "${username}" updated and verified.` : 'Updated, but verification failed.')
