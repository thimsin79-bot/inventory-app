<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Project context

Read `CLAUDE.md` before changing anything. It records the real folder layout, the access
boundary, the open issues, and the verification commands.

Hard rules for this repo:

- Read the matching guide in `node_modules/next/dist/docs/` before using any Next.js API.
- **Data access:** `services/inventoryService.ts` is a `'use server'` module that queries Neon with
  `DATABASE_URL`. Never import the Neon driver into client code and never expose `DATABASE_URL` (or the
  `AWS_*` storage keys) to the browser. Every export of that module must be an `async` function.
- **Sign-in is a client-side UX gate only.** `/login` (username + password) verifies against `app_users` with
  the `login_user()` SQL function and writes a `localStorage` flag (`inventory.signedIn`);
  `components/AuthGate.tsx` redirects to `/login` when the flag is missing. The flag is forgeable and the
  server actions are open to anyone who can call them, so it is **not** a security boundary. The Users screen
  manages accounts through `list_login_users` / `create_login_user` / `delete_login_user`; password hashes
  are never returned to the client. Do not add a real session layer (server cookies, `proxy.ts`, per-screen
  permission gates, roles) unless one is explicitly asked for.
- Reuse the primitives in `components/ui.tsx` and follow the existing `useAsyncData` + `AsyncBoundary`
  screen pattern.
- Never commit, echo, or paste keys. `.env*` is gitignored; `.env.example` holds placeholders only.
- Verify with `npm run lint`, `npx tsc --noEmit`, `npm run build` and `npm run test:neon`.
