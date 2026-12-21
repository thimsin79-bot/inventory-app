# inventory-app

School inventory management system (Cambodia) built with Next.js 16 (App Router), React 19,
Tailwind CSS v4 and **Neon Postgres**. Production: <https://inventory-app-thimsin.vercel.app/>

It is a single-page app: all 14 screens render on `/` and the current screen is the URL hash
(`/#inventory`). All data access is one `'use server'` module,
`services/inventoryService.ts`, which queries Neon with `DATABASE_URL`.

`CLAUDE.md` is the detailed project guide (architecture, folder layout, conventions, open issues).
Read it before changing anything.

## Requirements

- Node.js 20.9 or newer (Node 24 is what this project is developed on)
- A Neon project with `neon/schema.sql` applied

## Getting started

```bash
npm install
cp .env.example .env.local   # then fill in DATABASE_URL
npm run dev                  # http://localhost:3000
```

Set up a new database by running `neon/schema.sql`, then `neon/seed.sql` for sample data, in the
Neon SQL Editor or with `psql`. Both files are safe to re-run.

## Environment variables

`.env.local` is gitignored. Vercel does not read it, so every variable must also be set in the
Vercel project (Production and Preview).

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | Neon connection string. Server-only: never prefix it `NEXT_PUBLIC_`. |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION` | for logo upload | Neon Object Storage (S3-compatible). Created with `neon config apply`. |

The `NEXT_PUBLIC_SUPABASE_*` entries in `.env.example` are legacy; the app does not read them.

> `neon config apply` and `neon env pull` rewrite `.env.local` and reset `DATABASE_URL` to the
> default `neondb` database. The app's data lives in `ictinventory`; set the path back afterwards.

## Sign-in and access control

`/login` checks a username and password against the `app_users` table. It is a **UX gate, not
security**: success only sets a flag in the browser's `localStorage`, and the data is reachable
through the server actions regardless. There are no roles, no sessions and no per-user attribution.
Do not put anything private on the login page.

- The seed creates `admin` with the password `password123`. **Change it before real use:**
  `NEW_PASSWORD='...' node scripts/reset-password.mjs admin` (PowerShell:
  `$env:NEW_PASSWORD = '...'; node scripts/reset-password.mjs admin`).
- Accounts are managed on the Users screen. Password hashes are never returned to the client.

## Company branding

Settings → Company information sets the company name, logo, address, phone, email and the login
page subtitle. The name, logo, contact details and subtitle appear on `/login`. Logos are stored in
the public-read `logos` bucket on Neon Object Storage.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Standard Next.js |
| `npm run lint` | ESLint |
| `npm run test:neon` | Live Neon connectivity check (needs `DATABASE_URL`) |
| `npm run import:sheet` | Import items from the ICT Google Sheet. **Still targets the legacy Supabase project.** |
| `node scripts/reset-password.mjs <user>` | Reset a sign-in password (`NEW_PASSWORD` env var) |

## Verifying a change

```bash
npm run lint
npx tsc --noEmit
npm run build
npm run test:neon
```

There is deliberately no test framework. `npm run check` and `npm run smoke` target the legacy
Supabase files only and say nothing about the Neon data path.

## Deploying

Pushing to `main` deploys to Vercel. See [deploy.md](deploy.md) for the checklist.
