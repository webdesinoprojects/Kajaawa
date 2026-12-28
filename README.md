# Kajaawa — landing page

Redesign of the [kajaawa.com](https://www.kajaawa.com/) homepage (cabs, tours and stays in Meghalaya & Assam).
The copy is **word-for-word identical** to the live WordPress site; only the design changed.

## Stack

Next.js 16 (App Router, static prerender) · TypeScript · Tailwind CSS 4 · GSAP + Lenis (motion) · Radix Tabs · zod/mini

## Run

```bash
npm install
npm run dev      # http://localhost:3000
npm run worker   # second terminal: sends booking emails, expires unpaid holds (needs Redis, see below)
npm run build && npm start
```

## Structure

```text
src/
  app/                 layout, page, global tokens (globals.css), /api/enquiry
  config/              site + server env (the only modules that read env vars)
  content/             home.snapshot.json (generated) + typed access (home.ts)
  features/
    home/              hero, intro, tours, day tours, destinations, cab board
    enquiry/           query form, shared schema, server use case + CF7 adapter
    site-chrome/       header, footer, mobile contact dock
  motion/              the single animation island (GSAP/Lenis, data-motion effects)
  ui/                  hand-drawn icons, shared shape tokens
scripts/               sync-home-snapshot.mjs — re-pulls copy + images from the live site
docs/design.md         design brief: tokens, type, motion rules
```

## Content

Never edit the snapshots by hand — they are copies of the live site. To refresh them:

```bash
node scripts/sync-home-snapshot.mjs     # homepage  → src/content/home.snapshot.json
node scripts/sync-tours-snapshot.mjs    # 93 tours  → src/content/tours/*.json (+ photos)
node scripts/sync-tour-archive.mjs      # /tours/ listing → src/content/tour-archive.json
node scripts/sync-cabs-snapshot.mjs     # /cars/ pages + cab form + redirects → src/content/cabs/
```

The tour sync whitelists links (site paths, Google Maps, own phone/WhatsApp/email),
drops scripts/iframes/forms, and prints every link or image it could not keep.

## Routes

| Path | Source |
|---|---|
| `/` | homepage snapshot |
| `/tours/` | listing snapshot — all 93 cards, "Load More" reveals 9 at a time (same order and card text as the live listing after Load More) |
| `/tours/page/2/` … `/10/` | same listing, self canonical — as on the live site; `/page/1/` → 301 `/tours/`, `/page/02/` → 301 `/page/2/`, `/page/11/`+ → 404 |
| `/tours/<slug>/` | tour snapshots (all prerendered; unknown slugs return 404 via `src/proxy.ts`) |
| `/cars/`, `/cars/<slug>/` | cab snapshots (15 pages) with the cab booking form; unknown slugs 404; cab URLs the live site redirects keep redirecting (301) |
| everything else | still links to the WordPress site (`src/content/served-paths.ts`) |

## Environment

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_LEGACY_SITE_ORIGIN` | Where inner pages (tours, cabs, guides) live. Defaults to `https://www.kajaawa.com`. |
| `DATABASE_URL` | PostgreSQL connection string the site uses (on Neon: the pooled one, host contains `-pooler`). Contains a password: never commit or log it. Admin users, enquiries, cab enquiries, the audit log and experiences live here. |
| `DIRECT_URL` | PostgreSQL connection without the pooler, used only by Prisma for migrations. Secret. |
| `RESEND_API_KEY` | Resend API key (`re_…`) for new-enquiry emails. Secret. Unset = no emails; forms still save. |
| `EMAIL_FROM` | Sender, e.g. `Kajaawa <enquiries@kajaawa.com>`. The domain must be verified in Resend (`onboarding@resend.dev` only delivers to the Resend account's own address). |
| `ADMIN_EMAIL` | Who gets new-enquiry emails. Several: separate with commas. |
| `BOOKINGS_EMAIL` | Optional: who gets the "New booking" email (e.g. whoever assigns the drivers). Several: separate with commas. Unset = `ADMIN_EMAIL`. |
| `REDIS_URL` | Redis for the job queue, e.g. `redis://127.0.0.1:6379` locally, `redis://:<password>@127.0.0.1:6379` on the server. May hold a password: secret. Unset = no jobs (bookings still save; emails wait until it is set). |
| `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY` | Cashfree keys (Developers → API Keys). The secret also signs the webhooks: never commit or log it. Unset = online payment off (bookings answer "call us"). |
| `CASHFREE_ENV` | `sandbox` (test keys, test money) or `production` (live keys). Test keys only work with `sandbox`. |
| `PAYMENT_BASE_URL` | Optional, default `https://www.kajaawa.com`. Where Cashfree sends customers back (`/booking/<ref>/`) and posts webhooks. Locally `http://localhost:3000`, or a tunnel's https address (see "Payments"). |
| `QUEUE_PREFIX` | Optional, default `kajaawa`. Starts every Redis key of the queue; give a staging copy sharing the same Redis its own (e.g. `kajaawa-staging`). |
| `UPLOADS_DIR` | Optional. Where photos uploaded in the admin's Gallery are saved, as `<UPLOADS_DIR>/YYYY/MM/<name>` (shown at `/wp-content/uploads/YYYY/MM/<name>`). On the server: `/var/www/kajaawa-uploads`, the folder nginx serves at `/wp-content/uploads/`; it is the only copy of uploaded photos, so it must be in the backup. Unset = `public/wp-content/uploads/` (local work). Behind nginx, `client_max_body_size` must be at least `11m`. |
| `UPLOADS_BACKUP_DIR` | Optional. Where Gallery → "Replace photo" keeps the previous files of a replaced photo (to undo by copying them back). Default `<UPLOADS_DIR>-replaced` on the server (`/var/www/kajaawa-uploads-replaced`), `.uploads-replaced/` locally. Must not be inside the folder nginx serves. |

## Database

PostgreSQL through Prisma 7 (`prisma/schema.prisma`; the client is generated into `src/generated/prisma` on every `npm install`).

| Command | What it does |
|---|---|
| `npm run db:migrate -- --name <what-changed>` | After editing `schema.prisma`: writes a migration in `prisma/migrations/` and applies it (development). |
| `npm run db:deploy` | Applies the committed migrations to a database (e.g. the client's at launch). |
| `npm run content:import` | Fills the content tables from the JSON files in `src/content` (the source). Safe to run again. |
| `npm run admin:create` | Creates the first admin user. |

A new database: `npm run db:deploy`, then `npm run content:import`, then `npm run admin:create`.


## Jobs (Redis + worker)

Booking emails, expiring unpaid holds and a safety-net "sweep" every 5 minutes run in a separate process,
the **worker** (BullMQ on Redis). The website only adds small jobs; the database stays the truth, so if Redis
or the worker is down, bookings still save and the sweep catches up once they are back.
Details: `BOOKING_AND_PAYMENT.md`, section 7c.

| Command | What it does |
|---|---|
| `npm run worker` | Runs the jobs. Keep it open next to `npm run dev`. Ctrl+C finishes the jobs in hand, then stops. **Restart it after pulling new code**: a running worker keeps the old code. |
| `npm run queue:check` | Sends a test job to each queue and says whether a worker answered, with counts of waiting, delayed and failed jobs. |
| `npm run booking:confirm -- <ref>` | Marks a booking as paid (testing until Cashfree is connected). Sends the confirmation emails through the worker. |

**Locally**, Redis in Docker:

```bash
docker run -d --name kajaawa-redis -p 127.0.0.1:6379:6379 --restart unless-stopped redis:7.4
```

then `REDIS_URL=redis://127.0.0.1:6379` in `.env.local`.

### On the VPS

1. **Redis** on the same server (`sudo apt install redis-server`). In `/etc/redis/redis.conf`:

   | Setting | Why |
   |---|---|
   | `bind 127.0.0.1 -::1` | Only this server can reach it. Never open port 6379 in the firewall. |
   | `requirepass <long random password>` | Then `REDIS_URL=redis://:<password>@127.0.0.1:6379` (a password with `@`, `:` or `/` must be URL-encoded). |
   | `maxmemory-policy noeviction` | BullMQ needs this: Redis must never drop job keys to free memory. |
   | `appendonly yes` | Queued and delayed jobs survive a Redis restart. |

   Then `sudo systemctl restart redis-server` and `sudo systemctl enable redis-server`.
   A managed Redis works too (only `REDIS_URL` changes), if it allows blocking commands and uses `noeviction`.

2. **pm2** runs the website and the worker (`ecosystem.config.cjs`):

   ```bash
   npm install -g pm2
   bash scripts/deploy.sh                # from the git checkout; installs, builds and starts both
   pm2 startup                           # start both again after a reboot (run the command it prints)
   cd /var/www/kajaawa-current && npm run queue:check   # both queues should answer
   ```

3. **After every update**: see "Updating the live site" below. Logs: `pm2 logs kajaawa-worker`.

### Updating the live site

`scripts/deploy.sh` builds each version in its own folder, so visitors keep using the old one until
the new one is ready. **Don't run `git pull`, `npm ci` or `npm run build` in `/var/www/kajaawa` any more.**

| Folder | What it is |
|---|---|
| `/var/www/kajaawa` | The git checkout and `.env.local`. The script only reads it. |
| `/var/www/kajaawa-releases/<time>-<commit>` | One version each. The newest 3 are kept, and always the live and the previous one. |
| `/var/www/kajaawa-current` | Link to the live version; pm2 runs from here. Run `npm run …` commands here too. |

**Deploy** the newest commit on GitHub of the branch checked out in `/var/www/kajaawa`:

```bash
bash /var/www/kajaawa-current/scripts/deploy.sh
```

It backs up the database (`/root/backup-db.sh`), installs, updates the database, builds, tries the new
version on port 3121, then switches. Anything that fails before the switch leaves the live site alone.
If the new version doesn't answer after the switch, the script goes back by itself. Don't save changes in the
admin while it runs: they are kept, but a page may show the old text for up to about an hour.

**Go back** to the version before (run it again to return):

```bash
bash /var/www/kajaawa-current/scripts/deploy.sh rollback
```

This changes the code only. The database keeps its changes, so check the update's migrations first: added
columns are harmless, removed or renamed ones are not.

**The first time only.** These show anything that depends on the old folder (Nginx, scheduled jobs, files not in git):

```bash
grep -RnE "/var/www/kajaawa(/|;|$)" /etc/nginx /etc/cron* /var/spool/cron /root/*.sh 2>/dev/null
git -C /var/www/kajaawa status --short --ignored
```

Then deploy with a copy of the script, as `kajaawa-current` doesn't exist yet:

```bash
cd /var/www/kajaawa && git fetch origin
git show "origin/$(git symbolic-ref --short HEAD):scripts/deploy.sh" > /root/kajaawa-deploy.sh
bash /root/kajaawa-deploy.sh
```

Going back after the first deploy returns to `/var/www/kajaawa` as it is, so leave that folder's build alone.
The copy works for that too: `bash /root/kajaawa-deploy.sh rollback`.

## Payments (Cashfree)

"Pay" on the cab Review sheet holds the cab for 20 minutes, creates a Cashfree order and opens Cashfree's checkout;
afterwards the customer lands on `/booking/<ref>/`. **Only Cashfree confirms a payment**, never the browser: its signed
webhook (`/api/payments/cashfree/webhook/`), or the server asking Cashfree (the return page, and the worker's sweep
every 5 minutes). Details and every decision: `BOOKING_AND_PAYMENT.md`, sections 7c and 7d.

| Command | What it does |
|---|---|
| `npm run cashfree:check` | Says whether the Cashfree keys work (creates nothing). |
| `npm run booking:confirm -- <ref>` | Marks a booking as paid without Cashfree (testing only). |

### Trying it locally (sandbox, no real money)

1. `.env.local`: the **test** keys from the client's Cashfree dashboard (**Switch to Test** → Developers → API Keys),
   `CASHFREE_ENV=sandbox`, `PAYMENT_BASE_URL=http://localhost:3000`; Redis running (see "Jobs").
2. Two terminals: `npm run dev` and `npm run worker`. The worker is needed: it sends the emails, expires unpaid holds
   and asks Cashfree about unpaid orders.
3. Search a cab, pick one, fill in the details, **Pay**. On Cashfree's test page pay by UPI with `testsuccess@gocash`
   (or `testfailure@gocash` for a failed payment), or one of the test cards Cashfree shows.
4. The return page confirms the booking within a few seconds by asking Cashfree. Emails go to the address on the form;
   with Resend's test sender (`onboarding@resend.dev`) only the Resend account's own address receives them.

**Testing the webhook itself (optional).** Cashfree can't reach `localhost`, so without a tunnel no webhook arrives (the
booking still confirms through the return page or the sweep). To receive real webhooks:

```bash
winget install --id Cloudflare.cloudflared       # once; then open a new terminal
cloudflared tunnel --url http://localhost:3000   # prints https://<random>.trycloudflare.com
```

Set `PAYMENT_BASE_URL` to that https address, restart `npm run dev`, and make a booking (only orders created after the
change carry the new webhook address). In the Cashfree test dashboard (Developers → Webhooks) the payment events must be
switched on. The address changes every time the tunnel restarts.

### Good to know (found with real sandbox payments)

- Cashfree sends **several webhooks per payment** (three in our tests, in different formats) and no idempotency header.
  Duplicates are recognised by the payment id; the logs show "already confirmed by this payment".
- Cashfree may send `cf_payment_id` as a **bare number too long for JavaScript**; everything from Cashfree is read with
  `parseCashfreeJson()` (`src/server/payments/cashfree.ts`). Never parse a Cashfree body with plain `JSON.parse`.
- The webhook signature is Base64 HMAC-SHA256 of the timestamp **directly followed by** the raw body (no dot).
- An order must stay open **more than 15 minutes**: the hold is 20 (admin → Cab fares → Settings; it refuses less than 16).
- Every webhook is kept in the `webhook_events` table (body, verified or not, what was done): the first place to look.

### Going live (launch, step 10 of BOOKING_AND_PAYMENT.md)

1. Cashfree dashboard (production, account activated): whitelist the site's domain for checkout; switch on the payment
   webhook events.
2. Server env: the **live** `CASHFREE_APP_ID` / `CASHFREE_SECRET_KEY`, `CASHFREE_ENV=production`,
   `PAYMENT_BASE_URL=https://www.kajaawa.com` (https: webhooks are only posted to https).
3. `npm run cashfree:check` on the server: "OK".
4. Resend: a verified sending domain in `EMAIL_FROM`; `BOOKINGS_EMAIL` set to whoever assigns the drivers.
5. Redis and the worker running under pm2 (see "Jobs"); `npm run queue:check` answers.
6. One real small payment end to end, then refund it in the Cashfree dashboard.
