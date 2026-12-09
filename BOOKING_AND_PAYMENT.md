# Booking and payment plan

Status (9 Dec 2026): **steps 1–5 built** (cab fares in the database, bookings with stock, Redis + BullMQ worker, Cashfree
sandbox payments with the Pay button and return page, the admin Bookings section). Progress per step: sections 7a–7e.
Steps 7, 8, 9a and 9b (taxi packages, experiences, tours) are also built (section 7f). Next: step 6 (cancellations and refunds).

Payment provider: **Cashfree** (the client's account). Emails go through a **BullMQ + Redis** queue.
The **signed Cashfree webhook** is what confirms a payment, never the browser.

---

## 1. Where we start from

| What is booked | Today | Prices |
|---|---|---|
| Cabs (outstation, airport, hourly) | "Pay ₹X" checks the form in the browser, then says "call or WhatsApp us". Nothing is saved. | Worked out on the server from `src/content/cab-booking/data.json` |
| Taxi packages (`/taxi-packages/<slug>/`) | Same dead end. "Customize" opens WhatsApp. | Same file |
| Experiences | "Book now" saves an ordinary `Enquiry` | Numbers in the database (`src/features/experiences/pricing.ts`) |
| Tours | "Enquire" saves an ordinary `Enquiry` | **Text** (`"38,750"`), so tours can't be paid online yet |

Already there and reusable:
- The fare engine (`src/features/cab-booking/server/fare-engine.ts`, fed from the database by `cab-fares.service.ts`). It works on the server and never trusts the browser.
- The booking rules (`src/features/cab-booking/rules.ts`): 2 hours' notice, 90 days ahead, service hours, part-pay maths.
- `submissionId` (unique) stops a double click from saving twice. We use the same idea for bookings.
- Email through Resend (`src/server/email/`), the audit log, and admin permissions.

Missing: booking tables, stock per date, payments, refunds, the queue and the admin bookings section.

---

## 2. The flow (cab example)

> Dzire, Guwahati → Shillong, 12 Dec, 9:00 AM. Fare ₹2,200, part payment 25% = ₹550.

```
Browser                    Our server                          Cashfree              Queue (BullMQ)
───────                    ──────────                          ────────              ──────────────
Pay ₹550  ──POST /api/bookings──►
                           1. re-check rules, re-work fare
                           2. transaction: lock stock for
                              12 Dec, Dzire, Guwahati area
                           3. save Booking (pending_payment,
                              holdUntil = now + 15 min)
                           4. create Cashfree order ─────────►  order + payment_session_id
           ◄── payment_session_id ──
Cashfree checkout opens ──────────────────────────────────────►  customer pays (UPI/card)
                                                               ◄─ webhook PAYMENT_SUCCESS
                           5. check signature + amount + order
                           6. transaction: Payment = success,
                              Booking = confirmed
                           7. add jobs ──────────────────────────────────────────►  email customer
                                                                                    email office
Return page /booking/<ref>/ asks OUR server for the status (polls) and shows "Confirmed".
```

Rules that hold at every step:
1. **The price comes from the server only.** The browser sends what was picked (route, cab, date, trip type), never an amount.
2. **Only a verified webhook confirms a booking.** The return page and the browser's "success" callback only *show* the status. They never change it.
3. **Every webhook is checked:** the signature (HMAC-SHA256 of timestamp + raw body, with the Cashfree secret), that the order exists, that the amount and currency match, and that we haven't processed it before.
4. **The safety net: a reconcile job.** Webhooks can arrive late or not at all, so a repeat job asks Cashfree's API ("get payments for order") about every booking still `pending_payment`. The return page can also ask the server to check once. This is still the server asking Cashfree, never the browser telling us.
5. **The database is the truth. Redis only carries jobs.** If Redis is down, a booking still confirms, and the emails go out later (see section 5).

---

## 3. Booking states

```
pending_payment ──(verified payment)──► confirmed ──(trip done)──► completed
       │                                    │
       │ hold runs out, nothing paid        │ cancelled by customer or office
       ▼                                    ▼
    expired                             cancelled ──► refund (full / partial / none, by policy)
```

Payment states (one booking can have several attempts): `pending → success | failed | user_dropped`.
Refund states: `pending → success | failed`.

---

## 4. Database (Prisma, first draft)

| Table | Holds |
|---|---|
| `Booking` | `ref` (e.g. `KJ-2612-4F7Q`, shown to the customer and used as the Cashfree `order_id`), `submissionId` (unique), `kind` (`cab` / `taxi_package` / `experience` / `tour`), `status`, snapshot of what was bought (JSON: route, cab, dates, travellers, the fare lines), `total`, `payNow`, `balance`, `payMode` (`part` / `full`), customer name / phone / email / pickup address, `holdUntil`, `confirmedAt`, `cancelledAt`, admin note, timestamps |
| `CabHold` | One row per **cab type × service area × date** that a booking uses (the stock check counts these). Round trips take one row per day. Released when a booking expires or is cancelled |
| `Payment` | `bookingId`, Cashfree `cf_payment_id` (unique), amount, status, method (UPI / card / …), raw webhook (JSON), timestamps |
| `Refund` | `bookingId`, `paymentId`, our `refund_id` (unique), amount, reason, status, who asked for it |
| `WebhookEvent` | Every webhook received: event id / hash (unique, for dedupe), type, verified yes/no, processed at. Helps debugging and stops replays |
| `EmailLog` (or a flag on Booking) | Which emails were sent for a booking, so a retry never sends twice |
| Cab catalogue | `Vehicle`, `CabRoute` + fares, `AirportTransfer`, `HourlySlab`, `TaxiPackage`, `ServiceArea` (stock per cab type), `CabSettings`: moved from `data.json` so the admin can edit them (decision D1) |

The snapshot matters: if the admin changes a fare tomorrow, today's booking still shows what the customer paid for.

---

## 5. Emails with BullMQ + Redis

Queues:
- `emails`: booking confirmed (customer), payment received (customer), new booking (office), cancellation / refund (customer).
- `bookings`: expire a hold (a delayed job at `holdUntil`), reconcile pending orders (every 5 minutes), trip reminder (optional, the day before).

How it stays safe:
- **Job id = `<email type>:<booking ref>`**, so the same email can't be queued twice even if the webhook arrives 3 times.
- The worker sends with Resend, then marks it sent in `EmailLog`. On failure: retry 5 times with backoff (1 min, 5 min, …), then it shows as failed in the admin.
- **Redis down?** The booking is still confirmed in the database. A "sweeper" (part of the reconcile job) finds confirmed bookings with no email logged and queues them again.
- Holds also expire **lazily**: the stock check ignores holds past `holdUntil`, so a missed expiry job can never block a cab.

**This needs a long-running worker process.** It runs as its own process next to `next start` (e.g. `npm run worker`, kept alive by pm2 or systemd on the VPS). On Vercel or another serverless host, BullMQ workers can't run, which is why decision D6 matters.

New env: `REDIS_URL`.

---

## 6. Cashfree details

| Thing | Value |
|---|---|
| API | Cashfree PG, REST with `x-client-id`, `x-client-secret`, `x-api-version` headers. Base URL `https://sandbox.cashfree.com/pg` (test) / `https://api.cashfree.com/pg` (live) |
| Create order | `POST /orders` with `order_id` = booking ref, `order_amount` = pay-now amount, `order_currency: INR`, `customer_details` (id, phone, name, email), `order_meta.return_url` = `/booking/<ref>/`, `order_meta.notify_url` = our webhook, `order_expiry_time` = the hold end |
| Checkout | `@cashfreepayments/cashfree-js` in the browser, opened with the `payment_session_id`. It loads Cashfree's own page or popup, so card and UPI details never touch our server |
| Webhook | `POST /api/payments/cashfree/webhook`. Read the **raw body**, check `x-webhook-signature` against `x-webhook-timestamp` + body, and refuse old timestamps. Events: payment success / failed / user dropped, refund status |
| Check by API | `GET /orders/{order_id}/payments`, used by the reconcile job and the return page |
| Refund | `POST /orders/{order_id}/refunds` with our own `refund_id` (repeating the same id can't refund twice) |

New env (server only, never logged): `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `CASHFREE_ENV` (`sandbox` / `production`).

Checked against Cashfree's API version 2026-01-01 and real sandbox payments while building step 4: see section 7d for
what differs from the table above (hold of 20 minutes, several webhooks per payment, ids as text).

**Testing:** use the **sandbox (test) keys from the client's Cashfree account**, not the live keys. Test mode uses fake UPI IDs and test cards, so no real money moves. Cashfree has to reach the webhook over public HTTPS, so local testing needs a tunnel (cloudflared or ngrok) and its URL set as `notify_url`. Live keys go in only at launch, together with domain whitelisting in the Cashfree dashboard.

---

## 7. Build steps

| # | Step | Done when |
|---|---|---|
| 1 | Cab catalogue into the database + import from `data.json` + admin screens (fares, cab types, stock per area, settings) | Fares are edited in the admin and the results page reads the database |
| 2 | `Booking`, `CabHold` tables; `POST /api/bookings` for cabs; stock per date in a transaction; 15-min hold | Two requests for the last cab: one gets it, the other gets "sold out" (tested with Postman) |
| 3 | Redis + BullMQ + worker process; email templates; hold-expiry and reconcile jobs | A confirmed booking sends both emails exactly once, even with Redis restarted midway |
| 4 | Cashfree sandbox: create order, checkout in the Review sheet, webhook, return page | A test UPI payment confirms the booking only through the webhook; a faked "success" from the browser does nothing |
| 5 | Admin: Bookings list / detail / status / history, permissions `bookings:view`, `bookings:edit`, audit | Staff see and manage bookings |
| 6 | Cancellations and refunds (policy, admin button, refund webhook, emails) | A refund goes through in sandbox and the booking and emails follow |
| 6a | Driver details on a booking (name, phone, cab number) and an email to the customer with them (decided 9 Dec 2026: after step 6) | The customer gets the driver's details from the admin |
| 6b | "Add booking" for bookings taken by phone, paid offline or to collect, taking stock like online ones (D9; decided 9 Dec 2026: later) | Phone bookings show in the admin and the website can't oversell them |
| 7 | Taxi packages through the same flow | Bookable online |
| 8 | Experiences through the same flow (only when the picker gives a total) | Bookable online |
| 9 | Tours: number prices first, then the same flow | Bookable online |
| 10 | Launch: live keys, domain whitelist, webhook URL, Resend domain, Redis on the server, monitoring of failed jobs | Launch checklist passes |

Steps 2 and 4 change what happens after "Pay" on the public pages. The screens stay as they are; only the ending changes. Check it with the owner before wiring.

---

## 7a. Step 1 in detail: moving the cab fares into the database

Decided 8 Dec 2026: fares move first (D1 = yes). Same pattern as the tours and cab pages moves:
the JSON stays the source until the client's database is filled, and `npm run content:import` fills any database.

### What moves (`src/content/cab-booking/data.json`)

| Part | Count | Notes |
|---|---|---|
| Cab types (`vehicles`) | 6 | id (`sedan`…), name, seats, extra km / hour / waiting / extra-day charges |
| Outstation routes | 9 | from, to, km, duration, one-way + round fare per cab, linked cab page |
| Airport transfers | 7 | airport, area, km, pickup + drop fare per cab |
| Hourly slabs | 6 | 2 h / 20 km … 12 h / 120 km, fare per cab |
| Taxi packages | 6 | Content (about, itinerary, photos, in/exclusions) + price per cab. Each has its own page `/taxi-packages/<slug>/` |
| Package locations | 4 | Guwahati, Shillong, Cherrapunji, Dawki |
| Service areas + stock | 2 | Meghalaya / Assam: their cities and how many cabs of each type |
| Settings | 1 | phone, part %, package part %, hold minutes, notice, days ahead, service hours, free cancel hours, airport wait, hourly cities, drop note |
| Terms | 1 | notices + 6 policy tabs shown on the Review sheet |
| Page prefill | 6 | How the booking box opens on airport / tempo traveller cab pages |

### Who reads it today (all switch to the database in phase 2)
`/cab-search/`, `/taxi-packages/`, `/taxi-packages/<slug>/`, the booking box (`site-booking-box.tsx`, `boxConfig`),
the cab page view (`cab-page-view.tsx`: route card + prefill), `cabs-overview.tsx`, `other-services.tsx`,
`src/proxy.ts` (list of package slugs) and the site search (`search-index.ts`).

### Phases

| Phase | Work | Done when |
|---|---|---|
| **1. Model + import** | Prisma tables, migration, zod checks, extend `content:import` to load `data.json` | The database holds exactly what the JSON holds (counts and a few fares compared) |
| **2. Site reads the database** | `cab-fares.service.ts` with cached reads (`"use cache"`, tag `cab-fares`), same functions as today but async; switch every reader above, including the proxy and search; unpublished packages 404 | Every cab page, search result and package shows the same prices as before (spot-checked URLs), and nothing imports `data.json` except the import script |
| **3. Admin API** | Permissions, audit log, save / add / remove for each part, validation, cache refresh on save. Tested with Postman | A fare changed through the API shows on the site at once; bad input gets a clear 422 |
| **4. Admin screens** | Cab types · Routes & fares · Airport transfers · Hourly · Taxi packages (content, prices, publish) · Service areas & stock · Booking settings & terms | The office can change any fare or package without a developer (tested in the browser) |
| **5. Clean-up (later)** | Delete `data.json` and the old provider | Only after the client's database is filled, same as tours and cab pages |

The booking API (step 2 of the main plan) reads fares **fresh from the database, not from the cache**, so a booking always uses the price saved right now.

### Progress

**Phase 1 done (8 Dec 2026).** Migration `cab_fares`; `npm run content:import -- --only fares` (run after `cabs`).
The test database was rebuilt back into the `data.json` shape and every part matched. The website still reads `data.json`.

Decided in phase 1:
- **Real tables** for cab types, routes, transfers, hourly slabs, packages and service areas (booking settings and terms are single records in `content_settings`).
- **Taxi packages have draft / published.** The 6 current ones are published.
- **Page prefill is stored on the cab page** (`cab_pages.booking_prefill`). The admin field for it comes in phase 4.
- **Every pickup city must be in a service area** (the import refuses one that isn't; the admin must too).
- Phone and WhatsApp are **not copied**: the site already shows the numbers from site settings.

**Phase 2 done (8 Dec 2026).** Every cab page, the search results, the booking box, taxi packages, the proxy and site search
read the database (`getCabFares()`, cached, tag `cab-fares`). Pages match the old ones; a fare changed in the database and a
draft package (404, left out of lists and search) were checked on a production build. Nothing but the import reads `data.json`.

Decided in phase 2: an **hourly search for a city in no service area** (e.g. Tawang) asks the visitor to call, instead of showing prices.

For phase 3: expire the `cab-fares` tag on every admin save (including a cab page's booking box setting).

**Phase 3 done (8 Dec 2026).** Admin API, tested over HTTP on a production build (52 checks): access, add / save / remove,
validation, 409 when someone saved first, changes on the site at once, history entries. Migration `cab_fares_admin`.

Decided in phase 3:
- New permission **"Cab fares & packages"** (`cab_fares:view` / `cab_fares:edit`).
- A cab type in use **can't be removed; it can be hidden** (`active: false`).
- **Only draft taxi packages can be deleted** (later, never one with bookings).
- A cab page's booking box setting uses the cab page permission.

| Address (under `/api/desk-7q4m9/`) | Methods and body |
|---|---|
| `cab-fares/{vehicles,routes,transfers,hourly,areas}/` | GET list; POST `{ item }` |
| `cab-fares/{…}/<id>/` | GET; PUT `{ item, version }`; DELETE |
| `cab-fares/settings/`, `cab-fares/terms/` | GET; PUT `{ content, version }` |
| `taxi-packages/` | GET; POST `{ package: { slug, … } }` |
| `taxi-packages/<id>/` | GET; PUT `{ package, version }`; DELETE (drafts) |
| `taxi-packages/<id>/status/` | PATCH `{ status }` |
| `cab-pages/<id>/booking-box/` | GET; PUT `{ bookingBox, version }` |

For phase 4: the history's "Open" link for fares and packages, and a warning when a city is renamed.

**Phase 4 done (8 Dec 2026).** Admin screens: **Cab fares** (tabs: Routes, Airport, Hourly, Cab types, Areas and stock,
Settings, Terms) and **Taxi packages**; a **Booking box** card on each cab page; history links. Checked in the browser on a
production build. Decided: renaming a city **warns** that old search links stop finding the fare (no aliases).

So **step 1 of the main plan is complete**. Phase 5 (delete `data.json`) waits until the client's database is filled.
Next: step 2, the booking tables and API.

### Decisions that come up (asked when we reach them)

| Phase | Question |
|---|---|
| 1 | Real tables (one row per route, one row per cab fare) or one JSON record like `cabs.form`? Suggested: real tables, because bookings and stock point to cab types and areas |
| 1 | Do taxi packages get draft / published like tours? |
| 1 | Where does "page prefill" live: on the cab page itself, or in the fares settings? |
| 1 | The cab settings repeat the phone / WhatsApp number that site settings already hold. Use the site's one? |
| 1 | A pickup city in no service area counts as unlimited cabs today. For bookings: must every city belong to an area? |
| 3 | New permission pair (`cab_fares:view` / `cab_fares:edit`) or reuse the `cab_pages` pair? |
| 3 | A cab type still used by fares (later by bookings): block removing it, or "hide" it (inactive)? |
| 4 | Screen layout: one "Cab fares" section with tabs, or separate sidebar items? |

### Edge cases to handle

- **Cab type removed while fares use it.** Block it with a list of where it's used, or hide it instead.
- **The same route added twice** (`Guwahati → Shillong` and `guwahati → shillong `). Unique on the trimmed, lower-case pair.
- **A city renamed** (e.g. "Cherrapunji" → "Sohra"). Old search links (`/cab-search/?from=Cherrapunji…`) stop finding the route, and routes are matched by city name. Warn in the admin. Maybe keep old names as aliases.
- **A route without a round-trip fare.** Round trip isn't offered for it, as today.
- **A fare of 0 or empty.** Refused. Every fare is a whole rupee amount above 0.
- **A route's linked cab page is unpublished or removed.** The route still works for bookings; only the link disappears.
- **A package slug changed.** Not allowed once created (links and bookings point to it), same as tours and cab pages.
- **A package with no prices.** It can't be published.
- **Part % changed while someone is booking.** The booking keeps the amounts it was created with (snapshot).
- **Stock lowered below today's bookings** (later, once bookings exist). Allowed, but the admin shows a warning that some days are overbooked.
- **Two staff edit the same thing.** Same rule as the other admin screens today.
- **Build.** `/taxi-packages/<slug>/` pages are built from the database, so the database needs at least one published package at build time (same as the other content).
- **The prices are still sample values.** The client must enter the real fares before launch (D11).

---

## 7b. Step 2 progress

**Tables and booking API done (8 Dec 2026).** Migration `bookings`: tables `bookings` and `cab_holds`.
`POST /api/bookings/` (cabs only, no payment yet) in `src/features/bookings/`. Tested over HTTP on a production
build (28 checks), including 6 people trying for the last cab at once (exactly one got it).

Decided:
- **Email is required** to book (the Review sheet still shows it as optional until the form is wired).
- A booking **takes whole days**: a round trip 12–14 Dec takes the cab on 12, 13 and 14 Dec.
- Reference **`KJ-2612-4F7Q`**: KJ, year and month, 4 characters without look-alikes.
- **At most 2 unpaid bookings per phone** at once; at most 10 booking attempts per connection every 10 minutes.

How it works: the server prices the trip from the database (not the cache, never from the browser), then in one
transaction locks that cab type, area and each day (and the phone), counts the cabs taken, and saves. A pending
booking past its 15-minute hold counts as free at once, and is marked `expired` on the next booking.

**Sold out per date done (8 Dec 2026).** The search results take that trip's days' bookings off the area stock
(`takenCabs`, read fresh on every search). A round trip is sold out if any of its days is full. Route pages and the
/cars/ page show no date, so never "sold out". Checked against real bookings on a production build (12 checks).

---

## 7c. Step 3 in detail: Redis + BullMQ + worker

Started 8 Dec 2026. Redis runs locally in Docker (`kajaawa-redis`, Redis 7.4, `127.0.0.1:6379`).

How it works: the website only **adds small jobs** to Redis ("send `confirmed_customer` for KJ-2612-4F7Q").
A separate process, `npm run worker`, picks them up, reads the booking **fresh from the database** and does the work.
The database stays the truth; Redis only carries jobs.

Decided 8 Dec 2026:
- **Confirming a booking before Cashfree exists:** one server function `confirmBooking(ref)` (step 4's webhook calls
  the same one later) and a **local command** `npm run booking:confirm -- <ref>` to run it. No web address for it,
  so nobody can fake a payment through the site.

### Phases

| Phase | Work | Done when |
|---|---|---|
| **1. Redis + queues + worker skeleton** | Install `bullmq`; `REDIS_URL` in `server-env.ts` (optional: missing → jobs skipped with a warning); one Redis connection module; the `emails` and `bookings` queues with typed job data; `npm run worker` (both workers, clean stop on Ctrl+C / pm2 restart); adding a job fails fast and quietly when Redis is down | The worker starts and runs a test job; with Redis stopped or `REDIS_URL` unset, booking still works and nothing hangs |
| **2. `confirmBooking` + local command** | `confirmBooking(ref)` in the bookings service: in a transaction `pending_payment → confirmed`, `confirmedAt`; running it again on a confirmed booking does nothing; `npm run booking:confirm -- <ref>` | The command confirms a booking; running it 3 times changes nothing more |
| **3. Emails through the queue** | `EmailLog` table (unique booking + email type) + migration; templates "Booking confirmed" (customer) and "New booking" (office) on `layout.ts`; `confirmBooking` queues both with job id `<type>.<ref>`; the worker checks `EmailLog`, sends with Resend (idempotency key), writes the row; 5 tries with backoff, then `failed` | A confirmed booking sends both emails once each, even when confirmed 3 times |
| **4. Hold expiry + sweep** | A delayed `expire-hold` job at `holdUntil` when a booking is created; a `sweep` job every 5 minutes: mark old unpaid bookings `expired`, re-queue emails missing for confirmed bookings, a place for step 4's "ask Cashfree" | Redis stopped → booking confirmed → Redis + worker started again: the emails arrive once. Worker stopped mid-job: it retries, no duplicate. Unpaid booking turns `expired` on time |
| **5. Running it on the server** | README: start Redis locally (the Docker command), run `npm run dev` + `npm run worker`; a pm2 file for the VPS (`next start` + worker); launch notes for Redis (no eviction, saving to disk, password, not open to the internet) | Someone new can start the whole thing from the README |

### Progress

**Phase 1 done (8 Dec 2026).** `bullmq` 6.7.13 + `ioredis` 6.1.1 (pinned). Code in `src/server/queue/`:
`jobs.ts` (queue and job names, job data, retry and keep settings), `redis.ts` (connections), `queues.ts`
(`addJob()` for the website), `worker.ts` (runs the jobs). Commands: `npm run worker` and `npm run queue:check`
(sends a test job to each queue and says whether a worker answered). Env: `REDIS_URL`, optional `QUEUE_PREFIX`.
`bullmq` and `ioredis` are in `serverExternalPackages` (next.config.ts).

Checked against the local Redis: the worker answers the check on both queues (~0.2 s); the same job id added twice
is kept once; a job name with no handler fails at once without retries; `REDIS_URL` unset → nothing is added,
with one warning; Redis stopped → the first add gives up after 3 s and later ones are skipped at once, the worker
reconnects by itself when Redis is back; no worker running → the check says so.
Not checked yet: Ctrl+C in a real terminal (the worker should finish the jobs in hand, then stop), and a production
build that imports the queue (comes with phase 2).

Decided in phase 1:
- **Finished jobs are kept 1 day, failed ones 30 days.**
- **Key prefix `kajaawa`**, changeable per server with `QUEUE_PREFIX` (e.g. `kajaawa-staging`).
- Job ids join their parts with `.` (`booking_confirmed_customer.KJ-2612-4F7Q`): BullMQ refuses `:` in ids.
- Email jobs: 5 tries, 1, 2, 4 and 8 minutes apart. Booking jobs: 3 tries, one job at a time.

**Phase 2 done (8 Dec 2026).** `confirmBooking(ref)` in `src/features/bookings/server/confirm-booking.ts` and
`npm run booking:confirm -- <ref>` (`scripts/confirm-booking.ts`). The change is one database statement that only
touches a `pending_payment` booking still inside its hold, so the hold can't run out between check and change.
Checked on the test database: confirm (prints the amounts), again (nothing changes, `confirmedAt` kept), lower-case
ref, hold run out (refused with the time in India time, and marked `expired`), cancelled (refused), unknown ref,
bad ref; 5 confirms of one booking at once → exactly one "confirmed", four "already confirmed".

Decided in phase 2:
- **A booking whose hold ran out is refused** by the command for now (step 4 handles a late payment, D8).
- **No History (audit) entry** for a confirmation: that log is for staff actions; the booking's `confirmedAt`
  (and from step 4 its payment) records it.

**Phase 3 done (8 Dec 2026).** Migration `email_logs` (table `email_logs`: one row per booking and email type,
status `pending` / `sent` / `failed` / `skipped`, recipient, Resend id, attempts, last error). Templates in
`src/server/email/templates/booking.ts`; sending in `src/features/bookings/server/booking-emails.ts`.
`confirmBooking()` queues both emails after the booking is saved. The worker reads the booking fresh, skips an email
already sent, skips both if the booking is no longer confirmed, sends with Resend's idempotency key and records the
result. The worker reads the office phone number fresh from the database (`getFreshContact()`), since the Next.js
cache isn't available outside the website.

Checked with the worker against the test database and real Resend sends: confirm 3 times → each email once;
the same email added again after it was sent → "already sent", nothing sent; cancelled before the worker ran →
both skipped; Resend refusing (bad key) → retried a minute later with the right key and sent once (2 attempts).
Not checked: all 5 tries failing (takes 15 minutes; the row then says `failed` with the last error).

Found while testing: a worker started before an update keeps the old code. An old worker took the office email and
failed it ("No handler"). **After pulling new code, restart `npm run worker`** (on the server, pm2 restarts both).

Decided in phase 3:
- **Office email goes to `BOOKINGS_EMAIL`** (optional, several addresses with commas), or `ADMIN_EMAIL` when empty.
- **One customer email** ("Booking confirmed") covers payment received and booking confirmed.
- The customer's "Reply" goes to the site's contact email; the office's "Reply" goes to the customer.

For phase 4: a failed job stays in Redis for 30 days under its id, which blocks adding it again with the same id.
The sweep must remove an old failed job before re-queueing that email.

**Phase 4 done (8 Dec 2026).** `src/features/bookings/server/booking-jobs.ts`. `POST /api/bookings/` queues an
`expire-hold` job for 5 seconds after the hold ends. The worker sets the `sweep` schedule (every 5 minutes) each
time it starts; BullMQ keeps one schedule however many workers run. `addJob(..., { replaceFailed: true })` removes a
failed job with the same id first (the sweep uses it).

The sweep: unpaid bookings past their hold → `expired`; confirmed bookings confirmed over 5 minutes ago, with the
pickup date not passed, whose emails have no row or a `pending` row → queued again (at most 100 bookings per run).
Emails marked `failed` (all 5 tries used) or `skipped` are left alone. Step 4 adds "ask Cashfree" here.

Checked: a 10-second hold expired on time by its job; Redis stopped → booking confirmed (emails not queued) →
Redis started → the sweep sent both emails once, and expired an unpaid booking that had no expiry job; the worker
"dying" after Resend sent but before the row said sent → the retry got the same Resend id (no second email).
On a production build: `POST /api/bookings/` queued its expiry job; with Redis stopped, bookings still saved and the
jobs were skipped at once.
Not checked directly: killing the worker in the middle of a job (BullMQ hands it to a worker again once its lock runs
out, about 30 seconds; the idempotency check above covers the double-send side).

Decided in phase 4:
- **An email counts as missing 5 minutes after confirming** (sweep every 5 minutes → at most about 10 minutes late).
- The sweep doesn't re-send for a trip whose pickup date has passed, and leaves `failed` emails for the office to see
  (a "send again" button comes with the admin Bookings screens, step 5).

**Phase 5 done (8 Dec 2026).** README section "Jobs (Redis + worker)": the commands, local Redis in Docker, and the
VPS setup (Redis settings, pm2, what to run after every update). `ecosystem.config.cjs` runs `kajaawa-web`
(`next start`) and `kajaawa-worker` under pm2; the worker gets 30 seconds to finish its jobs on a reload.
Checked: the file loads, and the worker started with pm2's exact command answered `npm run queue:check`.
Not checked: pm2 itself (not installed here); that happens on the VPS at launch (step 10).

Decided in phase 5: **the live site runs on a VPS** (D6). Redis is written up as self-hosted on the same VPS (the
suggestion in D7); a managed Redis only changes `REDIS_URL`.

So **step 3 of the main plan is complete**. Next: step 4, Cashfree sandbox.

### Decisions that come up (asked when we reach them)

| Phase | Question |
|---|---|
| 1 | How long to keep finished and failed jobs in Redis? Suggested: finished ones 1 day, failed ones 30 days (the `EmailLog` keeps the history anyway) |
| 1 | A name prefix for the queues (e.g. `kajaawa`) so a shared Redis can't mix them with another app's? |
| 2 | Confirming a booking whose hold ran out (`expired`): refuse in the command for now? (Step 4 handles it as D8: confirm if the cab is still free, else refund) |
| 2 | Write a history (audit) entry "confirmed by command"? |
| 3 | Office email: send to `ADMIN_EMAIL` (same as enquiries) or a new `BOOKINGS_EMAIL`? |
| 3 | "Payment received" and "Booking confirmed": one email or two? Suggested: one |
| 4 | How long after confirming may an email be missing before the sweep re-queues it? Suggested: 5 minutes, so it doesn't race the normal job |

### Edge cases to handle

- **The same job added several times** (webhook 3 times, command run twice). Same job id → Redis keeps one.
- **The worker sent the email but crashed before writing `EmailLog`.** The retry uses the same Resend idempotency key, so Resend doesn't send again.
- **The job runs after the booking changed** (cancelled before the email went out). The worker reads the booking fresh and skips emails that no longer fit.
- **Redis down while confirming.** The booking is still confirmed in the database; the sweep sends the emails later.
- **Redis down while creating a booking.** No `expire-hold` job; the step 2 rule (a hold past its time counts as free) and the sweep cover it.
- **Email settings missing** (`RESEND_API_KEY` etc.). The job fails with a clear reason and is retried; nothing is marked sent.
- **Customer address bounces.** Resend still accepts it, so it counts as sent. Bounce tracking is later (admin, step 5).
- **Two workers running at once** (e.g. two terminals). BullMQ gives each job to one worker; the `EmailLog` unique row stops a double send anyway.
- **The sweep running twice at once.** BullMQ runs a repeating job once per slot; its work is safe to repeat.
- **Times.** Delays are worked out from `holdUntil` (stored with time zone), so India time and server time can't shift them.

---

## 7d. Step 4 in detail: Cashfree sandbox

Started 8 Dec 2026. Uses the **test (sandbox) keys of the client's Cashfree account**: Cashfree dashboard →
**Switch to Test** (top right) → Developers → API Keys → View → copy the App ID and Secret Key. Test keys work
before the account is activated, use fake UPI ids and test cards, and move no real money. Live keys only at launch (step 10).

New env (server only, secret): `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `CASHFREE_ENV` (`sandbox` / `production`).

Checked in Cashfree's docs (8 Dec 2026): the newest API version is `2026-01-01` (header `x-api-version`); the
webhook signature is HMAC-SHA256 of the timestamp + the raw body with the secret key, Base64, in
`x-webhook-signature` (timestamp in `x-webhook-timestamp`). Their pages disagree on whether a dot joins the two,
so phase 3 checks it against a real sandbox webhook before relying on it.

How it works (section 2): `POST /api/bookings/` saves the booking **and** creates a Cashfree order (order id = booking
ref, amount = pay-now, expiry = hold end), and returns a `payment_session_id`. The browser opens Cashfree's own checkout
with it (card and UPI details never touch our server). **Only the signed webhook confirms**, through the same
`confirmBooking()` the command uses. The sweep asks Cashfree about orders still unpaid.

### Phases

| Phase | Work | Done when |
|---|---|---|
| **1. Cashfree client + payment tables** | Env + check; a small Cashfree client (create order, get order, get an order's payments) with the API version pinned, a timeout and no secret in logs; tables `Payment` (one per Cashfree payment, unique `cf_payment_id`) and `WebhookEvent` (every webhook, for dedupe and debugging) + migration; `npm run cashfree:check` (calls the sandbox with the keys and says whether they work) | `cashfree:check` says the sandbox keys work |
| **2. Order with every booking** | `POST /api/bookings/` creates the Cashfree order after saving (return URL `/booking/<ref>/`, notify URL = our webhook, expiry = `holdUntil`) and returns the `payment_session_id`; a retried request (same `submissionId`) gets the same order; Cashfree down → the hold is released at once and the reply says "call us" | In Postman, a booking comes back with a session id, and the order shows in the Cashfree test dashboard |
| **3. Webhook** | `POST /api/payments/cashfree/webhook/`: raw body, signature, old timestamps refused (401), each event stored once; payment success → amount, currency and order checked → `Payment` saved → `confirmBooking()` → emails; failed / dropped → recorded, the booking stays payable; mismatches flagged for the office. Local testing through a tunnel (cloudflared) so Cashfree can reach the laptop | A sandbox UPI payment confirms the booking through the webhook only; a fake or replayed webhook does nothing |
| **4. Reconcile** | The sweep asks Cashfree ("get the order's payments") about bookings still `pending_payment` and confirms the paid ones the same way; `GET /api/bookings/<ref>/status/` for the return page, which may ask the server to check with Cashfree once | With the webhook switched off, a paid booking still confirms within one sweep |
| **5. Checkout on the site** | "Pay ₹X" on the Review sheet → `POST /api/bookings/` → Cashfree checkout (`@cashfreepayments/cashfree-js`) → return page `/booking/<ref>/` showing the status (waiting / confirmed / failed / expired). **Changes the public pages: only after the owner confirms the design** | A test payment from the real page ends on "Confirmed" with both emails |
| **6. Docs** | README (env, tunnel for local webhook testing, sandbox test UPI / cards), launch notes for live keys, domain whitelisting and the webhook URL | Someone new can run a sandbox payment from the README |

### Progress

**Phase 1 done (8 Dec 2026).** `src/server/payments/cashfree.ts`: `createOrder`, `getOrder`, `getOrderPayments` with
plain `fetch`, API version `2026-01-01` pinned, 10-second timeout, errors as `CashfreeError` (status + Cashfree's code,
never the secret). A create sends an idempotency key made from the booking ref (a UUID, as Cashfree asks), so a retried
create can't make a second order; the same order id twice is Cashfree's 409 `order_already_exists`. Env check
`getCashfreeEnv()` in `server-env.ts`. Migration `payments`: tables `payments` (one per Cashfree payment, unique
`cf_payment_id`, amount as Cashfree reports it, a `problem` note for the office, the last raw payload) and
`webhook_events` (every webhook, unique event key, verified yes/no, the body exactly as received, the result).
A booking with payments can't be deleted (`Restrict`).
`npm run cashfree:check` asks Cashfree for a made-up order: "not found" means the keys work.

Checked: the client's sandbox keys work; the same keys against the live address are refused with a clear message.

From Cashfree's 2026-01-01 reference (read 8 Dec 2026): order id 3–45 characters (letters, digits, `-`, `_`), so our
refs fit; `notify_url` must be https; the payments list is a plain array; payment states SUCCESS, NOT_ATTEMPTED,
FAILED, USER_DROPPED, VOID, CANCELLED, PENDING; webhooks are retried (default 3 times: 2, 10, 30 minutes) and may
arrive more than once; dedupe on the `x-idempotency-key` header. Cashfree's pages disagree on small things (the
signature join, `cf_payment_id` as text or number, the event `type` with or without `_WEBHOOK`): handled loosely and
checked against real sandbox webhooks in phase 3.

Decided in phase 1: **plain `fetch`** (no Cashfree SDK), API version pinned.

**Phase 2 done (8 Dec 2026).** `POST /api/bookings/` creates the Cashfree order right after saving the booking
(`startPayment()` in `bookings.service.ts`): order id = ref, amount = pay-now, closes when the hold ends, return URL
`<PAYMENT_BASE_URL>/booking/<ref>/`, webhook URL `<PAYMENT_BASE_URL>/api/payments/cashfree/webhook/` (only when that
address is https; Cashfree posts to nothing else). The reply has `payment: { sessionId, mode }` for the browser's
checkout. Migration `booking_payment_order`: bookings keep `cf_order_id`, `payment_session_id` and a `status_note`.
New optional env `PAYMENT_BASE_URL` (default `https://www.kajaawa.com`; locally `http://localhost:3000`, or a tunnel's
https address once webhooks are tested).

Checked on a production build against the sandbox: a booking gets an order (Cashfree shows it ACTIVE, ₹550 INR,
closing at the hold end); the same request again returns the same order; the stored order lost and the request
repeated → Cashfree recognised the repeated create and returned the original order (no second one); wrong secret →
the cab released at once (`expired`, reason in `status_note`) and "We couldn't start the payment… call us"; keys not
set → "Online payment isn't available right now… call us" and no cab held.

Found while testing: **Cashfree refuses an order that closes within 15 minutes** ("more than 15 min and less than 30
days"), and our hold was exactly 15.

Decided in phase 2:
- **A booking released because Cashfree failed is `expired`** (nothing was paid; `cancelled` is for step 6's flow).
- **The hold is 20 minutes** (test database and `data.json` changed from 15). The admin refuses less than 16, and the
  booking code never holds for less than 16 minutes, whatever an older setting says.

**Phase 3 done (8 Dec 2026).**
`POST /api/payments/cashfree/webhook/` → `cashfree-webhook.ts` (raw body, signature, timestamp within 60 minutes,
stored once per Cashfree idempotency key) → `payments.service.ts` `recordPayment()` (saves the payment once, never
turns a success back; checks amount and currency; confirms through `confirmBooking()`; late payment re-checks the stock
under the booking locks; flags problems). Migrations `payment_problems` (`payments.problem_kind`, five new email types)
and `booking_paid_payment` (`bookings.paid_payment_id`: the payment that confirmed it, so any other is "extra").
New emails: paid late with the cab gone (office + customer), paid twice (office + customer), "a payment needs checking"
(office: wrong amount, paid for a cancelled booking). The sweep also re-queues these alerts if Redis missed them.

Checked with webhooks signed by our own code against a production build (bookings and orders real, in the sandbox):
paid → confirmed + both emails; the same webhook again → "duplicate"; the same payment with a new event key →
"already confirmed by this payment"; a FAILED after the success → the success stays; a second payment → flagged, two
emails; wrong signature → 401; timestamp 2 hours old → 401; FAILED and USER_DROPPED → recorded, booking still payable;
wrong amount → flagged, not confirmed, office email; unknown order and a non-payment event → 200, nothing changes;
paid after the hold ended with the cab free → confirmed (note on the booking) + confirmation emails; the same with the
cab gone (stock set to 0 for the test, then put back) → stays expired, flagged, two emails; paid for a cancelled booking
→ flagged, office email; two payments at the same moment → one confirms, the other is flagged extra. Every email once.

Decided in phase 3:
- **The webhook address goes with each order** (`notify_url`); nothing to set in the dashboard for it.
- **Paid after the hold ended:** confirmed if the cab is still free; otherwise office alert + "we'll call you" email.
- **Paid twice:** the first confirms; the extra one gets an office alert (refund it) + "we'll refund it" email.
- Choices made while building: the timestamp may be up to 60 minutes old (in case Cashfree's retries keep the first
  timestamp; the idempotency key stops replays anyway); a signature is accepted with the timestamp and body joined
  directly or with a dot (Cashfree's pages show both; which one matched is logged); two extra payments on one booking
  send one pair of emails (the office sees every payment in the admin later).

**Real sandbox payments (8 Dec 2026)**, through a cloudflared tunnel, paid with test UPI `testsuccess@gocash` from a
throwaway checkout page (not part of the site):
- Cashfree's webhook arrived, the signature matched (**timestamp and body joined directly, no dot**), the booking
  confirmed and both emails went out.
- **Cashfree sends several webhooks per payment** (three here, in different formats), and **no `x-idempotency-key`
  header**: duplicates are recognised by the body's hash and, above all, by the payment id.
- **Bug found and fixed:** two of the three sent `cf_payment_id` as a bare number (`1483885136986949120`), longer than
  a JavaScript number holds; a plain `JSON.parse` made it `…949000`, so the same payment looked like a second one and
  was flagged "paid twice" (two wrong test emails). Now everything from Cashfree is read with `parseCashfreeJson()`
  (`cashfree.ts`), which keeps `cf_payment_id`, `cf_order_id` and `cf_refund_id` as exact text. Checked by replaying
  the three real bodies (one payment, exact id) and with a second real payment: one confirmation, the other two
  webhooks "already confirmed by this payment", exactly two emails.

**Phase 4 done (8 Dec 2026).** `reconcile.ts`: `checkWithCashfree(ref)` asks Cashfree for the order's payments and hands
each to the same `recordPayment()` as the webhook. The sweep runs it **first** (so a booking paid without a webhook is
confirmed before the sweep could expire it) for bookings with a Cashfree order and no successful payment, still on hold
or whose hold ended in the last hour (a UPI payment started just before can finish a little later), at most 25 per run.
`GET /api/bookings/<ref>/status/` (`booking-status.ts`) for the return page: status (`waiting_payment`, `confirmed`,
`completed`, `expired`, `cancelled`), whether a payment was received, pay-by time, the trip and the amounts. With
`?check=1` the server asks Cashfree once while it waits (at most once per booking every 10 seconds; 60 requests a minute
per connection). Unknown or badly formed refs → 404.

Checked with real sandbox orders paid earlier, recreated locally as unpaid with no webhook: the sweep found the payment
at Cashfree and confirmed the booking; the status endpoint went from "waiting" to "confirmed" with `?check=1`; an order
nobody paid stays waiting; the reply holds no name, phone, email or address; unknown and odd refs → 404.

Two queue edge cases found while testing, both fixed:
- **A finished email job blocks re-queueing** for a day (finished jobs are kept 1 day under their id). The sweep now
  replaces a finished or failed job (`replaceFinished`), and only when the database says the email wasn't sent.
- **Resend refuses a reused key with changed content** ("invalid_idempotent_request"): that email already went out in
  the last 24 hours, so the worker now marks it sent instead of retrying forever (no duplicate).

Decided in phase 4: **the return page shows the status and trip only, to anyone with the link** (no personal details).
Choices made while building: unpaid bookings are asked about up to an hour after their hold ends; 25 per sweep.

**Phase 5 done (9 Dec 2026)**, as a first version the client may restyle. Allowed by the user on 8 Dec 2026: the site is
on a test domain only and Cashfree uses sandbox keys, so no real customer or money is involved.
- **Review sheet** (`review-sheet.tsx`): "Pay ₹X" checks the details (**email now required**), sends what was chosen
  (`trip.booking`, built on the results page from the search itself, never a price) to `POST /api/bookings/`, then opens
  Cashfree's checkout (`@cashfreepayments/cashfree-js` 1.0.7, pinned; its types in `src/types/cashfree-js.d.ts`) **in
  place of the page** (`redirectTarget: "_self"`, which works best for UPI apps on phones). While it works the button says
  "Opening payment…". Problems show above the Pay bar with Call and WhatsApp: sold out / cab not offered (plus "Choose
  another cab or date", which opens the search), field errors on their fields, "couldn't start the payment", a lost
  connection (Pay again finds the same booking). The old "Online payment is being set up… call us" screen is gone.
- **Return page** `/booking/<ref>/` (`src/app/booking/[ref]/page.tsx` + `booking-status-view.tsx`): reads
  `GET /api/bookings/<ref>/status/?check=1` every 3 seconds for the first minute, then every 10, and stops after 10 minutes
  or once the status is final. States: checking, waiting (with the hold-until time), "Your cab is booked" (trip, paid
  online, to the driver), "We received your payment" (paid late, cab gone: we'll call), "wasn't paid in time" (search
  again), cancelled, not found, offline. Not indexed. The whole page renders at visit time (Suspense): the ref is only
  known then and the site header reads the address.

Checked in the browser on a production build (no tunnel, so no webhook): search → Hatchback → Pay with an empty form
(all four messages, email included) → details → Pay → Cashfree's sandbox checkout → paid with test UPI → back on
`/booking/KJ-2612-MEJQ/` "Your cab is booked", confirmed by the page's check with Cashfree; office email sent (the
customer email to test@example.com was refused by Resend's test mode, as expected). Stock set to 0 while the Review
sheet was open → Pay showed "We have no Swift / Similar in Meghalaya…" with Call / WhatsApp, nothing booked (stock put
back). An unpaid booking's page shows "Waiting for your payment… held until 12:30 am"; an unknown ref shows "We couldn't
find this booking".

Choices made while building (easy to change with a restyle): Cashfree opens in place of the page, not as a popup; the
return page asks every 3 seconds at first; a "Search cabs again" button goes to `/cars/`.

**Phase 6 done (9 Dec 2026).** README: the Cashfree settings in "Environment", and a "Payments (Cashfree)" section:
the commands, trying it locally (worker needed, tunnel only to test the webhook itself), Cashfree's test UPI ids
(`testsuccess@gocash`, `testfailure@gocash`, checked on Cashfree's test-data page), what the real sandbox payments taught
us, and the launch checklist (live keys, domain whitelist, webhook events, `PAYMENT_BASE_URL`, one real payment refunded).

So **step 4 of the main plan is complete**. Next: step 5, the admin Bookings screens (list, detail, status, history,
the payment problems to act on).

### Decisions that come up (asked when we reach them)

| Phase | Question |
|---|---|
| 1 | Call Cashfree with plain `fetch` (small, everything visible) or their Node SDK (`cashfree-pg`)? Suggested: plain `fetch`, version pinned |
| 2 | A booking released because Cashfree was down: mark it `expired` or `cancelled`? |
| 3 | Webhook address: sent with each order (`notify_url`, nothing to set in the dashboard) or set once in the Cashfree dashboard? |
| 3 | Paid after the hold ran out (D8): confirm if the cab is still free; otherwise? Refunds come in step 6, so for now: flag it for the office and email them? |
| 3 | Paid twice for one booking (two tabs): same as above until refunds exist? |
| 4 | What the return page shows, and to whom: anyone with the link, or after entering the phone number? |
| 5 | The Review sheet's design for "Pay" (the owner's call, see "No cab form UI yet") |

### Edge cases to handle

- **Webhook before the browser comes back**, or the browser never comes back: the webhook alone confirms; the return page only reads.
- **The same webhook several times** or out of order (FAILED then SUCCESS): stored once per event; any SUCCESS confirms; a FAILED never cancels a payable booking.
- **Amount or currency in the webhook doesn't match the order**: not confirmed, flagged for the office.
- **Fake webhook** (bad signature, old timestamp): 401, logged, nothing changes.
- **UPI "pending" for minutes**: the booking waits; the order's expiry decides.
- **Cashfree order creation fails or times out**: the hold is released, no half-made booking stays; a retried request may find the order was created after all (looked up by order id before creating again).
- **Hold ends while the customer is on Cashfree's page**: the order expires at the same moment, so Cashfree stops taking the payment.
- **Keys missing or wrong**: bookings answer "call us" instead of taking a hold that can never be paid.
- **Sandbox vs live mix-up**: `CASHFREE_ENV` picks the address; test keys never go with the live address.

---

## 7e. Step 5 in detail: admin Bookings

Started 9 Dec 2026. The office's view of every online booking, built like the existing admin sections (Cab enquiries:
list with tabs, search and pages; a detail page with status, team note and History; a permission per section).
Server API first (tested with Postman), then the screens. Refunds and cancellation emails stay in step 6.

### Phases

| Phase | Work | Done when |
|---|---|---|
| **1. Permission + list API** | New permission "Bookings" (`bookings:view` / `bookings:edit`); `GET /api/desk-7q4m9/bookings/` with tabs (by status, plus "Needs attention"), counts, search (ref, name, phone, place) and pages; `GET …/bookings/<ref>/` with everything: trip snapshot, customer, money, every payment attempt, every email and its state, problems | Postman: a staff member without the permission gets 403; the lists, counts and search match the database |
| **2. List + detail screens** | Sidebar item "Bookings" with a count of what needs attention; the list (ref, trip, pickup date, customer, amount, status) and the detail page: trip, customer with Call / WhatsApp / email buttons, money (total, paid online, to the driver), payments (Cashfree id, method, time, problem), emails (sent / failed), a timeline (created → payment attempts → confirmed → emails) | Office staff find any booking and see everything about it without opening the database |
| **3. Actions + History** | Team note; status changes the office may make (see decisions); "Mark as handled" on a payment problem (with what was done: refunded by hand, another cab arranged…); "Send again" on a failed or skipped email; every change in History (audit) with who and when; 409 when someone else saved first | Every action works over the API and on screen, shows in History, and frees or keeps the cab correctly |
| **4. Dashboard + clean-up** | Dashboard tiles: today's and tomorrow's pickups, waiting for payment, needs attention; the cab-search "sold out" and stock counts unchanged by the admin's actions except where intended | The office sees what to do today at a glance |

### Progress

**Phase 1 done (9 Dec 2026).** `bookings-admin.service.ts` (+ shared types in `bookings-admin.types.ts`):
`GET /api/desk-7q4m9/bookings/?status=…&q=…&page=N` and `GET /api/desk-7q4m9/bookings/<ref>/`. Tabs: Upcoming (confirmed,
pickup today or later, India time, soonest first), Needs attention (a payment problem not yet handled, or an email that
failed all its tries), Waiting for payment, Completed, Expired (with unpaid bookings just past their hold), Cancelled, All;
each with a count (counts ignore the search). Search: ref, name, email, place, and phone typed with spaces or +91. The
detail has the trip snapshot, customer, money, every payment (with its problem and whether it was handled) and every
email. Migration `payment_handled` (`payments.handled_at / handled_by_* / handled_note`, used by phase 3's "Mark as
handled"). The permission is now labelled "Cab enquiries & bookings" (Staff page and History); nobody's access changed.

Checked over HTTP on a production build with two temporary test staff accounts (deleted afterwards) and 10 test bookings
(23 checks): no login → 401; without the permission → 403 on list and detail; opens on Upcoming in pickup order; every
tab and count; search by ref, phone with spaces and +91, place, a literal `%`; detail with the payment problem and the
failed email; unknown and odd refs → 404.

Decided in phase 1:
- **Bookings use the "Cab enquiries" permission** (renamed "Cab enquiries & bookings"): view to see, edit to act.
- **The list opens on "Upcoming"**, with a red count on "Needs attention".

**Phase 2 done (9 Dec 2026).** Sidebar item **Bookings** (for anyone with the cab enquiries permission) with a red count of
bookings needing attention (counted in the panel layout on each page load). `/desk-7q4m9/bookings/`: tabs with counts,
search, pages; rows show pickup, trip + ref + cab, customer + phone, amount + paid online, status and a "Needs
attention" tag; cards on phones. `/desk-7q4m9/bookings/<ref>/`: trip (addresses, included km, extra charges, days the cab
is taken, stock area, customer's note), customer with Call / WhatsApp / Email, payments (amount, state, method, Cashfree
id, bank ref, "Confirmed the booking", problem box with how it was handled), emails (sent / failed after N tries / not
sent, recipient, last error), money (fare, online, driver collects, paid or waiting until), a timeline built from the
booking, payments and emails, and the team note when there is one. An unpaid booking past its hold shows as Expired.

Problems use the palette's `alert` red (the badge, the tag, problem boxes, failed emails), not the green accent: in
this palette `mandarin` is the green brand colour, so a "needs attention" in it read as good news. The same fix went into
the phase 5 screens (the Review sheet's problem banner, the return page's bad states). The Review sheet's older field
errors still use the green accent (they were there before); worth a look when the screens are restyled.

Checked in the browser on a production build with a temporary test staff account and sample bookings (all deleted
afterwards): list on Upcoming with the badge, every tab, the detail of a booking with a failed payment, a payment that
confirmed it, a "paid twice" problem and a failed email; the phone layout.

**Phase 3 done (9 Dec 2026).** `PATCH /api/desk-7q4m9/bookings/<ref>/` (`bookings-actions.service.ts`, needs
`cab_enquiries:edit`): `complete`, `cancel` (with a reason, saved on the booking), `note`, `handle-payment` (who, when,
what was done), `resend-email` (a failed email only: a new job and a new Resend key; refused while one is being sent).
Status changes and the note carry the booking's `version` (its last change time): someone else's change in between → 409.
Every action goes into History (new target type `booking`, migration `audit_booking`; Activity has a "Bookings" tab;
History links open the booking by its id). The sweep marks a confirmed trip completed once its last day (a round trip's
return day) is before today, India time, with a note saying so. The detail page has Status (Mark completed, Cancel
booking… with the warning that nothing is refunded or emailed automatically yet), Team note, "Mark as handled…" on an
unhandled payment problem, "Send again" on a failed email, and the History panel; view-only staff see the same, read-only.

Checked over HTTP on a production build with a temporary editor and a view-only account and test bookings (26 checks,
all deleted afterwards): view-only → 403; an old version → 409; complete, again → 409; cancelling a completed or expired
booking → 409; no reason → 422; cancelling a waiting booking frees its cab; note saved and cleared; an unknown action
(e.g. "confirm") → 422; handled once with who and note, again → 409; send again → the worker sent it (to the test inbox)
and the booking left "Needs attention"; send again while sending or once sent → 409; the sweep completed yesterday's
trip and left a round trip ending today; 6 History entries by the editor; the History link opens the booking. In the
browser: the cancel form (warning, reason, Keep it) and "Mark as handled" through the screen, then shown in the payment,
the timeline and History.

Decided in phase 3:
- **Allowed changes:** confirmed → completed, confirmed → cancelled, waiting for payment → cancelled. Nothing marks a
  booking paid or confirmed; expired can't be brought back; completed and cancelled are final.
- **Cancelling now is allowed:** the cab is freed at once; the office refunds by hand in Cashfree and calls the customer
  until step 6.
- **Trips complete automatically** the day after they end, and by hand with "Mark completed".
- **Driver details later** (after step 6): the office shares them by WhatsApp for now.
- **"Add booking" for phone bookings later** (D9). Until then the website doesn't know about phone bookings. Note: stock
  is per area and cab type, not per day, so lowering it to cover a phone booking lowers it on every date.

Possible later: cancelling a booking that is waiting for payment could also close its Cashfree order, so the customer
can't pay after it; today such a late payment is flagged "paid for a cancelled booking" for a refund.

**Phase 4 done (9 Dec 2026).** Dashboard (for anyone with the cab enquiries & bookings permission), above the enquiry
cards: **Pickups today** and **Pickups tomorrow** (India time; confirmed or completed; count and the first five by time,
each linking to its booking, plus "N more in Upcoming"), **Needs attention** (red when above 0) and **Waiting for
payment**, linking to their tabs. `bookingsSummary()` in `bookings-admin.service.ts`; `bookings-dashboard.tsx`.
Checked in the browser with sample bookings (deleted afterwards): two pickups today in time order, one tomorrow, the red
attention tile and the waiting tile.

So **step 5 of the main plan is complete**. Next: step 6, cancellations and refunds (policy D5, refunds through
Cashfree's API, the refund webhook, cancellation emails), then 6a (driver details) and 6b ("Add booking").

### Decisions that come up (asked when we reach them)

| Phase | Question |
|---|---|
| 1 | A new permission pair "Bookings" (`bookings:view` / `bookings:edit`), or reuse "Cab enquiries"? |
| 1 | Which list opens first: "Upcoming" (confirmed, pickup today or later) or "Needs attention" (payment problems, failed emails)? |
| 3 | Which status changes may the office make? e.g. confirmed → completed (after the trip), confirmed → cancelled (frees the cab; no automatic refund or email until step 6), and nothing that marks a booking paid |
| 3 | Mark trips **completed** by hand only, or automatically the day after the trip ends (the sweep)? |
| 3 | Cancel before step 6 exists: allowed now (office refunds by hand in Cashfree and calls the customer), or wait for step 6? |
| 3 | Driver details (name, phone, cab number) on the booking, and an email to the customer with them? The Review sheet already says "Cab and driver details will be shared up to 30 mins before departure". Now, or later? |
| 3 | Bookings taken by phone (D9): an "Add booking" button marked as paid offline, so the stock stays right? Now or later? |

### Edge cases to handle

- **A booking cancelled by the office** frees its cab at once (the stock counts only confirmed and held bookings), and its
  queued emails are skipped by the worker (they read the booking fresh).
- **Two staff change the same booking**: the second gets "someone saved first" (409), as in the other sections.
- **A status the office may not set** (e.g. confirmed by hand without a payment): refused by the API, not only hidden on screen.
- **A payment problem handled** stays visible in the payment's history (who handled it, what was done); it never deletes anything.
- **"Send again" on an email** sends a new one (a new Resend key), and is recorded; it is refused while the same email
  is still being sent.
- **Personal details** are shown only to staff with the Bookings permission, never logged, never in the History's text.
- **Very many bookings**: lists are paged and searched in the database (indexes on status, pickup date, phone, ref).
- **A booking for a cab type or area that was later hidden or renamed** still shows what was sold (the snapshot).

---

## 7f. Steps 7–9 in detail: taxi packages, experiences, tours (before step 6)

Decided 9 Dec 2026 by the user: steps 7, 8 and 9 come **before** step 6 (refunds). Refunds will then cover every kind.

What is already shared: the `bookings` table (it has a `kind`), the Cashfree order, webhook, sweep and return page, the
email worker, the admin Bookings section. What is cab-only today and must learn the other kinds: the saved snapshot
(`details`), the stock check (only cab-based kinds hold cabs), the email templates, the admin detail page, the return
page's trip lines and the Dashboard pickups.

Today: taxi packages end with "call / WhatsApp us" (like cabs did); experiences' "Book now" saves an ordinary enquiry;
tours only take enquiries, and their prices are **text** ("38,750" per person, in Standard / Deluxe tiers; a few are
written "40.450" or "3500/-").

### Phases

| Phase | Work | Done when |
|---|---|---|
| **A. Bookings for every kind** | Snapshot per kind; stock only for cab-based kinds; emails, admin detail, return page and Dashboard read each kind; one booking API for all kinds (the server prices each from the database) | Cab bookings work exactly as before (re-run the earlier checks), and a booking of another kind can be saved, paid, emailed and shown |
| **7. Taxi packages** | Book Now on `/taxi-packages/<slug>/` → booking (cab of the chosen type held for every day of the package, in the area of its start) → Cashfree → return page | A test payment books a package end to end; the cab is taken for each day |
| **8. Experiences** | "Book now" with a price (the picker's total) → booking → Cashfree; "ask for a quote" stays an enquiry | A test payment books an experience end to end |
| **9a. Tour prices as numbers** | Turn the 94 tours' price text into numbers (a script reports the odd ones for the client to check), the admin tour editor saves numbers, pages show the same as today | Every tour shows the same prices from numbers; odd ones listed |
| **9b. Tours bookable** | Pick tier, travellers and date → booking → Cashfree, like experiences | A test payment books a tour end to end |

### Progress

**Phase A and step 7 (taxi packages) done (9 Dec 2026).** `POST /api/bookings/` takes
`{ kind: "taxi_package", package, vehicle, payMode, pickup, adults, children, customer }` as well as the cab body
(`createBooking()` in `bookings.service.ts`). A package is priced from the database (per cab for the whole trip), refused
when adults exceed the seats or the date breaks the rules, and holds that cab for **every day** of the package in the area
the package starts from; part payment is `packagePartPercent` (30%). The saved snapshot is the cab one plus
`package {slug,title,days,nights}` and `travellers`, so Cashfree, webhook, sweep, auto-complete, admin and Dashboard
work unchanged; emails, admin detail and return page show the package name and travellers. The package page's "Book now"
now pays through Cashfree (shared browser helper `start-checkout.ts`, also used by the cab Review sheet); email is
required; the "Online payment is being set up" screen is gone.

Checked on a production build (14 checks): too many adults / past date / unknown package / unsold cab → 422; booked at
the server's price with a Cashfree session; 3 days held; with one cab left an overlapping package is "sold out"; signed
payment → confirmed, both emails, status shows the package; a cab booking still books and confirms; the earlier admin
test suites (23 and 26 checks) still pass. In the browser, the form opens Cashfree's sandbox checkout for ₹2,850.
Not done: a real UPI payment for a package from the browser.

Decided: **the package balance is paid to the driver at pickup** (cash/UPI), like cabs. Stock uses the package's start
place's area (the cab rule), applied without a question.

**Step 8 (experiences) done (9 Dec 2026).** `POST /api/bookings/` also takes
`{ kind: "experience", experience, package, selection, date, customer }`. The server prices it from the database with the
page's own maths (`features/experiences/pricing.ts`); a group size with no price is refused (the page sends those to the
enquiry form). Paid in full; no cab, no stock, no time (`pickupTime` is empty); booked from tomorrow up to a year ahead.
The snapshot's `vehicle` is now optional and an `experience` part was added; emails, admin list / detail / Dashboard and
the return page show the experience, its package and the number of people (a booking now has a `title`: the route, the
package or the experience; a missing time shows only the date). On the page, any "Book now" with a priced pick opens a
**booking drawer** (date, name, phone, email, note, "Pay ₹total", `experience-booking.tsx`); the enquiry popup skips
links marked `data-book-online`. The price ticket's "Reserve now, pay later" now says "Book and pay online".

Checked on a production build (12 checks): today / unknown experience / unknown package / a group size with no price /
no tickets → 422; per-unit (2 adults + 1 child = ₹2,400) and group (₹5,500) booked in full with a Cashfree session, no
cab held, no time; signed payment → confirmed; the status shows the experience and 3 people. The emails for all three
kinds were built and read directly. In the browser: pick → "Book now" → the drawer (only it; the enquiry popup
used to open behind it, fixed) → Cashfree's sandbox checkout for ₹1,800.
Found while testing: the customer email failed once because **a worker started before the change was running old code**
(the same lesson as in 7c: restart `npm run worker` after pulling).

Decided in step 8: **no daily limit** for experiences for now; **paid in full** online.

**Step 9a (tour prices as numbers) done (9 Dec 2026).** A tour's `price.tiers[].amount` is now a whole-rupee **number**
(`null` = not priced yet, not shown) instead of text. `tourSchema` (`src/content/tours/schema.ts`) checks it and
`formatAmount()` writes it as "38,750"; the tour card (`toCard`), the booking box, the admin list and the structured data
use it. The admin tour editor has a number field (₹, whole rupees); typing text is refused with "Enter a number."
All 93 tour files in `src/content/tours/` and the test database were converted (207 prices; the importer and sync
script follow the new shape, so the client's database gets numbers too).

Readings the user approved: `1000/-` → ₹1,000 (5 tours), `3500/-` → ₹3,500 (bungee jumping), `40.450` → ₹40,450 (6 Days
Majestic Meghalaya Tour, Premium; the client should confirm it). Compared with before: **197 of 207 price lines read
exactly the same**; the other 10 are those 7 and 3 plain prices that gained a comma ("3500" → "3,500"). The structured
data for the Majestic tour used to read the Premium price as ₹40.45; it now says ₹40,450.
Checked on a production build: tour pages, the listing, a saved text price (422) and a saved number (200); every tour
file passes the schema.

**Step 9b (tours bookable) done (9 Dec 2026).** `POST /api/bookings/` also takes
`{ kind: "tour", tour, tier, tierName, date, adults, children, customer }` (`priceTour()` in `bookings.service.ts`).
The server reads the tour fresh from the database and works out the price: the chosen tier's price per person ×
(adults + children). The tier is named by its place in the tour's price list **and** its name; if the list changed since
the page loaded the customer is asked to reload, never charged a different price. Adults and children are limited by the
tour's own form limits (20 / 15); start date from tomorrow up to a year ahead; no cab, no stock, no daily limit.
The saved snapshot has a `tour` part (title, duration, tier, price per person, people) and `travellers`; all days of the
trip are saved (from "N Days"), so the sweep marks the booking completed the day after the tour ends. Emails, return page,
admin list / detail and Dashboard show the tour; the balance reads "to pay before the trip" / "Balance to collect".
On `/tours/<slug>/` the price box has **Book online** (opens a drawer: date, adults, children, contact, a live total with
the advance and balance, "Pay ₹X advance", `tour-booking.tsx`); "Send enquiry" stays. A tour with no priced tier stays
enquiry-only (8 tours). Where Book online shows, the "Package price may vary" note is replaced by the advance line.

Checked against the running site and the sandbox: 2 adults + 1 child on Standard = 3 × ₹21,700 = ₹65,100, advance
₹19,530, balance ₹45,570, with a Cashfree session; wrong tier name, past date, 21 adults, an unpriced tour and an unknown
tour → 422; the confirmed booking's return page and both emails read correctly; the form in the browser opens Cashfree's
sandbox checkout. Test bookings deleted afterwards. Not done: a real sandbox UPI payment for a tour (the payment path is
the shared one used by cabs, packages and experiences).

Decided in step 9b: **30% advance** online (`TOUR_PART_PERCENT` in `bookings.schema.ts`, in code, not an admin setting),
the office collects the balance before the trip; **no limit per date**; **children charged like adults**; **every priced
tier is bookable at the price shown** (the client fixes real prices in the admin; the odd "40.450" reading still needs
their confirmation). A cancellation policy for tours comes with step 6.

### Decisions that come up (asked when we reach them)

| Phase | Question |
|---|---|
| 7 | Package part payment: the balance is "paid before the trip starts" (D4). How: cash / UPI to the driver at pickup like cabs, or a payment link from the office later? |
| 7 | Which area's stock does a package use: its start place's (e.g. Shillong → Meghalaya)? |
| 8 | Experiences have no stock today: unlimited bookings per date, or a daily limit per experience? |
| 8 | Experiences: pay in full, or a part payment like cabs (which %)? |
| 9a | The odd tour prices ("40.450", "3500/-"): what they should be (the client decides; listed by the script) |
| 9b | Tours: pay in full or part (%), and is there a limit per date? Which tier names and prices does the client really sell? |

## 8. Decisions needed

| # | Question | Suggested |
|---|---|---|
| D1 | Move the cab fares (`data.json`) into the database before bookings? | Yes. Bookings point to cab types, and the admin must edit fares and stock |
| D2 | What does one unit of stock mean? | One cab of a type, in a service area, for each calendar day the trip touches (round trip 12–14 Dec = 3 days). Hourly and airport also take the whole day, for simplicity |
| D3 | Is email required to book? (It is optional in the Review sheet today.) | Required, since the confirmation is emailed. Phone stays required too |
| D4 | Part payment: how is the balance paid? | Cabs: cash to the driver (as the screen says). Packages: "before the trip starts", so do we send a Cashfree payment link from the admin, or collect it in person? |
| D5 | Cancellation and refund policy, in numbers | e.g. free until 24 h before (full refund), after that the advance is kept. Who can cancel: only the office at first (customer calls), or also the customer through a link in the email? |
| D6 | Where does the site run in production? | **Decided 8 Dec 2026: VPS.** VPS (the code assumes nginx). Needed for the BullMQ worker and Redis. If it's Vercel, choose a hosted Redis + a different worker plan |
| D7 | Redis: self-hosted on the VPS or managed (Upstash / Redis Cloud)? | Self-hosted on the same VPS is cheapest. Managed is less to look after. BullMQ needs a Redis that allows blocking commands (Upstash works on paid plans with the TCP URL) |
| D8 | Paid after the hold ran out, and the cab is gone meanwhile? | Order expiry = hold end makes this rare. If it still happens: confirm anyway if stock is free, otherwise refund in full automatically and email an apology + phone number |
| D9 | Bookings taken by phone or WhatsApp: do they go into the system? | Later: admin "add booking" marked as paid offline, so stock stays correct |
| D10 | GST invoice / receipt PDF with the email? | Not at first; a clear email receipt with the booking ref and Cashfree payment id |
| D11 | Fare shown on the old page text differs from the booking box (MOVE_PLAN.md) | Client confirms the real fares before launch |
| D12 | SMS / WhatsApp confirmation as well as email? | Email first; WhatsApp later through a provider |

---

## 9. Edge cases

**Payment**
- **Webhook sent more than once, or out of order** (FAILED then SUCCESS when the customer retries in the same order). Dedupe by payment id. Any SUCCESS confirms; a FAILED never cancels a booking that can still be paid.
- **Webhook never arrives.** The reconcile job asks Cashfree.
- **The customer pays, then closes the tab.** The webhook still confirms, and the email tells them.
- **UPI stays "pending" for minutes.** Keep the booking `pending_payment`. The order expiry decides. A late success after expiry goes to D8.
- **Amount in the webhook doesn't match the order.** Don't confirm. Flag it in the admin and alert the office.
- **Fake webhook** (bad signature, old timestamp). Reject with 401 and log it.
- **The customer pays twice for one booking** (two tabs). The second payment is refunded automatically.
- **Cashfree is down when the order is created.** Release the hold at once and show "call us" with the phone number. No half-made booking is left behind.

**Booking and stock**
- **Two people take the last cab at the same moment.** The row lock / transaction in step 2 decides; the loser sees "sold out, try another cab".
- **Double click on Pay.** `submissionId` is unique, so the same booking comes back.
- **The fare changed between search and Pay** (admin edited it). The server re-works the fare. If it differs, show the new price and ask again, never charge silently.
- **The pickup is no longer allowed by the time they pay** (2-hour notice passed while on the form). Refuse at booking time with a clear message.
- **Times:** everything is India time; dates are stored as text `YYYY-MM-DD` like the enquiries, so no day shifts.
- **Abuse: someone holds every cab without paying.** Rate limit `POST /api/bookings` per IP and phone, and keep holds short (15 min).
- **Experience with no price for the group size** (the picker says "ask for a quote"). No Pay button; it stays an enquiry.
- **Taxi package with more adults than seats.** Already blocked in the form; the server checks it too.

**Email and queue**
- **Redis down / worker stopped.** Bookings still work. The sweeper sends the emails once it's back.
- **Email bounces or the address has a typo.** The booking is still confirmed. The office sees "email failed" in the admin and calls.
- **Resend sandbox sender** (`resend.dev`) only delivers to the account owner. The client's domain must be verified before launch.

**Refunds**
- **Refund requested twice.** Our own `refund_id` per refund stops a double refund.
- **Refund fails at Cashfree.** It shows as failed in the admin with the reason, and can be retried.
- **Partial refunds** add up to at most what was paid.

**Security**
- Cashfree keys and `REDIS_URL` live only in server env and are never logged or sent to the browser.
- The webhook route reads the raw body (no JSON parsing before the signature check) and is left out of the admin CSRF/Origin check.
- The booking status page `/booking/<ref>/` shows only what's needed (no full phone or email), or needs the phone number to view.
