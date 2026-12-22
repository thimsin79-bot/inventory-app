@AGENTS.md

# Project Context: Inventory Management System (Next.js + Neon)

**Last Updated:** December 21, 2026
**Project Path:** `D:\ICT\inventory-app`
**Origin:** Port of the single-file prototype `D:\ICT\app.js` (school inventory for Cambodia).
**Production:** `https://inventory-app-thimsin.vercel.app/` — auto-deploys from `origin/main` through
the Vercel Git integration (`git push origin main` is the whole deploy).

---

## 1. Architecture in one paragraph

A **single-page app** on **Neon Postgres**. All 14 screens live in `screens/*.tsx` and render on one
route, `/` (`app/(app)/page.tsx` → `components/Workspace.tsx`). The current screen is the URL **hash**
(`/#inventory`). All data access is a `'use server'` module (`services/inventoryService.ts`) that queries
Neon through `@neondatabase/serverless` with `DATABASE_URL`; client screens import its functions and Next
turns them into server-action calls. A client-side sign-in gate (`components/AuthGate.tsx`) sits in front of
the app shell. There is **no real authorization** (§3).

## 2. Stack & environment

- **Next.js** 16.3.8 (App Router, Turbopack), **React** 19.2.8, TypeScript, **Tailwind CSS** v4, ESLint 9
- **Neon**: `@neondatabase/serverless` (data), `@neon/realtime` + `@neon/realtime-react` (demo only), `neon.ts`
  (`@neon/config`, `preview.realtime: true`)
- **Supabase was removed on 2026-12-21** (code, packages, schema, scripts, agent skills). Neon is the only
  backend; `neon/schema.sql` is the source of truth for the database.
- Node 24, npm 11, path alias `@/*`. `next.config.ts` sets `allowedDevOrigins` for LAN dev access.
- **Env vars** (`.env.local`, gitignored; keep `.env.example` in sync): `DATABASE_URL` is required; the four
  `AWS_*` storage variables are needed only for logo upload. All are server-only — never prefix them
  `NEXT_PUBLIC_`, never read them from client code.
- **No test framework, deliberately.** Verification is lint + tsc + build + `test:neon` (§8).

## 3. Access control — the real boundary

- **Data**: queries run server-side with one connection string, so the only protection is that the server
  actions are the sole entry point. There is **no per-user authorization and no attribution**: anyone who can
  call the actions can read and write everything.
- **Sign-in is a UX gate, not security.** `/login` (username + password, no email) calls `loginUser`
  against the `app_users` table; on success `lib/session.ts` writes `localStorage['inventory.signedIn']`.
  `components/AuthGate.tsx` (a client component using `useSyncExternalStore`, mounted in
  `app/(app)/layout.tsx`) renders nothing and redirects to `/login` when the flag is missing. The flag is
  forgeable. Nav has Sign out (clears it).
- **Do not** add a real session layer (server cookies, `proxy.ts`, per-screen permission gates, role
  ladders) without an explicit request. There is no `proxy.ts`; if one is ever added, read the proxy guide in
  `node_modules/next/dist/docs/` first.
- The Users screen lists/creates/deletes `app_users` accounts through `getLoginUsers` /
  `createLoginUser` / `deleteLoginUser`. Password hashes must never be returned to the client.
- `lib/session.ts` still exports `GATE_INIT_SCRIPT` (the old pre-paint redirect). `AuthGate` replaced it; the
  export is dead code.
- Logo upload uses Neon Object Storage: `uploadCompanyLogo` writes to the public-read `logos` bucket
  (declared in `neon.ts`, with the private `uploads` bucket) and `company_settings.logo_path` stores the
  public URL. It needs `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION`
  (set in `.env.local` and Vercel). `serverActions.bodySizeLimit` is 6mb for it. **Caution:**
  `neon config apply` / `neon env pull` rewrite `.env.local` and reset `DATABASE_URL` to the `neondb`
  database — set its path back to `/ictinventory` afterwards (the app's data lives in `ictinventory`).

## 4. Folder layout

```
app/
  layout.tsx              root: Geist fonts, metadata, theme init script, PreferencesProvider
  (app)/layout.tsx        app shell: AuthGate + sidebar (Nav, ConnectionStatus) + <main>
  (app)/page.tsx          renders <Workspace/> — the whole app
  (app)/realtime-demo/    Neon Realtime demo page (not linked from Nav)
  login/page.tsx          standalone sign-in form (outside the shell)
  api/neon-test/          Neon health check (public; production returns only status + connected)
  api/realtime-demo/messages/   demo route for the realtime page
screens/                  one file per screen (default export): dashboard, inventory, stock-in, stock-out,
                          purchases, requests, maintenance, reports, import-export, categories, suppliers,
                          departments, users, settings
components/               Workspace (screen switcher), AuthGate, Nav, ui.tsx primitives, DataTable, Modal,
                          AsyncBoundary, RowActions, ItemDetails, ItemFormFields, MovementForm,
                          LowStockTable, ConnectionStatus, PreferencesProvider
hooks/useAsyncData.ts     loading/error/reload wrapper; refetches quietly when its screen becomes visible
lib/screens.ts            SCREEN_IDS, hash helpers (hrefFor, useCurrentScreen, replaceScreen, screenFromPath)
lib/screenActivity.ts     ScreenActiveContext — tells a mounted screen whether it is the visible one
lib/session.ts            localStorage sign-in flag helpers
lib/db.ts                 getDb(): the one Neon client (used by services/db.ts and api/neon-test)
lib/preferences.ts        browser-only preferences + theme resolution
lib/itemsCsv.ts           items CSV contract (columns, export mapping, parse + row validation)
lib/logo.ts               sync logo helpers (kept out of the 'use server' module on purpose)
lib/realtime/server.ts    realtime demo server helper
services/inventoryService.ts   all data access ('use server', Neon), grouped by area with section headers
services/db.ts            query helpers (one/many/exec), row normalisation, SQL builders; server-only, no 'use server'
neon/schema.sql           tables (categories, suppliers, warehouses, departments, items, purchases,
                          purchase_items, requests, maintenance, company_settings, app_users)
neon/seed.sql             sample data
types/                    database.types.ts (Tables/Inserts/Updates), index.ts
utils/                    format.ts, errors.ts, csv.ts (dependency-free RFC 4180)
scripts/                  test-neon.mjs, reset-password.mjs, import-sheet.mjs, prove-realtime.mjs
```

`README.md` and `deploy.md` describe the Neon + Vercel setup (rewritten 2026-12-21).

## 5. Single-page model — rules

- A screen mounts on first visit and then **stays mounted (hidden)**, keeping its state. `Workspace`
  preloads the other screens one by one after ~1.5 s (skipped when `saveData` is on) and scrolls to top on
  every switch.
- Each screen is a `dynamic(() => import('@/screens/<id>'), { ssr: false })` chunk.
- **Links to screens**: plain `<a href={hrefFor(id)}>`. Never `next/link` — its pushState does not fire
  `hashchange`.
- **Old paths** (`/inventory`, `/maintenance`, …) redirect to `/#id` in `next.config.ts`. `/login`,
  `/realtime-demo` and the API routes are the only other routes.
- The landing-page preference still stores paths (`/inventory`); `screenFromPath` maps them. It is
  honoured once per session when the URL has no screen hash.
- Because several screens are mounted at once, **never give an always-rendered element a fixed `id`** that
  another screen also uses. Modal fields are fine (they render only while open).
- **New screen**: add `screens/<id>.tsx`, the id in `lib/screens.ts` (`SCREEN_IDS`), an entry in
  `Workspace`'s `SCREENS` map and `Nav`'s `LINKS`, and the path in `next.config.ts`'s `SCREEN_PATHS`.

## 6. Data layer rules (`services/inventoryService.ts`)

- First line is `'use server'`: **every export must be an `async` function**. Sync helpers and constants
  go elsewhere (e.g. `lib/logo.ts`). Do not import the Neon driver or read `DATABASE_URL` in client code.
- Raw SQL through the `one` / `many` / `exec` helpers in `services/db.ts` (they use `getDb()`). Always parameterize (`$1…`); the
  dynamic `setClauses` builder quotes column names from object keys, so only pass trusted keys.
- `normalizeRow` converts numeric columns to numbers and `Date` values to `'YYYY-MM-DD'` / ISO strings —
  the UI expects strings.
- Text primary keys are generated by `nextId(prefix, length)` (e.g. `PO-XXXXXXXX`); `items.id` is a UUID
  default. Items carry a unique `barcode` (the ICT Code); `nextBarcode()` fills blanks.
- Maintenance records store item/brand/model/location/serial/category/purchase date/supplier/department
  snapshots (no FK to `items`). `createMaintenance`/`getMaintenance` still contain a fallback that packs
  metadata into `description` for an older table shape — check `neon/schema.sql` before relying on it.
- **Unique values**: serial numbers (items) and names (categories, suppliers, departments) are unique ignoring case
  and spaces. Screens call `findDuplicateSerial` / `isNameTaken` first for a friendly field error (errors thrown
  from server actions are masked in production); the create/update functions enforce the same rule.
- **Stock changes** go through `adjustItemQty(id, delta)` (one atomic UPDATE, returns null when stock would go
  negative). Never write `qty` from a value read earlier in the browser: two people would overwrite each other.
- Default dates use `todayIso()` (Asia/Phnom_Penh), not `new Date().toISOString()` (UTC, a day behind overnight).
- Stock In / Stock Out reuse `purchases`, `requests`, `items`, `suppliers`; low stock is `qty <= min_qty`
  (`components/LowStockTable.tsx`).

## 7. Conventions

- No semicolons, single quotes, 2-space indent.
- Tailwind `zinc` palette with light and dark variants. Dark mode is a `.dark` class on `<html>`
  (Tailwind v4 `@custom-variant`); the theme init script in the root layout and `resolveTheme` in
  `lib/preferences.ts` must stay in sync.
- Reuse `components/ui.tsx` (`Card`, `Button`, `Label`, `Input`, `Select`, `Textarea`, `Field`, `Notice`,
  `Badge`, `StatusBadge`, `PageHeader`, `Spinner`, `EmptyState`, `ErrorState`) before adding primitives.
- **Forms** use `Field` (label, required mark, control, hint, own error) and `Notice` (`tone="bad"` for
  errors). Validate per field inside the open modal, reset the form when it opens, submit buttons read
  `Saving…` / `Deleting…` while busy.
- Screens follow `useAsyncData` + `AsyncBoundary` + `DataTable` with `Column<T>[]`. Write actions are
  always shown — no permission guards.
- `DataTable`: cards below `sm`, table on `sm+`; paginates by the rows-per-page preference; a column keyed
  exactly `actions` is pinned to the right edge. Inventory uses `components/RowActions.tsx` (portalled,
  fixed-position menu) instead of inline buttons.
- **Printing** (Reports, Inventory): Tailwind `print:` variants (`print:hidden` on chrome, `hidden
  print:block` for the print-only title); `app/globals.css` forces ink-on-white. Stamp dynamic values
  (e.g. the date) with a `beforeprint` listener writing into a ref — never `new Date()` in JSX, and no
  `useEffect` + `setState` for it (lint rule `react-hooks/set-state-in-effect`).
- Preferences live in `lib/preferences.ts` / `PreferencesProvider` (browser-only). Company information is the
  one DB-backed part of Settings (`company_settings`, a single row).
- `utils/errors.ts` (`errorCode`, `errorMessage`) normalizes errors for display.
- `.env*` is gitignored; never commit, echo or paste keys.
- A pasted env value can arrive with a UTF-8 BOM (U+FEFF) and break headers; write env files with Node or
  `vercel env add NAME env < file`, not a PowerShell pipe.

## 8. Verify before calling anything done

```powershell
npm run lint
npx tsc --noEmit
npm run build
npm run test:neon      # live Neon connectivity (needs DATABASE_URL)
```

- Lint, tsc and build are the checks that matter for app code; `test:neon` checks live connectivity. Never
  add a destructive (truncating) script to the verify list.
- Locally `npm run dev` serves :3000. `/api/neon-test` returns the connection status and public table list (dev only; production returns just status + connected).
- Stale `.next/*/types/validator.ts` errors (`TS2307` for deleted routes): delete `.next` and rebuild.
  Typed routes only know a new route after a build or dev run.
- Screen content renders client-side, so feature markup is usually not in the prerendered HTML — check in a
  browser or in the JS chunk.

## 9. Deployment

- `git push origin main` → Vercel builds. `vercel.json` sets framework, region (`sin1`, same as Neon) and security headers
  only. **`DATABASE_URL` must be set in the Vercel project env**; changing an env var reaches the site only on
  a new deployment (`vercel redeploy <url>`). Deployment-specific URLs serve their frozen build; only
  `https://inventory-app-thimsin.vercel.app` serves the current one.
- Tooling on this machine: the `vercel` CLI is authenticated and the project is linked (`.vercel/` is
  gitignored); `vercel env`, `redeploy`, `logs`, `ls`, `curl` work. `gh` is not authenticated.
- Deployment Protection (Vercel SSO) may 302 anonymous traffic; use `vercel curl <url> -- --compressed` to
  read a production body. It is not a data boundary.

## 10. Tooling scripts

- `npm run import:sheet` (`scripts/import-sheet.mjs`) imports items from the ICT Google Sheet (12 item tabs
  via the `gviz` CSV endpoint; the sheet must be "Anyone with the link"). Dry run by default, `-- --apply`
  writes; it only **adds** barcodes not already present, in the Neon database named by `DATABASE_URL`
  (ported from Supabase on 2026-12-21; a dry run read 340 sheet rows, `--apply` has not been run). The sheet's
  `SH-…` codes differ from the app's `SCH000001`-style codes.
- Import / Export screen (`lib/itemsCsv.ts`, `utils/csv.ts`): exports every item to CSV (UTF-8 BOM, CRLF,
  19 columns; category/supplier/warehouse as names) and imports CSV by upserting on `barcode`, with a
  per-row validation preview before anything is written.
- `scripts/prove-realtime.mjs` and `app/(app)/realtime-demo` exercise Neon Realtime; not part of the app
  proper.

## 11. Open issues / cleanup candidates

1. ~~Remove the legacy Supabase path~~ — done 2026-12-21. Still to do outside the repo: delete the dead
   `NEXT_PUBLIC_SUPABASE_*` / `SUPABASE_ACCESS_TOKEN` variables from the Vercel project, and the Supabase keys
   from `.env.local`.
2. ~~`deploy.md` / `README.md` describe Supabase~~ — rewritten 2026-12-21.
3. ~~Delete `lint.out`, `tsc.out`, `GATE_INIT_SCRIPT`~~ — done 2026-12-21, along with the five unused default
   `public/*.svg` files.
3a. `vercel.json` region moved `syd1` → `sin1` on 2026-12-21 (Neon is `aws-ap-southeast-1`); takes effect on the
   next deploy.   `/api/neon-test` is public but, in production, reveals only whether the DB is reachable (hardened 2026-12-21).
4. ~~Duplicate Neon client setup~~ — done: `lib/db.ts` is the only client.
5. Rotate any credentials that were ever pasted into chat (old Supabase keys, the Neon DB password, the admin
   sign-in password).
6. Default login: `neon/seed.sql` creates `admin` / `password123` through a `create_login_user` SQL
   function (defined in `neon/schema.sql`), but only if `admin` does not already exist, so the live account's
   password may differ. Reset it with `scripts/reset-password.mjs` (`NEW_PASSWORD` env var).
   The login page shows the company name, logo, contact line and `company_settings.login_subtitle`.
7. Known history worth remembering: auth was built and removed twice (2026-10-06, 2026-10-09); the Admin
   Console, Audits, Warehouses screen and Transactions module were removed; Stock In / Stock Out, the
   richer Maintenance layout, Import / Export and the responsive pass were added (Oct–Nov 2026); the data
   layer moved to Neon and the app became a single page on 2026-12-18.
