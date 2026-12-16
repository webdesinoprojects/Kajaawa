# Test database: Neon transfer limit and how to switch

Written 15 Dec 2026.

## The issue

Neon showed **"You're almost out of public network transfer"**: 4.3 GB of 5 GB used (86%) on the free test project.

- The database itself is tiny: **15 MB** in total (tours 1.4 MB, pages 1.3 MB, the rest smaller). Storage is not the problem.
- The free plan allows **5 GB of network transfer per project per month**. That is every byte the site reads *out* of Neon: each page load in `next dev`, each admin save, each dev-server restart and each `next build` (a full build reads data for ~358 pages).
- **What happens at 100%:** Neon pauses the project's database until the next billing month. The local site and admin stop working, and **every connection fails, `pg_dump` included**, so the data can't be copied out until the reset. Nothing is deleted and nothing is charged. Other Neon projects are not affected. ([Neon FAQ](https://neon.com/faqs/free-plan-limits-and-quotas), [Neon plans](https://neon.com/docs/introduction/plans))

## Status: moved to a new Neon project (15 Dec 2026)

The laptop now uses a **new free Neon project** (Singapore, Postgres 18), with a fresh 5 GB. It was copied from the old one at 12:05 on 15 Dec (`kajaawa-move.dump`), and all 34 tables matched row for row. In `.env.local`, `DATABASE_URL` (pooled) and `DIRECT_URL` (direct, the same address without `-pooler`) point at it. The old addresses are kept as commented lines.

**Hostinger switched too (15 Dec 2026):** `/var/www/kajaawa/.env.local` now has the new `DATABASE_URL` and a `DIRECT_URL` line (the server had none before, so Prisma commands like `npm run db:deploy` couldn't run there). `npx prisma migrate status` on the server reports 22 migrations and the schema up to date. `pm2 restart ecosystem.config.cjs` restarted `kajaawa-web` and `kajaawa-worker`, and both are online. The old file is kept as `.env.local.backup-before-neon-move`. The old Neon project is no longer used by anything.

## The live site uses the same database

Confirmed 15 Dec 2026: the live site on Hostinger uses **this same Neon database** (the same `DATABASE_URL` as the laptop). That means:

- Visitors and search-engine bots on the live site also use up the 5 GB, not just local work.
- If Neon pauses, **the live site goes down too**.
- Anything changed in the database from the laptop changes the live site's data at once. On 15 Dec the home page rows moved to page ticks (`scripts/switch-home-rows.ts`). Until that work is deployed, the live site runs older code:
  - its home page falls back to the built-in old-site rows;
  - its admin Home page screen may show errors;
  - saving a page in the **live** admin drops that page's home ticks.

  **Don't edit pages or the home page in the live admin until this work is deployed.**

**The fix is separate databases.** The laptop moves to its own database (Fix 2 below, local Postgres). The live site keeps Neon, and later moves to the client's database or to Postgres on the Hostinger VPS. Deploying works the same as before: the server's own `.env` decides which database it uses. The laptop's local database can't be used by the server.

## Until it is fixed: use less transfer

- Don't run `npm run build` / `next build` against Neon.
- Don't restart the dev server more than needed. Close dev-site tabs you aren't using.

## Before it runs out: take a backup (do this first)

Once the limit is hit, Neon refuses every connection, so the data must be copied **while it still works**. The copy is ~15 MB, so it barely touches the quota. PostgreSQL 18's tools are installed on this computer (`C:\Program Files\PostgreSQL\18\bin`).

**Done on 15 Dec 2026:** `kajaawa-test.dump` in the project folder (927 KB, all 34 tables with their data). `*.dump` files are in `.gitignore`, because they hold admin users, bookings and enquiries.

To make a new one:

```powershell
node -e "require('fs').writeFileSync('roots.pem', require('tls').rootCertificates.join('\n'))"
```
```powershell
$env:PGSSLROOTCERT = "$PWD\roots.pem"; & "C:\Program Files\PostgreSQL\18\bin\pg_dump.exe" --format=custom --no-owner --no-privileges --file kajaawa-test.dump "<DATABASE_URL from .env.local, with -pooler removed from the host>"
```

Two things these commands handle:
- **Certificates.** Neon's address asks for the server's certificate to be checked, and the Windows `pg_dump` has no list of trusted certificates. The first command saves Node's list to `roots.pem`, and `PGSSLROOTCERT` points to it. Set it the same way for `pg_restore` into Neon.
- **Direct address.** Use Neon's direct address (the host without `-pooler`) for `pg_dump` and `pg_restore`.

## Fix 1: a new free Neon project (fresh 5 GB)

1. In Neon, create a new free project. Copy its connection string.
2. Fill it:
   - **With the backup (keeps everything):**
     ```powershell
     & "C:\Program Files\PostgreSQL\18\bin\pg_restore.exe" --no-owner --no-privileges --dbname "<new connection string>" kajaawa-test.dump
     ```
   - **Without a backup (old project already paused):** build it from the repo instead:
     ```powershell
     npx prisma migrate deploy
     ```
     ```powershell
     npm run content:import
     ```
     ```powershell
     npm run admin:create
     ```
     This brings back the content from the repo files, but **loses everything that only lives in the database**: admin users (made again with `admin:create`), bookings, enquiries, the audit log, and every edit saved in the admin since the last import (tour edits, theme ticks and wording, home page settings, destination arrangement…).
3. In `.env.local`, put the new connection string in `DATABASE_URL`. Keep the old one as a commented line.
4. Restart `npm run dev`, open the site and the admin, and check that they look the same.

## Fix 2: local Postgres on this computer (no limit)

PostgreSQL 18 is installed and its service (`postgresql-x64-18`) is running. A local database has no transfer limit and is faster.

1. Create a database, e.g. `kajaawa` (needs the local `postgres` user's password).
2. Restore the backup into it with `pg_restore`, as in Fix 1. Without a backup, use `migrate deploy` + `content:import` + `admin:create`, as in Fix 1.
3. Set `DATABASE_URL=postgresql://postgres:<password>@localhost:5432/kajaawa` in `.env.local`.
4. Restart `npm run dev` and check.

## Not affected

- **The client's database switch** works the same either way: `prisma migrate deploy` plus `npm run content:import` fill it from the repo files.
- **Redis, Cashfree and the job worker** don't use Neon.
