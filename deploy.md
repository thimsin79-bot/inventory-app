# Deploying

Runbook for shipping this app to Vercel with a Neon database, and verifying it.
`README.md` covers local setup.

**The deploy is `git push origin main`.** The Vercel Git integration builds every push to `main`
and every pull request gets a preview URL.

## 1. What runs where

| Piece | Where | Notes |
| --- | --- | --- |
| App | Vercel, region `sin1` (set in `vercel.json`) | Next.js 16, Node from `engines.node` |
| Database | Neon project `ICTinventory`, database `ictinventory`, branch `production` | Region `aws-ap-southeast-1` (Singapore) |
| File storage | Neon Object Storage, buckets `logos` (public read) and `uploads` (private) | Declared in `neon.ts` |

`sin1` (Singapore) is the same region as the Neon database, so function-to-database calls stay
local. Keep the two in the same region if either is ever moved. A `regions` change applies only to
new deployments.

## 2. Environment variables

Set these in Vercel under **Settings → Environment Variables**, for **Production and Preview**.
`.env.local` is never read by Vercel.

| Variable | Notes |
| --- | --- |
| `DATABASE_URL` | Neon connection string for the `ictinventory` database. Server-only. |
| `AWS_ACCESS_KEY_ID` | Neon Object Storage credential (needed for logo upload) |
| `AWS_SECRET_ACCESS_KEY` | same |
| `AWS_ENDPOINT_URL_S3` | Branch storage endpoint, e.g. `https://<branch>.storage.c-5.ap-southeast-1.aws.neon.tech` |
| `AWS_REGION` | `ap-southeast-1` |

A changed variable reaches the site only on a **new deployment**: run `vercel redeploy <url>`.
Never commit `.env.local`, and never put real values in `.env.example`.

To add a variable without a shell pipe corrupting it (a pasted value can arrive with a UTF-8 BOM),
use Node to write it, or `vercel env add NAME production < file`.

## 3. Database changes

Nothing in the build touches the database; schema changes are applied by hand.

1. Edit `neon/schema.sql` using idempotent statements (`CREATE TABLE IF NOT EXISTS`,
   `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`).
2. Apply it to the live database **before** pushing code that needs it. Additive changes are safe
   while the old code is still running.
3. Push.

`neon/seed.sql` adds sample rows only where they are missing (`ON CONFLICT DO NOTHING`).

## 4. Storage

Buckets are declared in `neon.ts` and created with the Neon CLI:

```bash
neon config plan   --project-id <id> --branch <branch-id>   # dry run
neon config apply  --project-id <id> --branch <branch-id>
```

`apply` also pulls variables into `.env.local` and **resets `DATABASE_URL` to the `neondb`
database**. Change its path back to `/ictinventory` afterwards.

## 5. Verify a release

Locally, before pushing:

```bash
npm run lint
npx tsc --noEmit
npm run build
npm run test:neon
```

After the deploy is Ready:

```powershell
npx vercel ls                                    # latest production deployment is Ready
npx vercel curl https://inventory-app-thimsin.vercel.app/api/neon-test -- --compressed
```

`/api/neon-test` should report `"connected":true` (production returns only `status` and `connected`; table names and errors are shown by the local dev server only, failures go to the Vercel logs). Then open the site:
`/login` shows the company name from Settings, and each screen loads data.

Only `https://inventory-app-thimsin.vercel.app` serves the current build. Deployment-specific
URLs serve their frozen build.

If Deployment Protection (Vercel SSO) is on, anonymous requests get a `302`. `vercel curl` reads
the real body. Protection is not a data boundary.

## 6. Troubleshooting

**Every screen is empty.** Check `DATABASE_URL` points at `ictinventory`. The default `neondb`
database exists in the same project and is empty.

**"Invalid username or password".** The `admin` password is whatever was last set, not
necessarily the seed's `password123`. Reset it with `scripts/reset-password.mjs`. Chrome may also
autofill an old saved password.

**Logo upload fails.** Check the `AWS_*` variables exist in Vercel and that a deployment was made
after they were added. Vercel rejects request bodies over about 4.5 MB before the app runs, so keep
logos small.

**A variable exists but the deployment cannot see it.** It was set only in `.env.local`, or it was
added after the last deployment. Set it in Vercel and redeploy.

## 7. Rollback

Promote a known-good build from the Vercel dashboard's Deployments tab, which is faster than
reverting on `main`. To revert in Git instead:

```bash
git revert <sha>
git push origin main
```

A schema change is not rolled back by either; undo it in the database by hand.

## 8. Before you use it for real

- Change the default `admin` password (see README).
- Rotate any credential that was ever pasted into a chat, an issue or a commit.
- Sign-in is a browser-side gate only (see `CLAUDE.md` section 3). Anyone who can reach the site can
  call the server actions. Do not store anything private in it.
