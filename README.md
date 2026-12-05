# Kajaawa — landing page

Redesign of the [kajaawa.com](https://www.kajaawa.com/) homepage (cabs, tours and stays in Meghalaya & Assam).
The copy is **word-for-word identical** to the live WordPress site; only the design changed.

## Stack

Next.js 16 (App Router, static prerender) · TypeScript · Tailwind CSS 4 · GSAP + Lenis (motion) · Radix Tabs · zod/mini

## Run

```bash
npm install
npm run dev      # http://localhost:3000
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

## Database

PostgreSQL through Prisma 7 (`prisma/schema.prisma`; the client is generated into `src/generated/prisma` on every `npm install`).

| Command | What it does |
|---|---|
| `npm run db:migrate -- --name <what-changed>` | After editing `schema.prisma`: writes a migration in `prisma/migrations/` and applies it (development). |
| `npm run db:deploy` | Applies the committed migrations to a database (e.g. the client's at launch). |
| `npm run content:import` | Fills the content tables from the JSON files in `src/content` (the source). Safe to run again. |
| `npm run admin:create` | Creates the first admin user. |

A new database: `npm run db:deploy`, then `npm run content:import`, then `npm run admin:create`.

