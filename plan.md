# Kajaawa backend plan

This file tracks the backend work: what is being built, which files were added or changed, and how.
Update it with every backend change.

**Rule:** Claude never pushes to GitHub. The owner pushes by hand. Reading the repo is fine.

---

## 1. In development now

| Feature | Status | Notes |
|---|---|---|
| Project analysis and folder plan | Done (3 Dec 2026) | No app code changed |
| Feature folders: `components/` + `server/` | Done (3 Dec 2026) | Files moved; no feature behaviour changed |
| Phase 2: save enquiries | Both forms save to MongoDB, tested on the real database | No cab form on any page until the owner confirms its design; test with Postman. Admin email on each new enquiry (Resend) done; one real send made. Left: shared rate limit |
| Phase 1: backend foundation | In progress | MongoDB connection, error handling and health route done. Left: logger, indexes, tests, CI |
| Phase 3: admin foundation | Done (4 Dec 2026): steps 1–7, including the audit log | Restart `npm run dev` once (stale service modules). Next: owner decides (content into MongoDB, cab bookings, …) |
| Database switch: MongoDB → PostgreSQL (Neon) + Prisma | Step 1 done (5 Dec 2026): Prisma set up and connected. Step 2: the six tables created in Neon (migration `init`). Step 3: login on PostgreSQL. Step 4: staff on PostgreSQL. Step 5: enquiries on PostgreSQL. Step 6: cab enquiries on PostgreSQL. Step 7: audit log on PostgreSQL. **Done (5 Dec 2026):** every feature on PostgreSQL, MongoDB removed, production build passes, full test on the owner's running server passes | Owner: fix `ADMIN_EMAIL` in `.env.local` (see the step 10 entry), remove the `MONGODB_*` lines in this order: auth + staff, enquiries + cab enquiries, audit, experiences, then both scripts. MongoDB keeps working until every service has moved |
| Phase 7 (early): content into the database (PostgreSQL + Prisma) | Experiences done (4 Dec 2026, moved to PostgreSQL 5 Dec). Destinations done (5 Dec 2026). Tours done (5 Dec 2026), steps 1–11 and 13: model, zod schema, import, service, every page and card that shows tours reads the database, the proxy 404s unpublished tours, `tours` permissions and audit, admin API, shared block editor, admin list / edit / add screens, full test. Step 12 (clean-up) is on hold on purpose: the JSON files and `src/content/tours.ts` stay until the client's database has been filled from them. | Owner's database is for testing only; the JSON files in `src/content` are the source and `npm run content:import` fills any database (the client's at launch). Cab pages in progress (7 Dec 2026): step 1 done (model, zod schema, import); step 2 done (service with cached reads; `/cars/`, `/cars/<slug>/` and `/cab-search/` read the database); step 3 done (destinations, search, sitemap, the cab enquiry check, the proxy's cab list and redirects all read the database; nothing reads the cab JSON any more). step 4 done (permissions, audit, admin service and API for cab pages, the /cars/ page, the cab form and redirects; tested through the API). step 5 done (admin screens for cab pages, the /cars/ page, the form options and redirects; tested in the browser). Cab pages are fully editable from the admin. Clean-up of `src/content/cabs.ts` and the cab JSON waits, like tours, until the client's database is filled. Next: other pages (guides, blog, places), then home settings. Then other pages, home settings. Later: tours step 12 clean-up after the import into the client's database, then cab pages, other pages, home settings |

---

## 2. Where the project stands (3 Dec 2026)

**Checks:** type check, lint and production build all pass. There are no automated tests.

### What works

- Public pages: home, tours (93), cab pages (14), old-site pages (79), and the Meghalaya destination, experiences and taxi package pages.
- Old WordPress links and photos redirect to their new addresses (`src/proxy.ts`).
- Cab search calculates fares on the server.
- `POST /api/enquiry/` and `POST /api/cab-enquiry/` check the input, limit spam, and save to MongoDB (`enquiries`, `cab_enquiries`). WordPress is no longer used by any form.

### What is missing

| Area | Today |
|---|---|
| Database | None. All content is JSON in `src/content/`. |
| Enquiries | Emailed through WordPress only. Nothing is saved. |
| Cab booking | "Pay Now" checks the form in the browser, then says to call or WhatsApp. No request reaches the server. |
| Taxi package booking | Same. The "customize" form opens WhatsApp. |
| Experience booking | Price is worked out in the browser, then sent as an ordinary enquiry. |
| Payments | None. |
| Cab stock | `available()` ignores the date, so a cab never sells out because of bookings. |
| Admin and login | None. |
| Sample data | Destinations, experiences, taxi packages and cab fares need real values before launch. |

### Problems to handle

1. **Enquiries depend on WordPress.** If the old site is turned off, the forms stop working.
2. **`src/proxy.ts` reads page names from JSON at build time.** A page added in the admin would return 404 until this changes. Attractions are also hardcoded to Meghalaya.
3. **Spam limits and duplicate checks live in memory.** A restart clears them, and two identical requests at the same moment can both be sent.
4. **Tours are old-site copies.** Prices are text, so tours cannot be booked until they have number prices.
5. No `error.tsx`, `.env.example`, tests, CI or security headers. `.gitignore` also ignores `.env.example`; add `!.env.example`.
6. `README.md` is out of date (for example, it says Lenis is used).

### Good parts to keep

- Pages read data through `src/content/*` functions, so most pages will not change when a database replaces the JSON.
- Each feature already keeps its server code in `features/<name>/server/`.
- Forms share one zod schema between browser and server.
- Fares come from server data, which the future booking API can reuse.

---

## 3. Target folder structure

One Next.js app holds both frontend and backend. A separate Express server would add a second deploy and a second copy of the types, with no clear benefit yet.

`NEW` = to be added. Everything else exists.

```text
Kajaawa/
├─ plan.md
├─ .env.example                     NEW  variable names only, no secrets
├─ .github/workflows/ci.yml         NEW  type check, lint, test, build
├─ scripts/db/                      NEW  create indexes, database changes
├─ tests/                           NEW  unit/, integration/, e2e/
├─ scripts/
│  ├─ sync-*.mjs                         copy content from WordPress
│  └─ seed/                         NEW  load JSON into the database
└─ src/
   ├─ proxy.ts                           redirects and 404s
   ├─ app/                               routes only, no business logic
   │  ├─ (existing public pages)         stay where they are
   │  ├─ admin/                     NEW  login, bookings, enquiries, content
   │  └─ api/
   │     ├─ enquiry/
   │     ├─ cab-enquiry/
   │     ├─ bookings/               NEW  create a booking
   │     ├─ payments/webhook/       NEW  payment provider calls this
   │     ├─ auth/                   NEW
   │     ├─ cron/                   NEW  release unpaid holds, retry emails
   │     └─ health/                 NEW
   ├─ features/
   │  ├─ enquiry/
   │  │  ├─ components/                  UI
   │  │  ├─ enquiry.schema.ts            shared by browser and server
   │  │  └─ server/
   │  │     ├─ enquiry.service.ts        business logic
   │  │     └─ enquiry.model.ts           database schema
   │  ├─ cab-booking/
   │  │  └─ server/                 NEW  create booking, stock, repo
   │  ├─ experiences/
   │  │  └─ server/                 NEW
   │  ├─ bookings/                  NEW  shared booking states and records
   │  ├─ payments/                  NEW
   │  ├─ notifications/             NEW  email, WhatsApp
   │  └─ admin/                     NEW  admin screens and actions
   ├─ content/                           data access for pages (JSON now, database later)
   ├─ server/                       NEW  shared backend tools, server-only
   │  ├─ db/                             database client (server only): prisma.ts; mongodb.ts until the switch ends
   │  ├─ auth/                           sessions, roles
   │  ├─ http/                           errors, request checks
   │  ├─ integrations/                   payment, email, storage, WordPress
   │  ├─ rate-limit.ts
   │  └─ logger.ts
   ├─ config/                            env variables (checked with zod)
   ├─ ui/
   └─ motion/
```

### Feature folder layout

```text
features/tours/
├─ components/              UI
├─ server/                  runs only on the server
│  └─ tours.service.ts      business logic and Prisma calls (tables: prisma/schema.prisma)
├─ tours.schema.ts          zod checks, shared by browser and server
└─ tours.types.ts           types
```

Add each file when the feature needs it. An empty `components/` or `server/` holds a `.gitkeep` so git keeps the folder; delete it once a real file is there.

### Rules

- **Request path:** `app/api route → feature schema → service → database`.
- Only `*.service.ts` files and `src/content/` providers query the database.
- Only `src/config/` reads `process.env`.
- Everything in a `server` folder imports `server-only`.
- The server recalculates every price. It never trusts a price from the browser.
- Store money as whole paise and times in UTC; show times in India time.
- Admin access is checked inside each action and query, not only in `proxy.ts`.
- `cacheComponents` is on. Cached content uses `"use cache"` + `cacheTag`; admin saves refresh that tag. Session reads stay out of the shared cache. Read `node_modules/next/dist/docs/` first.

### Admin foundation (agreed 4 Dec 2026; all 7 steps built)

The owner's structure, plus enquiry screens, an audit log, an admin root layout, the proxy/robots changes, and three fixes (marked **fix**). `NEW` everywhere below.

```text
scripts/
  create-admin.ts                 creates the FIRST admin (role "admin"); asks for the password in the terminal

src/
  server/                         shared tools, no database access
    auth/
      password.ts                 hash / verify with Node's built-in scrypt (no package)
      session.ts                  session COOKIE only: set, read, clear (fix 3: no database calls here)
      permissions.ts              PERMISSIONS list + labels, hasPermission(user, p); pure, no database
    utils/
      rate-limit.ts               moved from features/enquiry/server/request-guards.ts; also limits logins

  features/
    auth/
      auth.schema.ts              zod: login, change password
      components/
        login-form.tsx
        change-password-form.tsx
      server/
        user.model.ts             collection admin_users
        session.model.ts          collection admin_sessions
        auth.service.ts           login, logout, getSessionUser, changeOwnPassword
        guards.ts                 requireUser, requirePermission, requireRole (page versions redirect;
                                  API versions throw 401/403 and check Origin). Fix 2: lives here, next to
                                  the models, so src/server never imports a feature
    staff/                        staff management (admin role only)
      staff.schema.ts             zod: create staff, update permissions / role / active
      components/
        staff-table.tsx
        staff-form.tsx
        permission-picker.tsx     checkboxes grouped by section, View / Edit
      server/
        staff.service.ts          createStaff, updateStaff, setActive, resetPassword + safety rules
    admin-shell/
      components/
        admin-sidebar.tsx         shows only the sections the user may see
        admin-header.tsx          user menu, logout
    audit/                        ADDED
      server/
        audit.model.ts            collection audit_log
        audit.service.ts          recordAudit(); called by every admin change
    enquiry/server/enquiry.service.ts      ADDED: listEnquiries, getEnquiry, updateEnquiry (status, note)
    cabs/server/cabs.service.ts            ADDED: the same three for cab enquiries
    (enquiry and cabs also get components/ for the admin table and detail view)

  app/
    admin/
      layout.tsx                  ADDED: noindex, no public header/footer
      login/page.tsx
      (panel)/
        layout.tsx                requireUser() inside <Suspense> → sidebar + header
        page.tsx                  dashboard: counts of new enquiries
        account/page.tsx          change own password (also the forced first-login page)
        enquiries/page.tsx        ADDED: list, filter by status, pages
        enquiries/[id]/page.tsx   ADDED: detail, status, note
        cab-enquiries/page.tsx    ADDED
        cab-enquiries/[id]/page.tsx ADDED
        staff/                    requireRole("admin")
          page.tsx                list
          new/page.tsx            add staff
          [id]/page.tsx           edit permissions, deactivate, reset password
    api/admin/
      auth/login/route.ts
      auth/logout/route.ts
      account/password/route.ts
      staff/route.ts              POST create
      staff/[id]/route.ts         PATCH permissions / active / role
      staff/[id]/password/route.ts POST reset to a new temporary password
      enquiries/[id]/route.ts     ADDED: PATCH status / note
      cab-enquiries/[id]/route.ts ADDED: PATCH status / note

  proxy.ts                        ADDED: let /admin/ through (today "/:page" turns it into a 404);
                                  no session cookie → /admin/login/ (quick check only, no database)
  app/robots.ts                   ADDED: Disallow /admin/
```

**Request path:** API route → `requirePermission` / `requireRole` (API version) → feature schema → service → database. Pages call the page versions. Services that return admin data also check the user, so a page that forgets cannot read it.

**Permissions (first list):** `enquiries:view`, `enquiries:edit`, `cab_enquiries:view`, `cab_enquiries:edit`. The `admin` role has every permission and manages staff; `staff` has only what is ticked. New sections (content, bookings) add their own pairs.

**Collections:**

| Collection | Fields |
|---|---|
| `admin_users` | `email` (unique, lower case), `name`, `passwordHash`, `role` (`admin` / `staff`), `permissions[]`, `active`, `mustChangePassword`, `lastLoginAt`, `passwordChangedAt`, timestamps |
| `admin_sessions` | `tokenHash` (unique), `userId`, `expiresAt` (TTL index: MongoDB deletes expired rows), `lastSeenAt`, `ip`, `userAgent` |
| `audit_log` | `userId`, `action` (e.g. `enquiry.status`), `target` (type + id), `before`, `after`, `at` |

**Sessions:** a random 32-byte token in an httpOnly cookie; only its SHA-256 hash is stored. Lasts 7 days. Logout, deactivation and a password change delete the user's sessions. `getSessionUser` uses React `cache()` (one lookup per page render) and checks the database on every request. Not `"use cache: private"`: that can keep a logged-out user in the browser's router cache for minutes. Anything reading the session sits inside `<Suspense>`.

**Security:**
- Fix 1 (CSRF): API routes are not protected like Server Actions. The API guards reject a request whose `Origin` is not this site, and the cookie is `sameSite: strict`, `secure` in production.
- Login: same error for a wrong email and a wrong password; rate limited per IP and per email.
- Temporary passwords set `mustChangePassword`; until it is changed, every page sends the user to `account/`.
- Staff safety rules: you cannot deactivate yourself or change your own role, and the last active admin cannot be removed or demoted.

**Not in the foundation:** content editing, image uploads, password-reset email, two-factor login.

**Build steps:**
1. `password.ts`, `session.ts`, `permissions.ts`, user and session models, `auth.service.ts`, `guards.ts`
2. `scripts/create-admin.ts`, first admin login
3. Login, logout, admin layouts, `proxy.ts` and `robots.ts`, admin-shell
4. Account page: change password, forced first-login change
5. Staff management
6. Enquiry and cab enquiry lists and detail pages
7. Audit log on every change

---

## 4. Build order

| Phase | Work | Done when |
|---|---|---|
| 1. Foundation | MongoDB connection, indexes, env checks, errors, logger, health route, CI | App connects to the database and tests run |
| 2. Enquiries | Save every enquiry, then send the email; keep WordPress as an optional sender; shared rate limit | An enquiry survives a failed email |
| 3. Admin login | Login, roles and permissions, staff management, enquiry lists, audit log | Staff can see and update enquiries |
| 4. Cab bookings | Booking API, stock per date, 15-minute hold, server fares | Two people cannot take the last cab |
| 5. Payments | Order, signed webhook, part/full payment, refunds | Only a verified payment confirms a booking |
| 6. Packages and experiences | Reuse booking and payment code | Both can be booked online |
| 7. Content admin | Move JSON to the database, image uploads, fix proxy page names | New pages appear without a rebuild |
| 8. Launch | Real data, security headers, backups, monitoring, load test | Launch checklist passes |

Booking states: `pending_payment → confirmed → completed`, or `expired` / `cancelled`. Payments and refunds have their own records and states.

First collections: `enquiries`, `outbox`, `admin_users`, `admin_sessions`, `customers`, `vehicles`, `routes`, `fares`, `service_areas`, `bookings`, `cab_holds`, `payments`, `refunds`, `audit_log`.

---

## 5. Decisions needed

PostgreSQL (Neon) + Prisma is decided (5 Dec 2026) and replaces MongoDB. The other rows are suggestions.

| Choice | Suggested | Why |
|---|---|---|
| Database | **PostgreSQL on Neon (decided 5 Dec 2026, replaces MongoDB)** | Owner's own Neon project for testing. At launch only `DATABASE_URL` / `DIRECT_URL` change to the client's PostgreSQL, then `npm run db:deploy`, `content:import`, `admin:create`, and only then `npm run build` (the content pages need at least one published record each to build, see 7 Dec 2026, stale content). Transactions and row locks stop cabs being double-booked |
| Database code | **Prisma 7 (decided 5 Dec 2026)**, called directly in `*.service.ts` | Owner's choice: calls close to Mongoose, no SQL written by hand. Standard `pg` adapter, not a Neon-only driver, so any PostgreSQL host works. Zod still checks form input |
| Payments | Razorpay | Supports UPI and cards in India |
| Admin login | **Own auth (decided)**: scrypt passwords, sessions in MongoDB, roles + permissions | A few staff and no public sign-up; no extra package. Two-factor login and password-reset email can be added later |
| Email | Resend or the client's SMTP | Removes the need for WordPress mail |
| Images | Cloudinary or S3 storage | Photos should not be stored in MongoDB |
| Hosting | Keep the VPS + nginx setup the code mentions | Confirm this is the real host |
| Customer accounts | No, guest checkout first | Less to build |

---

## 6. Change log

Copy this block for each feature:

```text
### YYYY-MM-DD: Feature name
Status:
Approach:
New files:
Changed files (what and why):
Database / env changes:
Tested:
Left to do:
```

### 2026-12-03: Project analysis
- **Status:** Done
- **Approach:** Read the routes, API code, booking code and data providers; ran type check, lint and build.
- **New files:** `plan.md`
- **Changed files:** none. (`package-lock.json` was already modified before this work.)
- **Database / env changes:** none
- **Tested:** type check, lint and build pass. Pages were not clicked through in a browser, and no real enquiry was sent.
- **Left to do:** agree on section 5, then start phase 1.

### 2026-12-03: Feature folders
- **Status:** Done
- **Approach:** Moved files with a script that also rewrote the imports. UI goes in `components/`, server code in `server/`, and code used by both sides stays at the feature root.
- **New files:** `enquiry/enquiry.types.ts` (the `EnquiryResponse` type, taken out of `enquiry.schema.ts`) and `.gitkeep` files in empty folders.
- **Moved:** 90 files, mainly UI files into `components/`. Renames:
  - `enquiry/server/submit-enquiry.ts` → `enquiry.service.ts`
  - `cabs/server/submit-cab-enquiry.ts` → `cabs.service.ts`
  - `cabs/cab-enquiry.schema.ts` → `cabs.schema.ts`
  - `cab-booking/review-types.ts` → `cab-booking.types.ts`
- **Moved into `pages/server/`:** `rss.ts` and `legacy-metadata.ts`.
- **Changed files:** imports in pages, API routes and features.
- **Owner added:** `src/lib`, `src/server`, `src/app/admin`, `src/features/admin`, `src/features/enquiry/components` (all were empty).
- **Database / env changes:** none
- **Tested:** type check, lint and build pass. 12 pages return 200, an unknown tour returns 404, and both form APIs reject empty input with 422.
- **Left to do:** backend foundation.

### 2026-12-03: Database changed to MongoDB
- **Status:** Decided; nothing installed
- **Approach:** MongoDB replaces Supabase. The folder layout stays the same. Login and image storage now need their own tools, because MongoDB does not include them.
- **New files:** none
- **Changed files:** `plan.md`
- **Database / env changes:** `MONGODB_URI` and `MONGODB_DB_NAME` will go in `.env.local`
- **Left to do:** owner adds the connection string, then the backend foundation starts.

### 2026-12-03: MongoDB connection
- **Status:** Done
- **Approach:** The app shares one connection, opened when first needed. If connecting fails, the next request tries again. It gives up after 5 seconds. Only `*.repository.ts` files should import it.
- **New files:** `src/server/db/mongodb.ts` (created by the owner; code added)
- **Changed files:**
  - `src/config/server-env.ts`: reads and checks `MONGODB_URI` and `MONGODB_DB_NAME`
  - `package.json`, `package-lock.json`: added `mongodb` 7.9.1
- **Database / env changes:** moved `src/.env.local` to the project root, where Next.js reads it. Nothing was written to the database.
- **Tested:** connected to the real database `kanjawa-dev` using a temporary route, since deleted. Type check, lint and build pass. The build also works without `.env.local`. The connection string is not in the browser files.
- **Left to do:** rest of phase 1.

### 2026-12-03: Connection changed to Mongoose
- **Status:** Done. Replaces the connection code in the entry above.
- **Approach:** `connectDb()` opens one shared Mongoose connection when first needed. If connecting fails, the next request tries again. It gives up after 5 seconds.
- **New files:** none
- **Changed files:**
  - `src/server/db/mongodb.ts`: rewritten with Mongoose
  - `package.json`, `package-lock.json`: removed `mongodb`, added `mongoose` 9.13.2
- **Database / env changes:** none. Mongoose installs `mongodb` for its own use; our code must not import it.
- **Tested:** connected to `kanjawa-dev` using a temporary route, since deleted. A wrong address fails after about 5 seconds and the home page still loads. Type check, lint and build pass.
- **Left to do:** rest of phase 1.

### 2026-12-03: Shared API errors, responses and health route
- **Status:** Done
- **Approach:** Routes wrap their code in `withErrorHandler`. Code throws `ApiError`, and the wrapper turns it into one standard response.
- **New files (by the owner, then fixed):**
  - `src/server/utils/api-error.ts`: added `SERVICE_UNAVAILABLE`, the three enquiry codes, `rateLimited()` and `serviceUnavailable()`
  - `src/server/utils/api-response.ts`: can send the `Retry-After` header
  - `src/server/utils/with-error-handler.ts`: lets `redirect()` and `notFound()` work; returns 503 when the database is down
  - `src/app/api/health/route.ts`: hides private details and fails if there is no database to check
- **Changed files:** none outside the new files
- **Database / env changes:** none
- **Tested:** in a separate copy, with the real database, two wrong addresses and no env file. Type check, lint and build pass.
- **Owner's decision:** no input helper. JSON, Zod and Mongoose errors in our own code can still look like user mistakes and are not logged.
- **Left to do:** the enquiry routes still use their own response code.

### 2026-12-03: Enquiry database schema
- **Status:** Done; nothing uses it yet
- **Approach:** Zod (`enquiry.schema.ts`) still checks the form. The new Mongoose schema decides how an enquiry is saved, and reuses the same limits.
- **New files:** `src/features/enquiry/server/enquiry.model.ts`
- **Changed files:** none
- **Database / env changes:** will use the `enquiries` collection. Nothing has been created yet.
- **Not saved:** `website`, the hidden field that catches bots.
- **Tested:** valid data is accepted and 9 kinds of bad data are rejected, without using the database. Type check, lint and build pass.
- **Left to do:** repository and service. The "no duplicates" rule needs a test on the real database. The cab form needs its own schema.

### 2026-12-03: One reply type for enquiries
- **Status:** Done
- **Approach:** `EnquiryResponse` is now another name for `ApiBody`, so the reply shape is defined once, in `api-response.ts`.
- **New files:** none
- **Changed files:** `src/features/enquiry/enquiry.types.ts`
- **Database / env changes:** none
- **Tested:** type check, lint and build.

### 2026-12-03: Enquiry form saves to MongoDB
- **Status:** Done
- **Approach:** No repository files. The service checks the form, limits spam and saves with Mongoose. Sending the same form twice saves it once.
- **New files:** `src/features/cabs/server/cf7-gateway.ts` (moved from enquiry)
- **Deleted files:** `enquiry-flow.ts` and `cf7-gateway.ts` in `src/features/enquiry/server/`
- **Changed files:**
  - `enquiry.service.ts`: saves to MongoDB; WordPress removed
  - `http.ts` and both form routes: use the shared errors and responses
  - `cabs.service.ts`: now holds its own WordPress code
  - `api-error.ts`: removed `NOT_CONFIGURED`, `UPSTREAM_REJECTED`, `UPSTREAM_UNAVAILABLE`, `OUTCOME_UNKNOWN`
  - `with-error-handler.ts`: shares its two database error checks
  - `server-env.ts`: removed the two enquiry WordPress settings
- **Database / env changes:** MongoDB created the `enquiries` collection and its indexes. It holds one test enquiry.
- **Tested:** both form APIs, the real database, a database that is down, and a fake WordPress for cabs. Type check, lint and build pass.
- **Left to do:** save the cab form in MongoDB, then delete its WordPress code. No one is notified of new enquiries yet.

### 2026-12-03: Enquiry service rewritten
- **Status:** Done
- **Approach:** Uses the owner's version, which lists every saved field. Keeps the call-or-WhatsApp message when the database is down, and the wait time when there are too many enquiries.
- **New files:** none
- **Changed files:**
  - `enquiry.service.ts`: `submitEnquiry` is now `createEnquiry` and returns `{ id, message }`
  - `src/app/api/enquiry/route.ts`: sends only the message, so bots can't tell they were caught
- **Database / env changes:** one more test enquiry
- **Tested:** real database, repeated form, bot, bad form, too many forms, database down. Type check, lint and build.
- **Left to do:** cab form.

### 2026-12-03: Calendar fixes
- **Status:** Done
- **Approach:** The calendar opened behind the popup. It now opens in front. Dates in the first week also sat under the wrong weekday; each day now has a fixed width.
- **New files:** none
- **Changed files:** `src/ui/date-picker.tsx` and `src/features/cab-booking/components/fields.tsx`
- **Database / env changes:** test enquiry only
- **Tested:** in a browser: popup calendar on desktop and phone size, taxi package calendar, and the full enquiry form. Type check, lint and build.
- **Known problem:** in `npm run dev`, some pages (tours, cars, about) came back empty. Fixed on 4 Dec, see "Blank pages in dev".

### 2026-12-03: Shared request file
- **Status:** Done
- **Approach:** Both form routes read the request with `readJsonBody` and `getClientIp`.
- **New files (by the owner):** `src/server/http/request.ts`
- **Deleted files:** `src/features/enquiry/server/http.ts`
- **Changed files:** `src/app/api/enquiry/route.ts` (by the owner) and `src/app/api/cab-enquiry/route.ts`
- **Database / env changes:** one more test enquiry
- **Tested:** both form APIs, with a fake WordPress for cabs. Type check, lint and build.
- **Left to do:** save the cab form in MongoDB.

### 2026-12-04: Blank pages in dev
- **Status:** Done
- **Cause:** not the move into `components/`. In `next dev` (Next 16.4.6), any URL caught by a `src/proxy.ts` matcher written with a trailing slash (`/:page/`, `/tours/:slug/`, `/cars/page/:n/` …) got an empty `200` reply. The proxy never ran for it, and nothing was logged. That covered almost every page except `/`. Matchers without a trailing slash (`/`, `/wp-content/uploads/:path*`, the sitemap one) already worked. The production build was not affected.
- **Approach:** wrote the matchers without the trailing slash (`/tours/:slug`, `/:page` …). Next matches them against the path minus its trailing slash, so the same URLs still reach the proxy. `trailingSlash: true` and all URLs stay the same. `/:page` now also catches files like `/favicon.ico`; the proxy lets those through unchanged.
- **New files:** none
- **Changed files:** `src/proxy.ts`: matcher patterns, plus a comment on why
- **Database / env changes:** none
- **Tested:** 22 URLs on both `next dev` and `next start`: pages, tour and cab pages, an unknown tour (404), an unknown page (404), old-site redirects (`/tours/page/1/`, `/cars/page/2/`, `/?p=37`, `/sitemap_index.xml`), favicon and robots. Dev and production give the same codes. Type check, lint and build pass.
- **Left to do:** save the cab form in MongoDB.

### 2026-12-04: Cab enquiry database schema
- **Status:** Done; nothing uses it yet
- **Approach:** Same pattern as `enquiry.model.ts`. Zod (`cabs.schema.ts`) still checks the form, including that each dropdown value is one of today's options in `content/cabs/form.json` and that the date hasn't passed. The Mongoose schema only checks the shape of the data, so an old cab enquiry still saves after the options change. Field names match the form (`pickup`, `drop`, `date`, `time`, `vehicle`, `name`, `email`, `countryCode`, `phone`, `page`), plus `status` (`new` / `contacted` / `closed`), `adminNote` and timestamps.
- **New files:** `src/features/cabs/server/cabs.model.ts` (`CabEnquiryModel`, `CAB_ENQUIRY_STATUSES`)
- **Changed files:** none
- **Database / env changes:** will use the `cab_enquiries` collection, unique index on `submissionId`, and `{ status, createdAt }` for the admin list. Nothing created yet.
- **Rules:** `date` is `YYYY-MM-DD` text; `time` is `08:15 AM` style; `phone` exactly 10 digits; `countryCode` like `+91`; dropdown values up to 100 characters; name and email limits from `CAB_LIMITS`; email saved in lower case.
- **Not saved:** `website`, the hidden field that catches bots.
- **Tested:** without the database: all 41 times, 204 country codes and every location and vehicle in `form.json` are accepted; 12 kinds of bad data are rejected. Type check, lint and build pass.
- **For the service:** the form allows `page: ""`, but the model needs 1–120 characters, so leave `page` out when it is empty.
- **Left to do:** rewrite `cabs.service.ts` to save with this model, then delete `cf7-gateway.ts`, the `ENQUIRY_CF7_*` settings and the in-memory `recallOutcome` / `rememberOutcome`. The "no duplicates" rule needs a test on the real database (Atlas must allow this computer's IP).

### 2026-12-04: Cab enquiry form saves to MongoDB
- **Status:** Done in code. Saving to the real database is **not tested yet**: Atlas refuses this computer's IP.
- **Approach:** Same steps as the enquiry form: validate (zod) → bot trap → rate limit → connect → save. A repeated `submissionId` (double click, retry) is answered with success and saved once, using the unique index instead of the in-memory memory of past answers. If the database is down the visitor gets a 503 with the call/WhatsApp number, and the error is logged as `[cab-enquiry]`.
- **New files:** none (model added in the entry above)
- **Deleted files:** `src/features/cabs/server/cf7-gateway.ts`
- **Changed files:**
  - `cabs.service.ts`: `submitCabEnquiry` (WordPress) is now `createCabEnquiry`, returns `{ id, message }`; `toCabDate` removed; an empty `page` is not saved
  - `src/app/api/cab-enquiry/route.ts`: sends only the message, like `/api/enquiry/`
  - `src/config/server-env.ts`: removed `ENQUIRY_CF7_ORIGIN` and `ENQUIRY_CF7_CAB_FORM_ID`
  - `request-guards.ts`: removed `recallOutcome` / `rememberOutcome` (no longer used)
  - `README.md`: env table now lists `MONGODB_URI` and `MONGODB_DB_NAME` instead of the old CF7 settings
- **Kept on purpose:** `cf7FormId` in `src/content/cabs/form.json`. It comes from `scripts/sync-cabs-snapshot.mjs` and `content/cabs.ts` requires it. It is not used for sending.
- **Database / env changes:** `ENQUIRY_CF7_*` can be deleted from any `.env` file (none in `.env.local`). The `cab_enquiries` collection and its indexes are created on the first save.
- **Tested:** on `next dev` with the database unreachable: empty form (422 with every field), bad JSON (400), past date and unknown vehicle (422 with those two fields), bot (200, nothing saved), valid form (503 with the phone number, cause logged). Type check, lint and build pass.
- **Left to do:** once Atlas allows this IP: send a real cab enquiry, send the same one twice (expect one document), check an empty `page` saves, and check the indexes. Then notify the admin of new enquiries.

### 2026-12-04: Cab enquiries tested on the real database; index fix
- **Status:** Done
- **Found:**
  1. **Duplicates were saved.** The same cab form sent twice made two documents, and `cab_enquiries` had no unique index. Mongoose builds indexes once, when a model is first loaded (`Model.init()` keeps that first attempt and never retries). The dev server first loaded the cab model while Atlas was refusing this IP, so the indexes were never built. Saving also never waits for indexes. The same could happen to `enquiries` after any start with the database down.
  2. **The cab enquiry form is not on any page.** `CabEnquiryForm` has not been rendered since commit `3f68ee1` ("Cab booking on the cab pages"). `/cars/` and `/cars/<slug>/` show the booking box instead. Only the API can be tested now.
- **Approach:** new `ensureIndexes(model)` in `src/server/db/mongodb.ts`. Both services call it after `connectDb()`. It builds the model's indexes once per server start and tries again on the next request if that fails. A failure is logged (`[db] Could not build indexes…`) but does not stop the save.
- **New files:** none
- **Changed files:** `src/server/db/mongodb.ts` (`ensureIndexes`), `cabs.service.ts` and `enquiry.service.ts` (call it)
- **Database / env changes:** `cab_enquiries` now has the unique `submissionId` index and `{ status, createdAt }`. It holds 3 test enquiries (name "Claude Test"). One extra duplicate test copy was deleted so the unique index could be built. `enquiries` already had its indexes.
- **Tested:** real database: valid form saved; name trimmed, email lower-cased, status `new`; the same form twice saves once; empty `page` left out; real `page` saved; health route says connected. Type check and lint pass.
- **Owner's decision:** no cab form on any page for now. The owner will confirm how it should look and work first. Test with Postman on `POST /api/cab-enquiry/`.
- **Left to do:** cab form design (owner), then the form on the page. Notify the admin of new enquiries.

### 2026-12-04: Email the admin about new enquiries (Resend)
- **Status:** Done. One real cab enquiry sent on 4 Dec (owner to confirm it arrived).
- **Approach:**
  1. An email problem never fails the form. The enquiry is saved first; `sendEmail` / `notifyAdmin` never throw, and log problems as `[email] …`.
  2. Sent with Next.js `after()`, so the visitor gets "Thank you" without waiting for Resend. Only a new save sends: bots and repeated forms do not. Resend `idempotencyKey` = `enquiry/<submissionId>` or `cab-enquiry/<submissionId>` as an extra guard.
  3. `replyTo` = the customer's email, so Reply in the inbox goes to the customer.
  4. Missing or wrong email settings → emails are skipped with one warning (names only, never values); forms still save. Settings are read on first send, so builds and pages stay quiet.
  5. Templates are plain HTML strings with inline styles, plus a plain-text copy. Every form value is HTML-escaped; line breaks are removed from the subject. Waits at most 15 s for Resend.
- **New files:**
  - `src/server/email/client.ts`: the Resend client, made on first use, or null when email is not set up
  - `src/server/email/send-email.ts`: `sendEmail()` and `notifyAdmin()` (to `ADMIN_EMAIL`)
  - `src/server/email/templates/layout.ts`: shared escaping, table layout, date, phone and link helpers
  - `src/server/email/templates/enquiry.ts`: `enquiryEmail()`: name, phone (call and WhatsApp links), email, travel date, travellers, tour link, message, received time (IST), id
  - `src/server/email/templates/cab-enquiry.ts`: `cabEnquiryEmail()`: route, pickup day and time, vehicle, name, phone, email, cab page link, received time, id
- **Changed files:**
  - `src/config/server-env.ts`: `getEmailEnv()` reads and checks `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_EMAIL` (comma list allowed)
  - `enquiry.service.ts`, `cabs.service.ts`: `after(() => notifyAdmin(…))` after a new save
  - `package.json`, `package-lock.json`: added `resend` 6.41.0
  - `README.md`: the three email settings
- **Database / env changes:** `.env.local` already holds the three settings (added by the owner). `EMAIL_FROM` uses `resend.dev`, which only delivers to the Resend account's own address: verify the client's domain in Resend before launch.
- **Tested:** offline: both templates render, a `<script>` name is escaped, line breaks in the message are kept and removed from the subject; settings missing → skipped with one warning; wrong settings → skipped, warning names each bad setting; invalid key → Resend's 401 logged, nothing thrown. On `next dev`: empty forms 422, bot 200 with no email. Type check, lint and build pass.
- **Real send (4 Dec):** one cab enquiry through `next dev` (`submissionId` 279a0ade…, saved once as `6b125407c4f5358e5d1db25e`). The visitor got 200 in 1.5 s; no `[email]` error was logged. The Resend key is send-only, so the API can't confirm delivery: check the `ADMIN_EMAIL` inbox and the Resend dashboard.
- **Added after the send:** a successful send now logs `[email] Sent <Resend id>` (id only, no customer details).
- **Left to do:** owner checks the email arrived and Reply goes to the customer; the general enquiry email has not been sent for real. Later: confirmation email to the customer, a shared rate limit, a verified sending domain.

### 2026-12-04: Admin foundation structure agreed
- **Status:** Planned only; no code
- **Approach:** the owner's structure (roles plus per-section View/Edit permissions; `features/auth`, `features/staff`, `features/admin-shell`; API routes under `app/api/admin/`), plus: enquiry and cab enquiry screens, an audit log, `app/admin/layout.tsx`, and the `proxy.ts` / `robots.ts` changes. Three fixes: API guards check `Origin` (CSRF) with a `sameSite: strict` cookie; guards live in `features/auth/server/` so `src/server` never imports a feature; `server/auth/session.ts` only handles the cookie. Own auth chosen over Better Auth. Full layout in section 3, "Admin foundation".
- **New files:** none
- **Changed files:** `plan.md` (sections 1, 3, 4 and 5)
- **Database / env changes:** none yet. Will add `admin_users`, `admin_sessions`, `audit_log`. No new env settings.
- **Left to do:** build step 1 when the owner says.

### 2026-12-04: Admin step 1 (part): models, passwords, session cookie, permissions
- **Status:** Done; nothing uses these yet. The auth service and guards are left out on the owner's request.
- **Approach:**
  - Passwords: Node's built-in scrypt (N = 2^15, r = 8, p = 1, about 32 MB and 100 ms each), 16-byte random salt. Stored as `scrypt$N$r$p$salt$hash`, so the cost can be raised later; `needsRehash()` says when. Checks compare in constant time and never throw. Passwords are normalized (NFKC) first. Rules: 12 to 128 characters (`PASSWORD_RULES`).
  - Permissions: roles `admin` (everything) and `staff` (only what is ticked); sections `enquiries` and `cab_enquiries`, each with View and Edit. Edit includes View. An inactive user may do nothing. `normalizePermissions()` cleans a list before saving.
  - Session cookie: random 32-byte token (base64url) in `kajaawa_admin_session`, httpOnly, `sameSite: strict`, `secure` in production, path `/`, 7 days. Only the token's SHA-256 hash goes in the database. A cookie that isn't shaped like a token is ignored.
  - Models: `admin_users` (unique lower-case email, `passwordHash` hidden from queries unless asked for, role, permissions, active, mustChangePassword defaulting to true, lastLoginAt, passwordChangedAt) and `admin_sessions` (unique tokenHash, userId, expiresAt with a TTL index, lastSeenAt, ip, userAgent).
- **New files:** `src/server/auth/password.ts`, `src/server/auth/permissions.ts`, `src/server/auth/session.ts`, `src/features/auth/server/user.model.ts`, `src/features/auth/server/session.model.ts`
- **Changed files:** `src/config/server-env.ts`: `isProduction` (for the secure cookie), so only `src/config` reads `process.env`
- **Database / env changes:** none yet. The collections are created on the first save.
- **Tested:** offline, 35 checks: hashing, wrong password, salt, NFKC, damaged and planted hashes, too-long passwords, rehash detection; every permission rule; token and hash shapes, 7-day expiry; both models accept good data and reject bad email, plain-text password, unknown role or permission, raw token instead of hash; `passwordHash` hidden; TTL index present. Type check, lint and build pass. **Not tested yet:** setting, reading and clearing the cookie, which only works inside a request; it gets tested with the login route.
- **Note:** `src/features/admin/` (owner-made, holds `.gitkeep` only) is not in the agreed structure. Left in place; delete it if not needed.
- **Left to do:** `auth.service.ts` and `guards.ts`, then step 2 (`create-admin` script).

### 2026-12-04: Admin step 1 (rest): auth service and guards
- **Status:** Done; no page or route uses them yet.
- **Approach:**
  - `auth.service.ts`: `login` (form check, limits, password check, session row, cookie), `logout` (deletes the row, always clears the cookie), `getSessionUser` (cookie → session row that hasn't expired → active user; React `cache()` per render, database checked every request), `touchSession` (`lastSeenAt`, at most every 5 minutes, API only), `changeOwnPassword` (needs the current password; clears `mustChangePassword`; logs out the user's other browsers, keeps this one).
  - Wrong email, wrong password and a deactivated account all answer 401 "Wrong email or password." An unknown email is still checked against a dummy hash, so it takes the same time.
  - Limits (in memory): 20 login attempts per IP and 5 failed logins per email per 15 minutes (a success clears the email count); 5 wrong current passwords per user per 15 minutes. Side effect: anyone can lock an account's logins for 15 minutes by failing 5 times; acceptable for now.
  - `guards.ts`: page versions `requireUser`, `requirePermission`, `requireRole` redirect (no session → `/admin/login/`, must change password → `/admin/account/`, no access → `/admin/`). API versions `requireUserApi`, `requirePermissionApi`, `requireRoleApi` throw 401/403 and run `assertSameOrigin`. `{ allowPasswordChange: true }` lets the account page and change-password API through. Next.js `forbidden()` is experimental, so it is not used.
  - `assertSameOrigin` (CSRF): for POST/PATCH/DELETE, refuses `Sec-Fetch-Site: cross-site` and an `Origin` that isn't this host (`X-Forwarded-Host` or `Host`). No `Origin` at all (Postman, curl) is allowed: such tools have no victim's cookie. Login routes must call it too.
  - `auth.schema.ts` (zod/mini, browser and server): login (email lower-cased; any password up to 128) and change password (new 12–128 characters, no leading/trailing space, confirmation must match, must differ from the current one). `PASSWORD_LIMITS` lives here so the browser can use it; `password.ts` now only has `MAX_PASSWORD_LENGTH` (128) as a CPU guard, and `hashPassword` refuses longer input.
  - Rate limits moved: `src/server/utils/rate-limit.ts` with `createRateLimiter(name, { windowMs, max })` (`take`, `peek`, `reset`), kept on `globalThis` so dev reloads and route bundles share counts. `formSubmissionLimit` keeps the old shared 5 per 10 minutes for both public forms.
- **New files:** `src/features/auth/auth.schema.ts`, `src/features/auth/server/auth.service.ts`, `src/features/auth/server/guards.ts`, `src/server/utils/rate-limit.ts`
- **Deleted files:** `src/features/enquiry/server/request-guards.ts`
- **Changed files:** `password.ts` (`PASSWORD_RULES` → `MAX_PASSWORD_LENGTH`), `enquiry.service.ts` and `cabs.service.ts` (use `formSubmissionLimit`)
- **Database / env changes:** `admin_users` and `admin_sessions` now exist with their indexes (unique email; role+active; unique tokenHash; userId; TTL on expiresAt). Both are empty: the 3 test users and their sessions were deleted.
- **Tested** on `next dev` and the real database, through a temporary route (deleted): no cookie → 401 / redirect to login; empty login 422; wrong password, unknown email and deactivated account → same 401; login with an upper-case email works; cookie is HttpOnly, SameSite=strict, Path=/, 7 days; no password or token hash in replies; admin passes every guard; Origin from another site and `Sec-Fetch-Site: cross-site` → 403, own Origin and no Origin → 200; staff who must change password → 403 / redirect to account, allowed with `allowPasswordChange`; wrong current password, short and mismatched new password → 422; change works and the old password stops working; a second browser is logged out by a password change while this one stays in; staff permission and role checks → 403; logout clears the cookie and the next request is 401; deactivating a logged-in user → 401 on the next request; 5 failed logins → 429 with Retry-After. Session rows hold only the 64-character hash. Type check, lint and build pass. **Not re-tested:** a full public form submission with the moved limiter (same logic, type-checked).
- **Note for routes:** `SessionUser` includes `sessionId` (a database id, not the token). Admin API replies should send only what the page needs.
- **Left to do:** step 2, `scripts/create-admin.ts`.

### 2026-12-04: Admin step 2: create-admin script
- **Status:** Done. No admin user exists yet (the test one was deleted).
- **How to use:** `npm run admin:create`, or `npm run admin:create -- --email owner@example.com --name "Owner Name"`. Asks for anything missing, then the password twice with nothing shown. `--password-stdin` reads the password from the first line of standard input instead, for automation; never put a password on the command line.
- **Approach:** loads `.env.local` (then `.env`) with Node's built-in `process.loadEnvFile`, then imports the app's own code: `connectDb`, `ensureIndexes`, `hashPassword`, `UserModel`, and the email and new-password rules from `auth.schema.ts`. Connects before asking for the password, so it refuses early. Saves role `admin`, `mustChangePassword: false` (the owner chose the password), `passwordChangedAt`. Exit code 0 on success, 1 when refused.
- **Refuses:** an admin already exists (more people are added from the Staff page), the email is already used, an invalid email or name (1–80 characters), a password that breaks the rules, no terminal without `--password-stdin`.
- **New files:** `scripts/create-admin.ts`
- **Changed files:** `package.json` / `package-lock.json`: `admin:create` script; dev dependency `tsx` 4.23.15 (runs TypeScript with the `@/` paths and the `react-server` condition that `server-only` needs)
- **Database / env changes:** none left; a test admin was created and deleted.
- **Tested** on the real database with `--password-stdin`: bad email, missing name, short password, no terminal → refused with exit 1; valid run with an upper-case email → saved lower-cased, name trimmed, role admin, active, no forced change, password verifies and a wrong one doesn't; a second run → "An admin already exists". Lint and build pass. **Not tested:** the hidden typing prompt, which needs a real terminal; the owner will use it to create the first admin.
- **Not covered:** recovering a locked-out or forgotten admin password. There is no reset email yet; a `--reset-password` mode could be added to this script.
- **Left to do:** step 3.

### 2026-12-04: Admin step 3: login, logout, admin frame, dashboard
- **Status:** Done
- **UI choice:** no shadcn. `globals.css` removes Tailwind's colours and defines the site's own nine, and shadcn would add its own colour variables and base styles that would change the public site. The admin uses the site's tokens and fonts (river-deep sidebar, jade highlights, mandarin primary buttons, cloud background), the hand-drawn icon set, and the Radix Dialog and Popover packages already installed.
- **New files:**
  - `src/config/admin.ts`: `ADMIN_SESSION_COOKIE`, `ADMIN_PATHS` (no server-only, so the proxy and client code can use them)
  - `src/app/api/admin/auth/login/route.ts` (POST `{ email, password }` → `{ name, mustChangePassword, redirectTo }`), `src/app/api/admin/auth/logout/route.ts` (POST). Both call `assertSameOrigin`.
  - `src/app/admin/layout.tsx`: noindex metadata, no public header/footer
  - `src/app/admin/login/page.tsx`: brand panel (desktop) + form; already logged in → dashboard
  - `src/features/auth/components/login-form.tsx`: zod check in the browser, show/hide password, error box, loading state; full page load after login
  - `src/app/admin/(panel)/layout.tsx`: reads the session inside `<Suspense>` with `requireUser({ allowPasswordChange: true })` (no redirect loop for the account page), renders the shell
  - `src/app/admin/(panel)/page.tsx`: dashboard; calls `requireUser()` itself
  - `src/features/admin-shell/admin-nav.ts` (nav items as plain data; `ready: false` = "Soon", not linked), `server/nav.ts` (`navFor(user)` filters by permission/role on the server, `shellUser(user)`), `components/admin-shell.tsx` (sidebar, phone drawer, top bar, user menu with logout), `components/shell-skeleton.tsx`, `components/dashboard.tsx` (greeting in India time, counts of new and total enquiries the user may see, "being added" list)
- **Changed files:**
  - `src/proxy.ts`: `/admin` and `/admin/:path*` in the matcher; `adminGate` sends requests without the session cookie to `/admin/login/` (cookie check only, no database) and adds `X-Robots-Tag: noindex, nofollow`. Before this, `/admin/` was a 404.
  - `src/app/robots.ts`: `Disallow: /admin/`
  - `src/server/auth/session.ts`, `guards.ts`: take the cookie name and paths from `src/config/admin.ts`
  - `auth.service.ts`: logging in again from the same browser deletes its previous session row
  - `enquiry.service.ts`, `cabs.service.ts`: `enquiryCounts(user)`, `cabEnquiryCounts(user)`, which check the permission themselves
  - `src/ui/icons.tsx`: `LogoutIcon`, `MenuIcon`, `EyeIcon`, `EyeOffIcon`, `KeyIcon`
- **Database / env changes:** none left (test admin deleted).
- **Tested** on a production build (`next start` on port 3457) and the real database, with a test admin made by `npm run admin:create` (deleted after): no cookie → `/admin/` redirects to login; robots.txt and the noindex header; login API sets the cookie; empty form shows both field errors; wrong password shows "Wrong email or password." and clears the field; right password opens the dashboard with real counts; logged-in visit to the login page redirects to the dashboard; user menu; phone layout and drawer; logout returns to login and `/admin/` redirects again. Desktop and phone screenshots checked. Type check, lint and build pass.
- **Dev server note:** the owner's running `npm run dev` kept an old copy of `src/ui/icons.tsx` in memory, so `/admin/login/` gave a 500 there ("Element type is invalid", the new eye icons undefined). The compiled files are correct; restarting `npm run dev` fixes it.
- **Seen in the dev log, not caused by this work:** `/cab-search` reports `Date.now()` used while prerendering (Cache Components). To look at separately.
- **Left to do:** step 4, account page (change password, forced change on first login). "Account & password" in the user menu shows "Soon" until then; a user with `mustChangePassword` would land on a missing page.

### 2026-12-04: Fix: "`new Date()` while prerendering" on /admin after login
- **Status:** Done
- **Cause:** `partialPrefetching` renders pages ahead of time with the visitor's cookies available. The session read succeeded, so rendering reached code that uses the current time: the dashboard greeting (`new Date()`) and the session expiry check in `getSessionUser` (`expiresAt > new Date()`). Cache Components does not allow the current time in that ahead-of-time render, so `next dev` logged the error on every visit to `/admin/` (the page itself still loaded).
- **Fix:** `await connection()` (from `next/server`), which makes everything after it run at request time only:
  - `auth.service.ts` `getSessionUser`: right after reading the cookie, before the database lookup. Covers every page and API guard, and keeps live session checks out of any prerender.
  - `app/admin/(panel)/page.tsx`: before `new Date()` for the greeting.
- **Changed files:** `src/features/auth/server/auth.service.ts`, `src/app/admin/(panel)/page.tsx`
- **Database / env changes:** none (a temporary test staff user was created and deleted).
- **Tested** on the owner's `next dev` with the real database: reproduced the error after login, then after the fix: `/admin/` three times, logged-in `/admin/login/` (redirect), logged-out `/admin/login/`, and `requireUserApi` inside a route handler (200 with cookie, 401 without, via a temporary route, deleted). No new errors in the dev log. Type check, lint and build pass.
- **Same kind of problem:** `/cab-search` used `Date.now()` while prerendering. Fixed in the next entry.

### 2026-12-04: Fix: "`Date.now()` while prerendering" on /cab-search
- **Status:** Done
- **Cause:** same as the /admin fix above. The results read the clock (`clock()`) after `await searchParams`, assuming that made it request-time. With Partial Prefetching, Next.js also renders ahead of time with the search params available, so the clock was read in that render. `next dev` logged the error on every search (the page still worked).
- **Fix:** `await connection()` before `clock()` in `src/app/cab-search/page.tsx`. The default pickup, the lead-time and return checks, and the fares all run per request.
- **Checked for others:** no other server render reads the current time. `fields.tsx` and `date-picker.tsx` are client components; `bookableRange` runs only inside the zod schemas (API request time); the `rules.ts` defaults are only reached with `now` passed in from /cab-search.
- **Changed files:** `src/app/cab-search/page.tsx`
- **Database / env changes:** none
- **Tested** on `next dev`: reproduced the error, then after the fix 7 searches returned 200 with no new errors: no params (default pickup tomorrow 9 AM, "Please enter the pickup and drop locations."), outstation one way with and without a date, round trip, airport pickup, hourly (fares shown), and a past date ("Pickup must be at least 2 hours from now."). Type check, lint and build pass.

### 2026-12-04: Admin step 4: account page and forced password change
- **Status:** Done
- **How the forced change works:** a user with `mustChangePassword: true` (set when staff are created or reset with a temporary password, step 5) is sent to `/admin/account/` after login, and every other admin page redirects there (page guards) or answers 403 (API guards). The admin frame is locked: no sections in the sidebar, only a note. Saving a new password clears the flag, logs out the user's other browsers, and opens the dashboard.
- **New files:**
  - `src/app/api/admin/account/password/route.ts`: POST `{ currentPassword, newPassword, confirmPassword }` → `{ otherSessionsEnded, wasRequired, redirectTo }`. Uses `requireUserApi(request, { allowPasswordChange: true })` (checks Origin too).
  - `src/app/admin/(panel)/account/page.tsx`: banner when the change is required; details (name, email, role, what they can open, last login, password changed, account created, India time); the form.
  - `src/features/auth/components/change-password-form.tsx`: current (labelled "Temporary password" when required), new, and again; show/hide on each; live hints (12+ characters, no leading/trailing space, different from current) and "Passwords match"; hidden username field so password managers save it to the right account; after a required change → dashboard (full load), otherwise a success message and `router.refresh()` so the details update.
- **Changed files:**
  - `auth.service.ts`: `getAccountDetails(user)` (own record only)
  - `permissions.ts`: `describeAccess(user)` ("Enquiries · View and edit")
  - `app/admin/(panel)/layout.tsx` and `admin-shell.tsx`: `locked` mode (no nav, a note in the sidebar); header title "Account"; "Account & password" in the user menu is now a link
  - `dashboard.tsx`: removed "Changing your own password" from the coming-soon list
- **Database / env changes:** none (a temporary test staff user was created and deleted; the owner's admin was not touched).
- **Tested** on `next dev` with the real database:
  - API: temporary-password login → `redirectTo: /admin/account/`; `/admin/` redirects to the account page while locked; no cookie → 401; wrong temporary password → 422 on that field; same password again → 422; Origin from another site → 403; correct change → 200 `wasRequired: true`, the second browser is logged out (`otherSessionsEnded: 1`), the temporary password stops working; a later normal change → `wasRequired: false`.
  - Browser (desktop and phone): login with a temporary password lands on the locked account page (banner, locked sidebar, details); live hints and "Not the same yet."; mismatch → "The two new passwords don't match."; saving opens the dashboard, where a staff user with only enquiry access sees Dashboard and Enquiries only; account page from the user menu; normal change shows "Password changed." and the details show the new time (matches the database).
  - No new errors in the dev log. Type check, lint and build pass.
- **Left to do:** step 5, staff management (create staff with a temporary password, edit permissions, deactivate, reset password).

### 2026-12-04: Admin step 5 (backend): staff schema, service and API
- **Status:** Done; the Staff pages (UI) come next, when the owner says.
- **Approach:**
  - Temporary passwords are generated by the server (`generateTemporaryPassword()` in `password.ts`): 16 characters in 4 groups, e.g. `Kx7m-Qp3v-Hn9t-Bw2c`, no look-alike characters, about 92 bits. Returned once in the reply for the admin to pass on; only the hash is saved. The person must change it at first login (`mustChangePassword: true`).
  - `staff.schema.ts` (zod/mini, browser and server): create `{ name, email, role, permissions? }`, update `{ name?, role?, permissions?, active? }` (at least one; email can't change). Roles and permissions are checked for shape only; the service rejects anything not in `permissions.ts` (422 "Unknown permission").
  - `staff.service.ts`: `listStaff`, `getStaff`, `createStaff`, `updateStaff`, `resetStaffPassword`. Each takes the logged-in admin and checks the role itself. Safety rules: no changing your own role, deactivating yourself or resetting your own password here; the last active admin can't be demoted or deactivated (409); deactivating or resetting logs the person out everywhere; admins' permission lists are kept empty; staff permissions saved cleaned (Edit adds View). Duplicate email → 409 on the email field. Known gap: two admins demoting each other at the same instant could both succeed.
  - Replies use `StaffMember` (`staff.types.ts`): id, name, email, role, permissions, active, mustChangePassword, lastLoginAt, createdAt, isYou. No hash, no session details.
- **API (admin role only; changes also check Origin):**
  - `GET /api/admin/staff/`: list
  - `POST /api/admin/staff/`: add → 201 `{ staff, temporaryPassword }`
  - `GET /api/admin/staff/:id/`: one
  - `PATCH /api/admin/staff/:id/`: change name / role / permissions / active
  - `POST /api/admin/staff/:id/password/`: reset → `{ staff, temporaryPassword }`
  - `GET` list and one were added beyond the agreed plan, for Postman and the pages.
- **New files:** `src/features/staff/staff.schema.ts`, `src/features/staff/staff.types.ts`, `src/features/staff/server/staff.service.ts`, `src/app/api/admin/staff/route.ts`, `src/app/api/admin/staff/[id]/route.ts`, `src/app/api/admin/staff/[id]/password/route.ts`
- **Changed files:** `src/server/auth/password.ts` (`generateTemporaryPassword`)
- **Database / env changes:** none left. Test users (an admin, two staff) were created in `admin_users` and deleted with their sessions; the owner's admin was not touched. A scratch database `kajaawa_selftest` was created for one test and dropped.
- **Tested** on `next dev` and the real database: no cookie 401, staff caller 403; list has no hash and marks `isYou`; create: empty 422, unknown permission 422, valid 201 (email lower-cased, name trimmed, permissions cleaned, temp password format, must change), duplicate 409, other site 403; new staff logs in with the temp password and is sent to the account page; update: nothing 422, bad or unknown id 404, permissions, own role 403, deactivate self 403, rename self OK, staff→admin clears permissions, admin→staff with permissions, deactivate ends their session and blocks login, reactivate; reset: own 403, other → old session ended, old temp password refused, new one works and must change, staff caller 403. Last-admin rule tested by calling the service in the scratch database: demote or deactivate the only active admin → 409, rename allowed, with a second admin demotion allowed. Mongoose's deprecated `new: true` replaced with `returnDocument: "after"`. No errors in the dev log. Lint and build pass.
- **Left to do:** Staff pages: list (table), add (form + permission picker), edit (permissions, deactivate, reset password, show the temporary password once).

### 2026-12-04: Admin step 5 (pages): Staff list, add and edit
- **Status:** Done
- **Pages (admin role only; each calls `requireRole("admin")` inside `<Suspense>`):**
  - `/admin/staff/`: table on wide screens, cards on phones. Person (initials, name, email, "You" tag), role, what they can open, status (Active / Temporary password / Inactive), last login. Whole row opens the person. "Add staff" button.
  - `/admin/staff/new/`: name, email, role as two cards (Staff / Admin), permission picker. After saving, the temporary password is shown once with "Copy password" and "Copy login message" (login link, email, password), then "Open their page", "Add someone else", "Back to staff".
  - `/admin/staff/:id/`: header (name, email, added, last login, temporary-password note); the same form for editing (email read-only; only changed fields are sent; "Saved." and the page refreshes); account actions: Reset password and Deactivate (each asks in a dialog first), Reactivate. On your own page: role locked and actions replaced by a note pointing to the account page. Unknown id → 404 page.
- **New files:**
  - `src/app/admin/(panel)/staff/page.tsx`, `staff/new/page.tsx`, `staff/[id]/page.tsx`
  - `src/features/staff/components/staff-table.tsx` (server), `staff-form.tsx`, `permission-picker.tsx` (No access / View / Edit per section; sections passed from the server as plain data), `temporary-password.tsx`, `staff-actions.tsx` (Radix Dialog for confirmations)
  - `src/features/admin-shell/components/ui.ts` (shared class names: card, input, primary / secondary / danger buttons, error and success boxes, spinner) and `src/features/admin-shell/format.ts` (`formatDateTime`, `formatDate`, `initialsOf`, India time)
- **Changed files:** `admin-nav.ts` (Staff link on), `dashboard.tsx` and `app/admin/(panel)/page.tsx` (removed the staff item from "being added" and the unused `isAdmin` prop)
- **Fixed during testing:** the edit form had a `key` built from the saved data, so the refresh after saving remounted it and the "Saved." message vanished. Removed the key.
- **Database / env changes:** none left (test admin and test staff created and deleted with their sessions; the owner's admin was not touched).
- **Tested** in the browser on `next dev` with the real database: list (desktop and phone); add form: empty → "Enter a name." and "Enter a valid email address."; add with Enquiries Edit + Cab View → temporary password panel; their page shows the saved access; edit access and rename → "Saved." and new heading; reset → confirm dialog → new temporary password shown; deactivate → confirm → Inactive, Reactivate shown, reset disabled with a note; reactivate; list shows the new person ("Temporary password", "Never"); own page: role locked, actions replaced by a note; a non-admin who must change their password is sent from `/admin/staff/` to the account page and gets 403 from the API. No new errors in the dev log. Type check, lint and build pass.
- **Left to do:** step 6, enquiry and cab enquiry screens (lists, detail, status and notes).

### 2026-12-04: Admin step 6: enquiry and cab enquiry screens
- **Status:** Done
- **Pages** (each checks its permission inside `<Suspense>`):
  - `/admin/enquiries/` (needs `enquiries:view`) and `/admin/cab-enquiries/` (`cab_enquiries:view`): status tabs with counts (New, Contacted, Closed, All; New is the default), search (tour: name, email, phone, tour; cab: name, email, phone, pickup, drop, vehicle), 20 per page, newest first. Table on wide screens, cards on phones. Every filter is in the URL (`?status=&q=&page=`), plain links and a GET form, no JavaScript needed. Empty states, including "Clear the search".
  - `/admin/enquiries/:id/` and `/admin/cab-enquiries/:id/`: customer with Call / WhatsApp / Email buttons, trip details (tour or cab page linked), the message; a side panel with the status (New / Contacted / Closed) and a private team note (up to 2000 characters), "Last updated". Users with view only see them read-only. Unknown id → 404.
- **API** (changes check Origin):
  - `GET /api/admin/enquiries/?status=&q=&page=` → `{ items, total, page, pageCount, counts }`; `GET /api/admin/enquiries/:id/`; `PATCH /api/admin/enquiries/:id/` `{ status?, adminNote? }` (needs `enquiries:edit`; an empty note removes it)
  - The same three for `/api/admin/cab-enquiries/` with the `cab_enquiries` permissions.
- **New files:**
  - `src/features/enquiry/enquiry-admin.schema.ts` (statuses, labels, update schema, shared by tour and cab enquiries)
  - `src/server/utils/list-query.ts` (`parseListQuery`, `escapeRegex`, `PAGE_SIZE`, `Paged`) and `src/server/db/admin-list.ts` (`pagedAdminList`: filter, search, page, counts per status)
  - `src/features/cabs/cabs.types.ts` (`AdminCabEnquiry`); `AdminEnquiry` added to `enquiry.types.ts`
  - `src/features/admin-shell/components/list-controls.tsx` (StatusTabs, SearchBox, Pagination, EmptyList); `formatIsoDay` in `format.ts`
  - `src/features/enquiry/components/status-pill.tsx`, `contact-actions.tsx`, `enquiry-status-editor.tsx`
  - Pages: `app/admin/(panel)/enquiries/page.tsx`, `enquiries/[id]/page.tsx`, `cab-enquiries/page.tsx`, `cab-enquiries/[id]/page.tsx`
  - API: `app/api/admin/enquiries/route.ts`, `enquiries/[id]/route.ts`, `cab-enquiries/route.ts`, `cab-enquiries/[id]/route.ts`
- **Changed files:** `enquiry.service.ts` (`listEnquiries`, `getEnquiry`, `updateEnquiry`), `cabs.service.ts` (`listCabEnquiries`, `getCabEnquiry`, `updateCabEnquiry`); each checks the permission itself. `admin-nav.ts` (both links on), `dashboard.tsx` (cards link to the lists; removed from "being added").
- **Database / env changes:** none. Test users and 2 test enquiries of each kind were created and deleted; the existing 5 enquiries and 4 cab enquiries were not changed (all still New, no notes).
- **Tested:**
  - API on `next dev`: no cookie 401; search (and regex characters), bad status/page fall back; one enquiry; bad id 404; empty PATCH 422; bad status 422; status + note (trimmed), clearing the note; other site 403; staff with view only → 403 on PATCH; staff with cab edit → can change a cab enquiry.
  - Pages on a production build (`next start` on 3457), because the owner's dev server kept old copies of the two service files ("listEnquiries is not a function" on pages only; restart `npm run dev`): both lists and both detail pages, search, unknown id 404, view-only staff sees the read-only panel. Browser: enquiry list (desktop and phone), detail page, changing status to Closed with a note → "Saved.", heading and "Last updated" refresh; cab list.
  - Type check, lint and build pass.
- **Noticed:** `admin_users` has a second account (staff, created 4 Dec 3:20 pm IST), not made by these tests: presumably added by the owner from the Staff page. Left as it is.
- **Left to do:** step 7, audit log (who changed which enquiry, staff member or password, and when).

### 2026-12-04: Admin step 7: audit log
- **Status:** Done. The admin foundation (steps 1–7) is complete.
- **What is recorded** (`audit_log`, one row per change, never edited): who (id, name and email at the time), when, what (`enquiry.update`, `cab_enquiry.update`, `staff.create`, `staff.update`, `staff.password_reset`, `account.password_change`), which record (type, id, label), and the changed fields with before/after (long notes cut at 500 characters). Saving with nothing different adds no row. Passwords, hashes and temporary passwords are never stored (checked). Logins are not recorded (`lastLoginAt` covers them).
- **How:** each service reads the record before saving, saves, then calls `recordAudit()` with `diffFields()`. `recordAudit` never throws: a failure is logged as `[audit]` and the user's change still stands (a transaction would close that gap; not needed yet).
- **Screens:**
  - `/admin/activity/` (admins only; sidebar "Activity"): every change, newest first, tabs All / Enquiries / Cab enquiries / Staff with counts, 20 per page, link to each record.
  - "History" card on each enquiry, cab enquiry and staff page (last 30 changes of that record; same permission as the page).
  - Sentences such as "Asha updated Priya's enquiry · Status: New → Contacted · Team note added: “…”", "deactivated Neha", "Access: Cab enquiries (view) → Cab enquiries (edit)".
- **New files:** `src/features/audit/audit.types.ts`, `audit-format.ts`, `server/audit.model.ts` (indexes: at; target.type+at; target.type+target.id+at; actor.id+at), `server/audit.service.ts` (`recordAudit`, `diffFields`, `listAudit`, `auditFor`), `components/audit-timeline.tsx`, `components/history-panel.tsx`, `src/app/admin/(panel)/activity/page.tsx`
- **Changed files:** `enquiry.service.ts`, `cabs.service.ts`, `staff.service.ts`, `auth.service.ts` (record changes); the three detail pages (History card); `src/config/admin.ts` (`ADMIN_PATHS.activity`), `admin-nav.ts`, `server/nav.ts` (admin only), `admin-shell.tsx` (Activity link, clock icon)
- **Database / env changes:** `audit_log` collection with 4 indexes. Empty now: test entries, users and enquiries were deleted.
- **Tested** on a production build (`next start` on 3457) with the real database: 10 changes through the API by a test admin and a test staff member gave exactly 9 rows (the repeated save gave none) with correct actors, targets and before/after values, and no secrets; Activity page and tab counts; History cards on enquiry, cab enquiry and staff pages; a staff user is sent from `/admin/activity/` to the dashboard and has no Activity link. Wording checked offline. Type check, lint and build pass.
- **Left to do (later, not in the foundation):** password-reset email, two-factor login, a retention rule for old audit rows if the log grows large, recording logins if wanted.

### 2026-12-04: Content in MongoDB, experiences step 1: website reads MongoDB, import script, admin API
- **Status:** Done. The admin screens (list and edit form) are step 2.
- **Decision (owner, 4 Dec):** the owner's MongoDB is a test database. The JSON files in `src/content` stay in the repo as the source of the content; `npm run content:import` copies them into whichever database `MONGODB_URI` points at. At launch: point it at the client's database, run the import once, run `npm run admin:create`. Test data (enquiries, staff, sessions, audit log) never moves.
- **Approach:**
  - `experiences` collection: `slug` (unique, fixed once created), `status` (`published` / `draft`), `content` (the whole experience as `experienceSchema` describes it, minus the slug), `updatedBy`, timestamps. Zod checks `content` on every save, in the import and on every read; Mongoose only the outer fields. Only published experiences reach the website.
  - Website reads (`getExperience`, `listLiveExperienceSlugs`, `getExperienceCards`) use `"use cache"` with `cacheLife("hours")` and the tag `experiences`. Every admin save or publish/unpublish calls `revalidateTag("experiences", { expire: 0 })`, so pages change on the next visit with no rebuild. Changes made outside the admin (the import) show within an hour, or after a restart.
  - `generateStaticParams` reads the published slugs from MongoDB, so **the build now needs the database**. Experiences published after a build render on their first visit.
  - The proxy still never touches the database: it asks the app's own `GET /api/content/live-slugs/` (public; lists published slugs only) and keeps the answer 15 s. A request waits for a fresh list only when the old one would say "not found", so a newly published page never gets a false 404. An unpublished page may pass the proxy for up to 15 s; the page itself answers 404 meanwhile. If the list can't be read, the proxy lets the request through and the page decides.
  - Any `/experiences/<slug>/` counts as served in `served-paths.ts` (the old site never had any); the sitemap still leaves experiences out.
  - Destination listings that point at an unpublished experience are left out when the hub is read (they used to be checked against a fixed slug list in the schema).
  - Admin saves send the whole experience plus the `version` they started from; a save after someone else's is refused (409) instead of overwriting it. Validation errors come back per field path, e.g. `packages.0.priceOptions.1.price`. Publishing re-checks the data first.
- **API** (needs the new `experiences:view` / `experiences:edit` permissions; changes check Origin):
  - `GET /api/admin/experiences/?status=published|draft|all&q=&page=` → rows `{ id, slug, title, location, status, packageCount, fromPrice, updatedAt, updatedBy }` with counts
  - `POST /api/admin/experiences/` `{ experience }` → new draft (duplicate slug → 422 on `slug`)
  - `GET /api/admin/experiences/:id/` → `{ id, slug, status, experience, version, … }`; `PUT` `{ experience, version }` → saves (422 / 409)
  - `PATCH /api/admin/experiences/:id/status/` `{ status }` → publish / unpublish
  - Body limit 512 KB on POST and PUT.
- **Audit:** `experience.create` and `experience.update`, target type `experience` (by record id). One change per top-level field: text shows before → after, lists show their size, other edits show "edited". Sentences: "published / unpublished / edited the experience …". Activity page has an Experiences tab.
- **New files:** `src/features/experiences/server/experiences.model.ts`, `server/experiences.service.ts`, `experiences-admin.schema.ts`, `experiences-admin.types.ts`; `src/app/api/admin/experiences/route.ts`, `[id]/route.ts`, `[id]/status/route.ts`; `src/app/api/content/live-slugs/route.ts`; `src/server/content/live-slugs.ts`; `scripts/import-content.ts` (`npm run content:import`, `-- --dry-run`, `-- --only experiences`; matches by slug, adds new as published, overwrites changed content, keeps status, never deletes)
- **Changed files:** `src/features/experiences/pricing.ts` (`fromPrice`, `toCard`, `FromPrice` moved here from the old loader); `price-ticket.tsx`, `selection-summary.tsx` (type import); `src/app/experiences/[slug]/page.tsx` (reads the service); `src/content/experiences/slugs.ts` (only `experiencePath`, `isExperiencePath` now); `src/content/destinations/schema.ts` and `index.ts` (listing check above); `src/content/served-paths.ts`; `src/proxy.ts` (async, asks for live experience slugs); `src/server/auth/permissions.ts` (Experiences section); `audit.types.ts`, `audit-format.ts`, `audit.service.ts`, `audit-timeline.tsx`, `activity/page.tsx`; `src/config/admin.ts` (`ADMIN_PATHS.experiences`); `package.json` (`content:import`). Removed `src/content/experiences/index.ts` (replaced by the service).
- **Database / env changes:** `experiences` collection with 3 experiences imported from the JSON (all published), indexes on `slug` (unique) and `status + createdAt`. No env changes, but `next build` now needs `MONGODB_URI`.
- **Tested** (test database, owner's `next dev`, temporary staff user with experiences edit, deleted afterwards with its session):
  - Import: dry run, real run (3 added), second run (3 unchanged); after test edits it restored the changed one.
  - Website: experience page 200 from MongoDB; unknown slug 404; Meghalaya hub and Things to Do pages; live-slugs route.
  - API: list and counts; one record; invalid save → 422 with field paths; save → the public page showed the new title and price on the next visit; same version again → 409; unpublish → page 404 at once, listing gone from the Meghalaya Things to Do page; republish → 200 on the first visit and listing back; duplicate slug → 422; new draft → 201 and its public URL 404; bad status → 422; other website → 403; no login → 401.
  - Audit: the owner's running dev server still had the old audit model (no `experience` actions), so those test saves weren't recorded there. Checked separately with the new model: entries saved, History reads them, sentences correct; test entries deleted.
  - Type check, lint, production build pass (the three experiences prerendered from MongoDB).
- **Restart `npm run dev`** before using this: the running server keeps the old audit model, and a page edited by the tests may show cached test text until then.
- **Left to do:** step 2, admin screens: `/admin/experiences/` list, edit form (sections for basics and SEO, gallery, facts, overview lists, packages with price options, itinerary days and stops, hotels, reviews, FAQs, links), publish/unpublish, History card, sidebar link. Later: changing a slug (with a redirect), deleting.

### 2026-12-04: Content in MongoDB, experiences step 2: admin list and edit screens
- **Status:** Done. Experiences can be listed, added, edited, published and unpublished from the admin.
- **Screens:**
  - `/admin/experiences/` (needs `experiences:view`; sidebar "Experiences"): tabs All / Published / Draft with counts, search (title, place, address), 20 per page; title, place, number of packages, "from" price, last saved and by whom, status. Table on wide screens, cards on phones. "Add experience" only for `experiences:edit`.
  - `/admin/experiences/:id/`: the whole experience in 11 sections (Basics, Search engines, Photos, Key facts, Overview, What's included, Good to know, Packages and prices, Rating and reviews, FAQs, Related and links), with a section menu that counts problems per section. Packages hold their prices, day plan (days → stops) and stays; every list can add, remove (asks first) and reorder; items fold open and closed. A bar under the header stays in view: status, "Unsaved changes", View on site, Publish / Unpublish (only with nothing unsaved), Save. History card at the bottom. View-only users see everything locked, with no buttons.
  - `/admin/experiences/new/` (needs `experiences:edit`): the same form with the address (slug) field; "Add as draft" opens the new record's page.
- **How it behaves:** checked in the browser with the same zod schema before sending; errors appear on each field, in a list at the top (click one to jump to it, closed items open), and per section. Messages are plain words ("Required.", "Enter a number.", "Use the format YYYY-MM-DD…"). Leaving the tab with unsaved changes asks first (closing or reloading; links inside the admin don't ask). A save refused because someone else saved first offers a reload. Photos are edited as an address plus description, with a preview; uploading is for later.
- **New files:** `src/features/admin-shell/components/form-kit.tsx` (path-based fields for big forms: Text, LongText, NumberField, Select, Toggle, Lines, List, Optional, ImageFields, Row; reusable for tours, destinations and pages), `src/features/experiences/components/editor/experience-editor.tsx`, `editor/blanks.ts`, `components/experience-status-pill.tsx`; pages `app/admin/(panel)/experiences/page.tsx`, `[id]/page.tsx`, `new/page.tsx`
- **Changed files:** `experiences.service.ts` (`experienceOptions` for the "related" hint), `experiences-admin.schema.ts` (plain error messages), `src/content/experiences/schema.ts` (plain wording of the guests check), `admin-nav.ts`, `server/nav.ts`, `admin-shell.tsx` (Experiences link, flag icon), `dashboard.tsx` ("Being added" now lists the next content types)
- **Database / env changes:** none. A test experience, two test staff users (edit / view only), their sessions and audit entries were created and deleted; the import restored the one experience that was edited.
- **Tested** on a production build (`next start` on 3457) with the test database, in the browser: list; edit a price → saved, the public page showed ₹1,950 at once; empty title and a bad group size → field errors, summary, section counts, jump opens the right item; add a new experience → draft → publish → its public page 200 at once (not in the build) → edit → History shows added / published / edited with the changes; view-only user: no Add button, locked form, `/new/` sends them to the dashboard; phone width: no sideways scroll. Type check, lint and build pass.
- **Left to do:** destinations next (same pattern, reusing `form-kit.tsx`). Later for experiences: changing a slug with a redirect, deleting, photo uploads.

### 2026-12-04: UI fixes: editor menu, own confirm popups, scrollbar, enquiry popup
- **Status:** Done (owner's feedback on the experience form).
- **Changes:**
  - Experience editor: the section menu on the left highlights the section on screen as you scroll (green bar, white background); the last section highlights at the bottom of the page.
  - Our own "Are you sure?" popup replaces the browser's: removing a list item, and leaving the page with unsaved changes through any link inside the site ("Leave" / "Keep editing"). Closing the tab or reloading still shows the browser's own warning: browsers allow nothing else there.
  - Remove / move buttons on list items are named after the item ("Remove “Private car”") for screen readers.
  - Whole site: no page scrollbar (the page still scrolls by wheel, trackpad, touch and keys). Smaller scrolling areas keep a thin, faint bar.
  - Enquiry popup ("Request to book" / "Send Enquiry"): tighter spacing so the whole form and Send fit on a laptop screen (1366×657: card 457 px) and a 375×812 phone; on shorter screens the card scrolls inside and the Send row stays pinned at its bottom. The form on normal pages is unchanged.
- **New files:** `src/features/admin-shell/components/confirm-dialog.tsx` (`ConfirmProvider`, `useConfirm`)
- **Changed files:** `form-kit.tsx`, `experience-editor.tsx`, `src/app/globals.css`, `enquiry-form.tsx` (`compact`), `enquiry-section.tsx`, `enquiry-dialog.tsx`
- **Database / env changes:** none (a temporary test user was created and deleted; no content was changed).
- **Tested** in the browser on `next dev`: menu follows the scroll; remove popup and cancel; leave popup then Leave goes to the dashboard; page has no scrollbar; enquiry popup at 1366×657, 375×812 and 375×600 (Send visible in all). Type check and lint pass.

### 2026-12-05: Database switch, step 1: Prisma and Neon set up (no tables yet)
- **Status:** Done. The app can reach Neon through Prisma; nothing uses it yet. MongoDB still runs every feature.
- **Approach:** Prisma 7 with the standard PostgreSQL driver (`@prisma/adapter-pg`), so the client's database at launch can be any PostgreSQL host. The website uses the pooled Neon address (`DATABASE_URL`); migrations use the direct one (`DIRECT_URL`). The client connects on the first query, so the site still builds without a database. Versions are pinned to 7.10.1: npm's `latest` tag for `prisma` pointed to an 8.0 release candidate on 5 Dec 2026, so never install it unpinned.
- **New files:**
  - `prisma.config.ts`: Prisma CLI settings; loads `.env.local` with Next's own loader (`@next/env`), uses `DIRECT_URL`
  - `prisma/schema.prisma`: generator (output `src/generated/prisma`) and PostgreSQL datasource; no tables yet
  - `src/server/db/prisma.ts`: `getDb()`, the one shared client, kept on `globalThis` in dev
- **Changed files:**
  - `src/config/server-env.ts`: `DATABASE_URL` and `DIRECT_URL` (optional, must start with `postgresql://` or `postgres://`)
  - `package.json`: `@prisma/client`, `@prisma/adapter-pg`, `prisma` (dev), all 7.10.1 (installed by the owner); scripts `postinstall` (`prisma generate`), `db:migrate` (`prisma migrate dev`), `db:deploy` (`prisma migrate deploy`, for launch)
  - `.gitignore`: `/src/generated/prisma` (the generated client; rebuilt on every `npm install`)
- **Database / env changes:** `DATABASE_URL` (pooled) and `DIRECT_URL` (direct) in `.env.local`, owner's Neon project (PostgreSQL 18.7, Singapore, database `neondb`). Nothing created in it.
- **Tested:** `prisma generate` OK; `prisma migrate status` reaches the database over `DIRECT_URL` (no migrations yet); a throwaway script ran `select 1` through `getDb()` over the pooled URL as a CommonJS `tsx` script like `admin:create` (OK, 839 ms with Neon waking up; script deleted). Type check and lint pass.
- **Left to do:** in `.env.local`, change `sslmode=require` to `sslmode=verify-full` in both URLs (same security as now, and stops a `pg` warning). Then step 2: the six tables and the first migration.

### 2026-12-05: Database switch, step 2: the six tables written (not created yet)
- **Status:** Done. Reviewed by the owner and created in Neon by the first migration (see the next entry).
- **Approach:** One Prisma model per Mongoose model, same fields and indexes. Rules for all tables (also written at the top of `schema.prisma`):
  - `id`: UUID v7 made by Prisma (in time order, so "newest first" breaks ties on it, like `_id` did).
  - camelCase in code, snake_case in the database (`@map` / `@@map`); table names are the old collection names.
  - Times: `timestamptz(3)` (UTC, milliseconds, same as a JS Date), so the experience editor's "someone else saved first" check on `updatedAt` round-trips exactly.
  - Form text (names, messages, notes) is `text`: zod checks lengths before every save, so limits stay in the feature schemas. Fixed formats get a fixed size (`char(64)` token hash, `uuid` submission ids, `varchar(10)` dates as YYYY-MM-DD text, codes, slugs).
  - Statuses and roles are database enums (`AdminRole`, `EnquiryStatus`, `CabEnquiryStatus`, `AuditTargetType`, `ExperienceStatus`). Audit `action` is `varchar(40)` because enum values can't contain dots (`experience.update`).
- **Tables:**
  - `admin_users`: email (unique), name, password_hash, role, permissions (`text[]`), active, must_change_password, last_login_at, password_changed_at, timestamps. Index (role, active).
  - `admin_sessions`: token_hash (unique), user_id (linked to admin_users, deleted with the user), expires_at, last_seen_at, ip, user_agent, created_at. Indexes on user_id and expires_at. PostgreSQL has no TTL: the auth service will delete expired rows (reads already refuse them).
  - `enquiries`: submission_id (unique), name, email, phone, travel_date, adults, children, message, tour_slug, tour_title, admin_note, status, timestamps. Indexes (status, created_at desc) and (created_at desc).
  - `cab_enquiries`: submission_id (unique), pickup, drop, date, time, vehicle, name, email, country_code, phone, page, admin_note, status, timestamps. Same indexes.
  - `audit_log`: at, actor_id/name/email, action, target_type/id/label, changes (`jsonb`, `[{ field, before, after }]`). The four old indexes. actor_id and target_id are not linked to other tables, so history survives anything.
  - `experiences`: slug (unique), status, content (`jsonb`, checked by zod), **title** and **location** (copies of content.title / content.location.name, set on every save, for admin search), updated_by_id/name, timestamps. Indexes (status, created_at desc) and (created_at desc).
- **Changed files:** `prisma/schema.prisma`; `src/server/db/prisma.ts` (`omit: { adminUser: { passwordHash: true } }` replaces Mongoose's `select: false`; ask with `omit: { passwordHash: false }`; exports the `Db` type).
- **Tested:** `prisma validate`, `prisma format`, `prisma generate` OK. A temporary type test confirmed the hash is hidden by default, returned when asked for, and statuses are typed exactly (file deleted). Type check and lint pass.
- **Left to do:** owner's review, then `npm run db:migrate` (first migration, name `init`), then the services.

### 2026-12-05: Database switch, step 3: first migration (`init`)
- **Status:** Done. The six tables exist in the owner's Neon database, empty. No service uses them yet; MongoDB still runs every feature.
- **How:** `npx prisma migrate dev --name init` (same as `npm run db:migrate -- --name init`).
- **New files:** `prisma/migrations/20261205055034_init/migration.sql` (made by Prisma from the schema: 6 tables, 18 indexes, 5 enum types) and `prisma/migrations/migration_lock.toml`. Commit both: `npm run db:deploy` applies these same files to the client's database at launch.
- **Database / env changes:** Neon now holds `admin_users`, `admin_sessions`, `enquiries`, `cab_enquiries`, `audit_log`, `experiences` and Prisma's own `_prisma_migrations` table.
- **Tested:** `prisma migrate status`: 1 migration, database up to date. A throwaway script counted rows in all six tables through `getDb()` (all 0; script deleted).
- **Rule from now on:** change tables only in `schema.prisma`, then `npm run db:migrate -- --name <what-changed>`. Never edit a migration that has been applied.
- **Left to do:** move the services in order: auth + staff (and `create-admin`), enquiries + cab enquiries, audit, experiences (and `content:import`); then the health route and error handler; then remove Mongoose.

### 2026-12-05: Database switch, step 4: login moved to PostgreSQL
- **Status:** Done. Login, logout, "who is logged in", the account page and changing your own password use PostgreSQL (`admin_users`, `admin_sessions`). Staff management moves next, on its own, at the owner's request.
- **Approach:** Same behaviour as before, Prisma instead of Mongoose:
  - The session and its user are read in one query (was two).
  - Changing your password and logging out your other browsers happen in one transaction: both or neither.
  - Expired sessions are deleted on each login (PostgreSQL has no TTL index). They were already refused on every read.
  - The password hash is read only where needed (`omit: { passwordHash: false }` in login and password change).
- **Changed files:**
  - `src/features/auth/server/auth.service.ts`: every Mongoose call replaced with Prisma. `ready()` removed.
  - `scripts/create-admin.ts`: saves to PostgreSQL; a duplicate email is caught by Prisma's code `P2002` (was MongoDB's `11000`); `askValid<string>` typed (Mongoose's loose types hid that it could be `undefined`).
- **Not changed yet:** `user.model.ts` and `session.model.ts` stay until staff moves (`staff.service.ts` still uses them).
- **Until the next services move (known gaps):**
  - User IDs are now UUIDs. The audit log is still MongoDB and needs a MongoDB ID, so new audit entries are not saved (`recordAudit` never blocks the action; it logs the error).
  - The Staff page still lists the old MongoDB users. Changes there don't affect login. Create the first PostgreSQL admin with `npm run admin:create`.
  - The owner has commented out `MONGODB_URI` / `MONGODB_DB_NAME` in `.env.local`, so everything still on MongoDB fails until it moves or those lines are restored: enquiry forms, admin enquiry and cab enquiry lists, experiences (admin and website), staff, audit.
- **Tested** on `next dev` (port 3461) against Neon, with a throwaway admin made by `admin:create --password-stdin` (deleted afterwards; 0 users and 0 sessions left):
  - `admin:create`: creates the admin; a second run refuses ("An admin already exists").
  - Login: empty body 422; wrong password 401; unknown email 401 with the same message; correct (email typed in capitals) 200 with cookie; request from another website 403.
  - Pages: no cookie → 307 to login; with cookie, dashboard and account pages 200.
  - Second browser logs in → two sessions. Password change: wrong current 422; right → 200, `otherSessionsEnded: 1`. Afterwards the second browser gets 401 from an admin API, the old password 401, the new password 200.
  - Logout → 200, its cookie then gets 401 / redirect to login.
  - Database: `lastLoginAt` and `passwordChangedAt` saved, one session left with IP and browser, no hash in the default query.
  - Type check and lint pass.

### 2026-12-05: Database switch, step 5: staff moved to PostgreSQL
- **Status:** Done. Staff list, add, edit, deactivate and password reset use PostgreSQL. Admin users and sessions no longer touch MongoDB anywhere.
- **Approach:** Same rules as before, Prisma instead of Mongoose. Two improvements:
  - Deactivating someone and ending their sessions, and resetting a password and ending their sessions, each happen in one transaction (both or neither).
  - A user deleted between reading and saving gives a 404 instead of a 500 (Prisma `P2025`).
- **New files:**
  - `src/server/db/ids.ts`: `isUuid()`, replaces Mongoose's `isValidObjectId` for ids from URLs (a malformed id is a 404, not a database error). The other services will use it as they move.
  - `src/server/db/prisma-errors.ts`: `isPrismaError(error, PRISMA_ERRORS.uniqueViolation | notFound)` for Prisma's `P2002` (was MongoDB's `11000`) and `P2025`.
- **Changed files:** `src/features/staff/server/staff.service.ts` (every Mongoose call replaced; `ready()` removed).
- **Deleted:** `src/features/auth/server/user.model.ts` and `session.model.ts` (nothing imports them any more).
- **Known gap (until audit moves):** audit entries for staff and password actions are not saved (MongoDB audit needs ObjectIds; logged, never blocks the action).
- **Tested** on a fresh `next dev` (port 3462) against Neon, with a throwaway admin from `admin:create` (all test users deleted afterwards; 0 users, 0 sessions left). 34 API checks passed: list (no hash, `isYou`); create: empty 422, unknown permission 422, valid 201 (email lower-cased, name trimmed, must change, UUID id), duplicate email 409; get: bad id 404, unknown UUID 404, valid 200; staff with a temporary password logs in (must change) and gets 403 from the staff API; update name + permissions; own role change 403, deactivate self 403, rename self 200; deactivate → their session 401 and login 401, reactivate; staff → admin clears permissions, admin → staff with permissions; reset: own 403, other → new temporary password, their session 401, old one refused, new one works; staff pages (list, one, new) 200. Last-admin rule checked by calling the service directly (the API can't reach it: the caller is always another active admin): demote 409, deactivate 409, rename allowed. No server errors except the expected audit ones. Type check and lint pass.
- **Test note:** an earlier run hit a stale `next dev` left on the port by a stopped task (on Windows the Next child process can survive); all failures came from that server. Rerun on a fresh server: all pass.

### 2026-12-05: Database switch, step 6: enquiries moved to PostgreSQL
- **Status:** Done. The enquiry form (`POST /api/enquiry/`), the dashboard count, and the admin enquiry list, detail and update use PostgreSQL (`enquiries`). Cab enquiries stay on MongoDB for now (owner's request: one at a time).
- **Approach:** Same behaviour, Prisma instead of Mongoose:
  - Double submission: the unique `submission_id` (made by the migration, so always there; `ensureIndexes` no longer needed) → Prisma `P2002` → the earlier enquiry's id, reply "sent".
  - Email lower-cased in the service (MongoDB's model did it with `lowercase: true`; the form schema doesn't).
  - Empty admin note saves as `null` (was `$unset`).
  - "Database down" now also covers PostgreSQL, for every route (`isDatabaseDown` → `isPostgresDown`): Prisma's connection codes `P1000`, `P1001`, `P1002`, `P1008`, `P1017`, plus the `pg` driver's connection-timeout error (no code). Checked against a bad host, a refused port and an unreachable address.
- **New files:**
  - `src/server/db/paged-list.ts`: `pagedList()` (page, total, counts per status) and `containsAny()` (case-insensitive search over some columns). The Prisma version of `admin-list.ts`, which stays for cab enquiries and experiences until they move. `containsAny` escapes `%`, `_` and `\`: Prisma's `contains` doesn't, so a typed `%` matched every row (found by the test).
- **Changed files:**
  - `src/features/enquiry/server/enquiry.service.ts`: every Mongoose call replaced.
  - `src/server/db/prisma-errors.ts`: `isPostgresDown()`.
  - `src/server/utils/with-error-handler.ts`: `isDatabaseDown` also checks PostgreSQL.
  - `prisma/schema.prisma`: comment on `EnquiryStatus` points to `ENQUIRY_STATUS_LIST` (no database change).
- **Deleted:** `src/features/enquiry/server/enquiry.model.ts`.
- **Tested** on fresh `next dev` servers against Neon, with emails off for the test server only (`RESEND_API_KEY=off-for-tests` on the command line; `.env.local` untouched), a throwaway admin inserted directly (the owner's admin exists, so `admin:create` refuses; the owner's account was not touched) and 25 seeded older enquiries for paging. 35 checks passed:
  - Form: empty 422, past date 422, valid 200, same submissionId again 200 with no second row, honeypot 200 with nothing saved, tour slug → our tour title, unknown slug → no tour, 6th from one IP in 10 minutes 429.
  - Admin list: counts per status, 20 per page / 2 pages / page 2 has 13, newest first, search ignores case and matches name/email/phone/tour title only, `%` and `seed_` are plain text.
  - Detail: bad id 404, unknown UUID 404, fields correct (email lower-cased, children 0).
  - Update: bad status 422, status + note, empty note removes it, unknown UUID 404, tab counts move.
  - Pages: dashboard, list, list with tab, detail 200.
  - Database unreachable (a second server with a bad `DATABASE_URL`): the form answers 503 "We couldn't save your query just now. Please WhatsApp or call us…", error logged.
  - Type check and lint pass. All test enquiries and the test admin deleted (0 enquiries; only the owner's admin left).
- **Known gap (until audit moves):** enquiry updates are not written to the audit log (logged, never blocks).

### 2026-12-05: Database switch, step 7: cab enquiries moved to PostgreSQL
- **Status:** Done. The cab enquiry form (`POST /api/cab-enquiry/`), the dashboard count, and the admin cab enquiry list, detail and update use PostgreSQL (`cab_enquiries`).
- **Approach:** The same as enquiries (step 6): `submission_id` unique → `P2002` → "sent" with the earlier id; email lower-cased in the service (the form schema doesn't, MongoDB's model did); empty note → `null`; `isUuid` for ids; `pagedList` + `containsAny` (searches name, email, phone, pickup, drop, vehicle; `%` and `_` escaped); database down → 503 with the phone number. Every dropdown value in `content/cabs/form.json` fits its column (longest: location 24, time 8, vehicle 27, country code 4).
- **Changed files:** `src/features/cabs/server/cabs.service.ts` (every Mongoose call replaced); `prisma/schema.prisma` (comment on `CabEnquiryStatus` only; no database change).
- **Deleted:** `src/features/cabs/server/cabs.model.ts`.
- **Tested** on a fresh `next dev` (port 3466) against Neon with emails off for the test server only, a throwaway admin and 25 seeded older cab enquiries. Next.js 16 allows one dev server per project folder, so the owner stopped theirs for the test. 35 checks passed:
  - Form: empty 422, pickup not in today's options 422, 5-digit phone 422, past date 422, valid 200, same submissionId 200 with no second row, honeypot 200 with nothing saved, empty page → saved with no page, 6th from one IP in 10 minutes 429.
  - Admin list: counts, 20 per page / 2 pages / page 2 has 12, newest first, search by email (any case, saved lower-cased), pickup, vehicle, phone; `%` is plain text.
  - Detail: bad id 404, unknown UUID 404, every field correct. Update: bad status 422, status + note, empty note removes it, unknown UUID 404, tab counts move. The enquiries list is unaffected.
  - Pages: dashboard, list, list with tab, detail 200.
  - Database unreachable (a second server with a bad `DATABASE_URL`): 503 "We couldn't save your query just now. Please WhatsApp or call us…", error logged.
  - Type check and lint pass. All test data deleted (0 cab enquiries, 0 enquiries; only the owner's admin left). Leftover processes from an earlier stuck test script were stopped.
- **Known gap (until audit moves):** cab enquiry updates are not written to the audit log.

### 2026-12-05: Database switch, step 8: audit log moved to PostgreSQL
- **Status:** Done. Recording entries, the Activity page (list + tabs) and the History panel on each record use PostgreSQL (`audit_log`). Entries for login/staff/enquiry/cab changes are saved again (they were skipped since step 4).
- **Approach:**
  - `recordAudit`: actor and target saved as flat columns (actor_id/name/email, target_type/id/label), `changes` as JSON. Still never throws. A target id that isn't a UUID is refused with a clear log line: this is the case for **experiences until they move** (their ids are still MongoDB ids), so experience edits are not audited for now.
  - `listAudit`: uses `pagedList`; the tabs are the target types (groupBy `targetType`).
  - `auditFor`: `isUuid` check, newest 30.
  - Reading `changes` (JSON) is defensive: malformed items are skipped.
- **Changed files:** `src/features/audit/server/audit.service.ts` (rewritten for Prisma); `prisma/schema.prisma` (comment: values are cut to 500 characters, not 600; no database change).
- **Deleted:** `src/features/audit/server/audit.model.ts`.
- **Not moved:** old audit entries in the owner's MongoDB test database (test data; the switch moves no data).
- **Tested** on a fresh `next dev` (port 3468) against Neon, emails off, with a throwaway admin, one seeded enquiry and one seeded cab enquiry. 14 checks passed: enquiry update, save with no change, cab enquiry update, staff create / update (permissions + deactivate) / password reset, own password change; Activity page lists them, tabs `staff` and `cab_enquiry` show only their entries; History on the enquiry (shows the note), cab enquiry and staff pages. Database: exactly 6 rows (none for the unchanged save), each with the right action, target label, actor and changes; all target ids UUIDs. No audit errors in the server log. Type check and lint pass. All test data deleted (0 audit rows; only the owner's admin left).

#### What is left of the switch (5 Dec 2026)
| Piece | Files | Notes |
|---|---|---|
| Experiences | `experiences.service.ts` (20 MongoDB calls), `experiences.model.ts` | Used by the public `/experiences/<slug>/` pages, destination pages, `live-slugs` (proxy), and the admin list/editor/API. Fills the new `title` / `location` columns on every save. Keeps the "someone else saved first" check on `updatedAt`. |
| Content import | `scripts/import-content.ts` | Fills `experiences` from `src/content/experiences/*.json` (the source). Run once on PostgreSQL after the move. |
| Remove MongoDB | `mongodb.ts`, `admin-list.ts`, MongoDB parts of `with-error-handler.ts`, `api/health/route.ts` (ping PostgreSQL instead), `MONGODB_*` in `server-env.ts` and `.env.local`, the `mongoose` package | Last step, once nothing imports them. |
| Data | none to copy | MongoDB holds only test data. Experiences come from the JSON files; the owner's admin is already in PostgreSQL. |

### 2026-12-05: Database switch, step 9: experiences and the content import moved to PostgreSQL
- **Status:** Done. The website's experience pages, the destination pages' experience lists, `/api/content/live-slugs/` (used by the proxy for 404s), the admin list / editor / create / publish, and `npm run content:import` use PostgreSQL (`experiences`). Experience edits are audited again (their ids are UUIDs now). Every feature is off MongoDB; only the leftovers below still import it.
- **Approach:**
  - `content` (the whole experience minus the slug) is a JSON column, checked by zod on every save and every read, as before. `title` and `location` (copies of content.title / content.location.name) are written on every save and import, and the admin search uses them with `slug`.
  - "Someone else saved first": `update({ where: { id, updatedAt: version } })`; no match → Prisma `P2025` → 409. Exact because `updated_at` is stored to the millisecond, like the version string.
  - Duplicate slug on create → `P2002` → 422 "An experience with this address already exists."
  - Website reads keep `"use cache"` + the `experiences` tag; admin saves still expire it.
  - Import: compares the stored JSON with the file (key order doesn't matter), also refreshes `title` / `location`, clears "last saved by" when it overwrites.
- **Changed files:** `src/features/experiences/server/experiences.service.ts`, `scripts/import-content.ts`, `src/content/destinations/index.ts` (comment only).
- **Deleted:** `src/features/experiences/server/experiences.model.ts`.
- **Database:** `npm run content:import` run on the owner's Neon: 3 experiences added (published); a second run: 3 unchanged.
- **Tested** on a fresh `next dev` (port 3469) against Neon, emails off, with a throwaway admin. 32 checks passed:
  - Website: the 3 experience pages 200, unknown slug 404, live slugs = the 3, Meghalaya experiences page lists them.
  - Admin list: 3 published / 0 draft; row has title, location, package count, from price; search by title (any case), location and slug.
  - Detail: bad id 404; experience + version. Save → 200 with a new version and the website shows the change at once; save with the old version → 409; empty title → 422.
  - Unpublish → page 404 and gone from live slugs; publish → 200 again.
  - Create from a copy → draft (201), not on the website; same slug again → 422.
  - Admin pages (list, draft tab, editor, new, new draft) 200; History shows the edits.
  - No errors in the server log. Type check and lint pass.
- **Cleanup:** the test copy, test admin and its audit rows deleted; the edited experience restored from its JSON file by `content:import` (1 updated, then 3 unchanged). Database now: 3 published experiences, 0 audit rows, 0 enquiries, 0 cab enquiries, only the owner's admin.
- **Left (last step):** remove MongoDB: `src/server/db/mongodb.ts`, `src/server/db/admin-list.ts` (+ `escapeRegex` in `list-query.ts`), the MongoDB parts of `with-error-handler.ts`, `api/health/route.ts` (check PostgreSQL), `MONGODB_*` in `server-env.ts` / `.env.local`, the `mongoose` package; then a production build.

### 2026-12-05: Database switch, step 10: MongoDB removed; switch complete
- **Status:** Done. Nothing in the code uses MongoDB; the `mongoose` package is uninstalled. The site runs on PostgreSQL (Neon) through Prisma 7.10.1.
- **Changed files:**
  - `src/server/utils/with-error-handler.ts`: Mongoose checks removed (validation, cast, duplicate key 11000, server selection). Prisma `P2002` the service didn't handle → 409 "Already exists"; `P2025` → 404 "Not found"; `isDatabaseDown` = `isPostgresDown`. `isDuplicateKeyError` removed.
  - `src/app/api/health/route.ts`: checks PostgreSQL (`adminUser.count()`) instead of pinging MongoDB.
  - `src/config/server-env.ts`: `MONGODB_URI` / `MONGODB_DB_NAME` removed.
  - `src/server/utils/list-query.ts`: `escapeRegex` removed (MongoDB only; `containsAny` escapes LIKE).
  - Comments that said MongoDB: `src/proxy.ts`, `src/content/experiences/slugs.ts`, `src/content/served-paths.ts`, `src/server/utils/rate-limit.ts`, `src/server/db/paged-list.ts`, `ids.ts`, `prisma-errors.ts`, both enquiry services, `auth.service.ts`, `prisma/schema.prisma` (comments only; no database change, `migrate status` up to date).
  - `README.md`: environment table (`DATABASE_URL`, `DIRECT_URL`) and a new "Database" section (`db:migrate`, `db:deploy`, `content:import`, `admin:create`; order for a new database).
  - `package.json`, `package-lock.json`: `mongoose` removed.
- **Deleted:** `src/server/db/mongodb.ts`, `src/server/db/admin-list.ts`.
- **Checks:** no "mongo" left in `src`, `scripts`, `prisma` (only travel text in content JSON). Type check, lint pass. `npm install` still runs `prisma generate` (npm 11 skips three dependencies' own install scripts until approved with `npm install-scripts approve`; nothing needs them so far). **Production build passes:** 269 pages; the 3 experience pages prerendered from PostgreSQL. (`next dev` and `next build` use separate folders in Next.js 16, so the owner's dev server kept running.)
- **Full test on the owner's running server (port 3000), 64 checks, all passed:** health (PostgreSQL connected); home, tours list, a tour, Meghalaya hub and experiences, the 3 experience pages 200, unknown experience 404, live slugs; enquiry form (empty / past date 422, valid from a tour page saved, same submission saved once, honeypot nothing saved); cab form (empty / pickup not in options / 5-digit phone 422, valid saved, same submission once, honeypot); login (wrong password 401, other website 403, email in capitals OK, no cookie → login page); enquiries admin (counts with 25 seeded, paging, newest first, search incl. `%`, bad id 404, update, empty note, detail + History); cab enquiries admin (counts, search, update, unknown id 404, pages); staff (create, duplicate 409, staff login + 403 on staff API, permissions + deactivate → their session 401, reset password, own role 403, pages); experiences (list, search, save → website at once, old version 409, empty title 422, unpublish 404, publish, create draft hidden, same address 422, editor + History); Activity page and tab; dashboard and account; own password change; logout → 401. Audit: 12 rows, one per change. No errors in the server log apart from the two emails below. The spam limit (5 per IP per 10 minutes) was not repeated there (it needs 10 more real emails); it passed on the test servers.
- **Emails: Resend refused both test notifications** (`[email] Resend refused …`). Not caused by the switch: `EMAIL_FROM` uses `resend.dev`, which only delivers to the Resend account's own address, and the `ADMIN_EMAIL` in use is the second of two different `ADMIN_EMAIL` lines in `.env.local`, an `@123.com` address. Forms still save (email never blocks them). **Owner:** keep one `ADMIN_EMAIL` line, set to the Resend account's own address (or verify a domain in Resend and use it in `EMAIL_FROM`).
- **Cleanup:** all test rows deleted (26 enquiries, 26 cab enquiries, 12 audit rows, test experience, 2 test users); the edited experience restored from JSON by `content:import`. Database: 3 published experiences, the owner's admin, nothing else. The owner's running server still shows the test summary on `/experiences/shillong-after-dark/` from its cache until restarted (or up to an hour), as the import script notes.
- **Owner can now delete** `MONGODB_URI` and `MONGODB_DB_NAME` from `.env.local` (nothing reads them).

- **Email re-checked (5 Dec, after the owner fixed `ADMIN_EMAIL`):** one test enquiry through the running server (name "Email Test (Claude)", tour "10 Days Mesmerizing Assam Tour", submissionId `f3851fc3…`): saved, reply 200, server log `[email] Sent 01a2450d-825f-7a8e-9f8c-38adebb9f866`, no errors. The enquiry was left in the database so it can be matched with the email in the admin.

### 2026-12-05: Destinations step 1: Prisma model and service with cached reads
- **Status:** Done. Nothing uses it yet: the destination pages still read `src/content/destinations` until the next step switches them.
- **Decision (owner):** attractions stay inside their destination's record (each still gets its own page), not a separate table.
- **Database:** migration `20261205080505_destinations`: enum `DestinationStatus` (`published`, `draft`) and table `destinations`: `id` (UUID v7), `slug` (unique, varchar 120), `status` (default draft), `content` (JSONB: the whole destination as `destinationSchema` describes it, minus the slug), `name` (copy of content.name, for the admin list), `updated_by_id`, `updated_by_name`, `created_at`, `updated_at`; indexes on `status + created_at desc` and `created_at desc`. Same pattern as `experiences`. The table is empty (the import comes with the switch).
- **Service** `src/features/destinations/server/destinations.service.ts` (cached with `"use cache"`, `cacheLife("hours")`, tag `destinations`):
  - `getDestination(slug)`: the published destination, checked by zod; listings sorted by `rank` and only those whose experience is published (so it is also tagged `experiences`). Null for unknown, draft, malformed slug, or data that fails the check (logged as `[destinations]`).
  - `listLiveDestinations()`: `{ slug, name, attractions: slug[] }` for every published destination that passes the check, A–Z (for the header, search and the proxy's 404 check later).
  - `listLiveDestinationSlugs()`: the slugs of that same list.
- **Not done yet (next steps):** import from JSON, switching the six destination pages, proxy / served paths / header / search, admin service and screens, `destinations` permissions and audit type.
- **Tested** with a temporary route on a production build (`next start` on 3457) and three temporary rows (Meghalaya published, a draft, a published row with broken data): Meghalaya returned with 13 listings in rank order, 8 attractions, 9 cab cards; draft, broken, unknown and `../x` all null; the broken row logged and left out of both lists; second read from the cache (0–2 ms vs 494 ms). Route, rows and script deleted afterwards (table empty again). `prisma migrate status` up to date; type check and lint pass.
- **Owner:** restart `npm run dev` before the next step: the running server still holds the Prisma client from before this table existed.

### 2026-12-05: Destinations step 2: pages read PostgreSQL; references checked
- **Status:** Done. The six destination pages and site search read the `destinations` table. Still on the JSON (next step): the proxy's 404 check (`meghalaya.json`, `destinationSlugs`), `served-paths.ts` and the header's "Destinations" link.
- **Import:** `npm run content:import` now also imports `src/content/destinations/data/*.json` (`-- --only destinations`). Experiences run first. Same rules as experiences (match by slug, new = published, changed = overwritten, status kept, never deletes). Meghalaya imported (published); a second run reports it unchanged.
- **References** (`src/features/destinations/server/destination-references.ts`, `checkDestinationReferences`): when saving (the import now, the admin later) every tour listing must point at an experience that exists (a draft is fine) and every cab card at an existing `/cars/` page; errors come back per field (`listings.2.experience`, `cabs.1.slug`) and stop the import. On the website they are never errors: `getDestination` leaves out listings whose experience isn't published and cab cards whose page doesn't exist. The cab-page check moved out of `destinationSchema` (it used to hide nothing but would have failed the whole destination). `destinationSchema` now also refuses two attractions with the same address (each has its own page).
- **Service:** `getHubCabs` moved into `destinations.service.ts` (cab cards with titles from the cab pages).
- **Pages:** `/destinations/[slug]/`, `/tours/`, `/experiences/`, `/attractions/`, `/attractions/[place]/`, `/cabs/` import from the service; `generateStaticParams` reads the published destinations (attraction pages from `listLiveDestinations`). A destination published later renders on its first visit. Search index reads the service and, like experiences, still works if the database can't be read.
- **Removed:** `src/content/destinations/index.ts` (the JSON loader). `data/meghalaya.json`, `schema.ts` and `slugs.ts` stay (import source, the zod contract, URL helpers).
- **Tested** on a production build (`next start` on 3457, Neon): all six page types 200 (hub, tours, things to do, attractions, Nohkalikai Falls, cabs), unknown destination and unknown attraction 404, search has 1 destination + 8 attractions. With a temporary test login: unpublishing "Shillong After Dark" through the admin API removed its listings from the hub (4 links → 0) and Things to Do (17 → 0) on the next visit; republishing brought them back; a cab card pointed at a missing page was left out (12 cab links → 11). Offline: the real file has no broken references; a broken copy reported `listings.2.experience` and `cabs.1.slug`; a duplicate attraction address is refused. Afterwards the import restored Meghalaya, and the test login, its session and 2 audit rows were deleted. Type check, lint and build pass.
- **Owner:** restart `npm run dev`: it needs the new Prisma client to read the `destinations` table.

### 2026-12-05: Destinations step 3: proxy, served paths and header read the database
- **Status:** Done. Nothing on the website reads `meghalaya.json` any more; it is only the import source.
- **Proxy:** `/api/content/live-slugs/` now also returns `destinations` and `attractions` (`<destination>/<attraction>`); `src/proxy.ts` and `src/server/content/live-slugs.ts` use them for the real 404 on unknown destinations, sections and attractions (same 15 s refresh as experiences).
- **Served paths:** every destination page path counts as served (`isDestinationPath`), like experiences. The sitemap is unchanged (destinations were already left out).
- **Header:** `SiteHeader` is async and links to the first published destination (A–Z); with none published, or if the database can't be read, the link is left out.
- **Experience breadcrumb:** `destinationPathForRegion(region, liveSlugs)` now gets the published list.
- **Removed:** `destinationSlugs` from `src/content/destinations/slugs.ts`.
- **Effect:** every page shows the header, so every page now needs the database at build and refreshes about hourly; a destination published or unpublished by the admin (next step, expire the `destinations` tag) will update the header too.
- **Tested** on a production build: the six Meghalaya page types 200; unknown destination, section and attraction, `/destinations/` and an unknown page 404; header and experience breadcrumb link to Meghalaya; sitemap has no destination pages; a temporary destination added after the build opened (200) with its unknown attraction 404. Temporary rows and scripts removed. Type check, lint and build pass.
- **Left to do:** destinations admin service, API and screens; `destinations` permissions and audit type.

### 2026-12-05: Destinations step 4: admin service functions and API (no screens yet)
- **Status:** Done, except the re-test of the proxy's new "check again" timing (see below).
- **Permission and audit:** `destinations:view` / `destinations:edit` added to `PERMISSION_SECTIONS` (the staff form shows it); audit actions `destination.create` / `destination.update`, target type `destination` (migration `20261205092814_audit_destination` adds it to the `AuditTargetType` enum), sentences "added / edited / published / unpublished the destination …", an Activity tab, `ADMIN_PATHS.destinations` (screens not built: links there 404 for now).
- **Service** (`destinations.service.ts`, same rules as experiences): `listDestinationsAdmin` (status tabs, search on address and name, 20 a page), `getDestinationAdmin`, `createDestination` (draft; duplicate address → 422 on `slug`), `saveDestination` (whole destination + `version`; someone saved first → 409; `name` copied for the list), `setDestinationStatus`. Every save and publish runs the zod check and the link check (listing experiences and cab pages must exist) → 422 with field errors. Saving a published destination or publishing / unpublishing expires the `destinations` tag. `contentChanges` (audit "what changed") moved to `src/server/content/content-changes.ts`, shared with experiences.
- **API** (`/api/desk-7q4m9/destinations/`): `GET` list, `POST` create; `/:id/` `GET`, `PUT`; `/:id/status/` `PATCH`. 1 MB body limit on POST/PUT.
- **Bug found and fixed (from step 3):** the header read destinations from the database, and the header is in every page's shared shell. When the `destinations` tag was expired (any save / publish), every page with an address parameter (tours, cab pages, old pages like /about-us/, experiences, destinations) failed to rebuild that shell: 500. Fix: the header links to a fixed `/destinations/` again, and `src/app/destinations/route.ts` sends it on (307) to the first published destination, or `/tours/` if none. **Rule: nothing in the shared page shell (header, footer, SiteShell) may read the database.**
- **Proxy timing fix:** a slug that isn't on the proxy's live list is now re-checked straight away (at most every 2 s) instead of waiting up to 15 s, so a page republished a moment ago doesn't 404. Re-tested on the owner's `next dev` (port 3000): republishing Meghalaya gave 200 on the hub and an attraction at once (before the fix: up to 15 s of 404); unpublishing gave 404 at once; tours and experiences stayed 200. That run also found Meghalaya still unpublished, left so by the earlier stopped test (the import keeps status); it is published again. Test login and its audit rows removed.
- **Tested** on a production build with temporary logins (edit / view only): list, counts, search, get, unknown id 404; empty name 422; broken listing and cab links 422 with both fields; view-only save 403, view-only list OK; save → new tagline on the hub at once; same version again 409; duplicate address 422; new destination draft, its page 404; unpublish → hub and attraction 404, header link → `/tours/`; republish → page back (after the fix above); bad status 422; other website 403; no login 401. After the shell fix, tours, cab pages, /about-us/, experiences and home stayed 200 through save, unpublish and republish. Afterwards the test logins, 8 audit rows and the test destination were deleted and the import restored Meghalaya. Type check, lint and build pass.
- **Note:** the admin lives at `/desk-7q4m9/` (moved off `/admin/` in commit 0011604); `/admin/` answers 404 on purpose.

### 2026-12-05: Dev warning "encountered URL data during prerendering" fixed
- **Why it came:** Next 16 (with `cacheComponents`) checks in dev whether a click to each page can show something new at once ("instant navigation"). The 14 public pages with an address parameter (`/tours/[slug]`, `/destinations/[slug]/…`, `/experiences/[slug]`, `/cars/[slug]`, `[page]`, `/places/[slug]`, `/blog/[slug]`, `/taxi-packages/[slug]`, `/tours/page/[n]`) read `params` at the top and build the whole page from it, so a click waits for the server. Not a bug and dev-only; it existed before the database work (also on `/tours/[slug]`).
- **Fix:** `export const instant = false` on those 14 pages (the documented "[block]" option): it states that a click waits for the page, which is how they already work, and keeps the check on for every other page. The other option (a `<Suspense>` loading skeleton per page) would need a skeleton design per page type and could lose the 404 status for unknown addresses.
- **Checked:** the destination, tour and experience pages open with no warning in the console.

### 2026-12-05: Destinations step 5: admin screens
- **Status:** Done. Destinations are fully editable from the admin.
- **Screens** (sidebar "Destinations", pin icon, needs `destinations:view`): `<ADMIN_BASE>/destinations/` list (tabs All / Published / Draft, search by name or address, tours and attractions per destination, last saved and by whom); `/:id/` edit form in 15 sections (Basics, Search engines, Top of the page, Themes, Tours, Attractions, Cabs, Reviews, Travel info, Itineraries, Good to know, FAQs, Section pages, Guides, Nearby and links) with History; `/new/` add as draft (needs edit). Dashboard's "being added" list no longer shows destinations.
- **Form details:** themes are defined once (Themes section); tours, attractions and cab cards pick theirs with tick boxes (`Choices`, new in `form-kit.tsx`), so no one can type a theme that doesn't exist. A tour picks its experience page and a cab card its `/cars/` page from drop-downs (`destinationLinkOptions` in the service: experiences incl. drafts, cab pages with their h1 titles; needs only `destinations:view`).
- **Shared editor frame:** `src/features/admin-shell/components/content-editor.tsx` (`ContentEditor`, `EditorSectionCard`, `PublishStatusPill`): action bar, save / publish requests, section menu that follows the scroll, error list with jump, leave-without-saving popup. The experience editor now uses it too (same behaviour); the next content types only lay out their fields.
- **New files:** `content-editor.tsx`; `src/features/destinations/components/editor/destination-editor.tsx`, `editor/blanks.ts`; pages `src/app/desk-7q4m9/(panel)/destinations/page.tsx`, `[id]/page.tsx`, `new/page.tsx`.
- **Changed files:** `form-kit.tsx` (`Choices`), `experience-editor.tsx` (on the shared frame), `destinations.service.ts` (`destinationLinkOptions`), `admin-nav.ts`, `server/nav.ts`, `admin-shell.tsx`, `config/admin.ts`, `dashboard.tsx`.
- **Tested** in the browser on the owner's `next dev` with a temporary login (destinations + experiences edit): list and sidebar; Meghalaya loads into all 15 sections (13 tours with their experience set, cab cards with page titles, theme tick boxes); tagline saved → hub showed it; empty name and a tour with no themes → field errors, error list, section counts, jump opens the tour; new destination filled in and added as a draft → its page 404, Publish → 200, History shows added and published; the experience editor (now on the shared frame) saved a title change and the live page showed it. Afterwards the test login, its 4 audit rows and the test destination were deleted and the import restored Meghalaya and the experience. Type check and lint pass.
- **Owner:** the running dev server may show the test experience title "(editor test)" from its cache until it refreshes (up to an hour) or `npm run dev` is restarted; the database is already restored.

### 2026-12-05: Tours steps 1–3: Prisma model, zod schema, import
- **Status:** Done. 93 tours are in the database, all published. Nothing reads them yet: the tour pages, `/tours/` and the cards still read `src/content/tours.ts` and `tour-archive.ts` until the service and page steps.
- **Database:** migration `20261205103914_tours`: enum `TourStatus` (`published`, `draft`); table `tours`: `id` (UUID v7), `slug` (unique, varchar 120), `status` (default draft), `content` (JSONB: the tour as `tourSchema` describes it, minus the slug), `title` (copy of content.title, for the admin list), `sort_order` (position on `/tours/`), `updated_by_id`, `updated_by_name`, `created_at`, `updated_at`; indexes on `status + sort_order`, `status + created_at desc`, `created_at desc`. Also adds `tour` to the audit log's `AuditTargetType` (the TypeScript list in `audit.types.ts` gets it with the permissions/audit step). Same pattern as `experiences` and `destinations`.
- **Zod schema** `src/content/tours/schema.ts` (safe for the browser): the old tour shape with limits on every text field, plus:
  - `card: { image, includes[] }`: the tour's card on `/tours/` and in suggestions. Its title, duration and price come from the tour itself, so a card can no longer disagree with its page (the old site's copied cards differed in 8 titles, 11 durations, 2 prices).
  - `related: { title, slugs[] }`: "Suggested Tour Packages" by slug (no copied cards); a tour can't suggest itself or the same tour twice.
  - Removed: `url` (always `/tours/<slug>/`) and `enquiry.cf7FormId` (WordPress form id).
  - Links in text must start with `/`, `#`, `https://`, `http://`, `mailto:` or `tel:`.
  - Prices stay text (`"38,750"`, `"1000/-"`); numbers come with online booking.
  - Also exports `tourPath`, `TOUR_SLUG_PATTERN`, `CONTENT_BLOCK_TYPES`, `MAIN_SECTION_KINDS` and the same type names as `src/content/tours.ts`, so the page switch is an import change.
- **Admin schema** `src/features/tours/tours-admin.schema.ts`: `saveTourSchema` (tour + version), `createTourSchema`, `tourStatusSchema`, `checkTour()` (field errors by path), like destinations.
- **Import:** `npm run content:import -- --only tours` (also part of the plain `npm run content:import`). Reads the 93 old-shape files in `src/content/tours/` and the card list in `tour-archive.json`, turns each into a `tourSchema` tour (card photo from `/tours/`, the tour's first photo where the old card had none; card "includes" words; suggestion slugs; list order as `sort_order` 10, 20, …), checks every one and that every suggested tour exists, then adds / updates / leaves alone by slug. The files are not changed. `index.json` and the page-level settings in `tour-archive.json` (heading, SEO, 9 per page) are not imported; they stay files for now.
- **Tested:** type check and lint pass; dry run 93 to add; import 93 added; second full import 0 changed for experiences (3), destinations (1) and tours (93); read back from the database: 93 rows, all published, all pass `tourSchema` again, order matches `/tours/`.
- **Owner:** restart `npm run dev` before the next tours step: the running server's Prisma client was made before the `tours` table existed.

### 2026-12-05: Tours steps 4–5: service with cached reads; tour pages read the database
- **Status:** Done. `/tours/<slug>/`, `/tours/` and `/tours/page/<n>/` read PostgreSQL. Not yet switched (later steps): the enquiry service, home sections, cab blocks, old-site page view, search index, served paths, sitemap and the proxy still read `src/content/tours.ts` / `tours/index.json`.
- **Service** `src/features/tours/server/tours.service.ts` (cached with `"use cache"`, `cacheLife("hours")`, tag `tours`):
  - `getTour(slug)`: the published tour, checked by zod. Null for unknown, draft, malformed slug, or data that fails the check (logged as `[tours]`).
  - `listTourCards()`: every published tour that passes the check as a card (`TourListCard`: slug, href, title, image, duration, first price with "Starting From:", includes), in `sort_order`, ties by id.
  - `getTourCards(slugs)`: cards in the given order, unknown and unpublished left out. `listLiveTourSlugs()`. `tourTitle(slug)`: now async, published tours only (the enquiry service switches to it in a later step).
  - Admin functions (list, get, create, save, publish) come with the permissions / API step, since they need `tours:*` permissions and audit actions.
- **Pages:**
  - `/tours/[slug]/`: `generateStaticParams` from the database; canonical and structured data use `tourPath(slug)` (the `url` field is gone); "Suggested Tour Packages" is built with `getTourCards(related.slugs)`; the section hides if none of them is published.
  - `/tours/` and `/tours/page/<n>/`: `TourArchiveView` (now async) shows `listTourCards()`. Heading, SEO, 9 per page, "Load More" and the button labels still come from `tour-archive.json` (`archiveLabels` new in `tour-archive.ts`).
  - Cards now show the tour's own title, duration and first price (fixes the copied cards on these pages); a tour without a price shows no "Starting From:" line instead of an empty amount.
- **Components:** tour components import types from `src/content/tours/schema`; `RelatedTours` takes `{ title, cards }`; `ArchiveCard` takes a `TourListCard` plus labels. `features/tours/server/.gitkeep` removed.
- **Known gap until the proxy step:** the proxy still decides which tour addresses exist from `tours/index.json`, so a tour added later (not in that file) gets a 404 from the proxy, and an unpublished tour's prerendered page keeps showing for up to an hour (no admin save expires the tag yet).
- **Tested:** type check, lint and production build pass (93 tour pages and `/tours/page/2–10/` prerendered from the database). On `next start` (port 3457): `/tours/`, `/tours/page/2/`, `/tours/page/10/`, three tour pages 200; `/tours/page/11/` and an unknown tour 404; `/tours/page/1/` 301; `/tours/` shows 93 cards in the old order; Shillong One Day Tour shows 10 suggested tours in the same order as before; the snorkeling card has no empty price; canonical correct; no errors in the server log.
- **Owner:** restart `npm run dev`: the running server's Prisma client was made before the `tours` table existed, so tour pages fail in dev until then.

### 2026-12-05: Tours steps 6–8: every tour card from the database; other readers; permissions and audit
- **Status:** Done. Nothing on the website reads `src/content/tours.ts` or `tours/index.json` any more (both stay until the clean-up step; `index.json` is still written by the old sync script).
- **Step 6, cards:**
  - Home (`tours-section.tsx`, now async): the snapshot still picks which tours each rail shows; title, photo, duration and price come from the tour (`liveTourCardsBySlug`). Durations keep the home's short form via `shortDuration` ("10 Days / 9 Nights" → "10D/9N"; matches all 40 cards the old home showed). Unpublished tours are left out; an empty rail is hidden. The 3 cards that showed the grey placeholder now show the tour's card photo.
  - Cab pages (`CabBlocks`, now async): same for their tour rails (7 cards on the airport page).
  - Old-site pages (`LegacyPageView`, now async): keep their own card text and layout until "Other pages" moves into the database; only cards for unpublished tours are left out (an empty card group is hidden), so no card leads to a 404.
  - New in `src/content/tours/slugs.ts` (no imports, safe for the proxy and the browser): `tourPath`, `isTourPath`, `tourSlugFromHref` (also full kajaawa.com links), `shortDuration`. `tourPath` moved here from `schema.ts`.
- **Step 7, other readers:**
  - Enquiries: `enquiry.service.ts` awaits `tourTitle()` from the tours service: published tours only; an unknown or unpublished slug is saved as a general query. Admin enquiry pages and the email use the title saved on the enquiry (unchanged).
  - Search index: tours from `listTourCards()`; search still works if the database can't be read.
  - `served-paths.ts`: every `/tours/<slug>/` counts as served (`isTourPath`), like experiences.
  - Sitemap: now async; lists the published tours itself (if the database can't be read it still answers, without tours).
  - Proxy: `/tours/<slug>/` asks `isLiveSlug("tours", …)`; `/api/content/live-slugs/` now returns `tours` too. A tour published later is reachable at once; an unpublished one 404s within about 15 seconds.
- **Step 8, permissions and audit:**
  - `tours` section in `permissions.ts` (`tours:view`, `tours:edit`; like the other sections, publish is part of edit). The staff form picks it up.
  - `ADMIN_PATHS.tours`; sidebar item "Tours" (depart icon, needs `tours:view`) with `ready: false` ("Soon", not linked) until the screens exist.
  - Audit: actions `tour.create`, `tour.update` (texts: added / edited / published / unpublished the tour), target type `tour` (the database enum got it in step 1), Activity tab "Tours", history links to the tours list, `auditFor` checks `tours:view`.
- **Tested:** type check, lint and production build pass (275 pages). On `next start` (3457), with one tour (`zip-lining-in-dawki-meghalaya`) set to draft before the build: its page 404s (proxy), `/api/content/live-slugs/` lists 92 tours without it, and it is gone from the home page, `/tours/` (92 cards), the Cherrapunji and Assam guides and the sitemap. Home: 50 tour cards, 40 with "10D/9N" durations, as before; cab page 7 cards; old-site pages 200. Afterwards the tour was set back to published (import: 93 unchanged) and the site rebuilt. Enquiries were not submitted in the test (it would send a real email); the change there is one awaited call.
- **Owner:** restart `npm run dev` if you haven't since the tours table was added.

### 2026-12-05: Tours steps 9–10: admin service and API; shared block editor
- **Status:** Done. Tours can be listed, added, edited and published through the API (Postman); the edit screens come next and will use the block editor.
- **Step 9, service** (`tours.service.ts`, each function checks `tours:view` / `tours:edit`; publishing is part of edit):
  - `listToursAdmin` (tabs All / Published / Draft, search by address or title, 20 per page, in `/tours/` order so drafts sit where they will appear), `tourOptions` (every tour incl. drafts, for the "suggested tours" picker), `getTourAdmin`, `createTour` (draft; at the end of `/tours/`, i.e. highest `sort_order` + 10, unless `sortOrder` is given), `saveTour` (whole tour + optional `sortOrder`; `version` must match or 409; the address can't change), `setTourStatus`.
  - Every save and publish checks the tour with zod and that each suggested tour exists (drafts allowed; the website skips unpublished ones). Errors come back per field, e.g. `related.slugs.0`, `main.0.blocks.0.content.0.href`.
  - Saving a published tour, publishing and unpublishing expire the `tours` cache tag, so the tour page, `/tours/`, every card, the sitemap and the proxy list change on the next visit. Audit: `tour.create`, `tour.update` (field changes, `sortOrder` changes, status).
  - `tours-admin.schema.ts`: `sortOrder` (whole number 0–1,000,000) optional on save and create. New `tours-admin.types.ts` (`AdminTourRow`, `AdminTour`, `TourOption`).
- **Step 9, API** (`src/app/api/desk-7q4m9/tours/`, 1 MB body limit; the largest tour is about 33 KB):
  - `GET /tours/?status=&q=&page=` list · `POST /tours/` `{ tour, sortOrder? }` → 201 draft
  - `GET /tours/:id/` · `PUT /tours/:id/` `{ tour, version, sortOrder? }`
  - `PATCH /tours/:id/status/` `{ status: "published" | "draft" }`
- **Step 10, block editor** (shared, for tours now and cab pages / other pages later):
  - `src/features/admin-shell/components/block-editor.tsx`: `BlockList` (blocks as cards with a type tag and a one-line summary; add at the end or after any block, move up / down, remove with a confirm; new blocks and blocks with errors open by themselves), `InlineText` (text with bold and links), `InlineLines` (list items, one per line), `TableGrid` (header + rows as a grid of boxes; add / remove rows and columns, removing a column asks first). Each content type passes its own `BlockKind`s.
  - Bold and links are typed as `**bold**` and `[link text](/address/)`, with Bold and Link buttons that add the marks around the selected words. `src/features/admin-shell/inline-markup.ts` converts between that text and the stored runs. Brackets not followed by a link address stay plain text ("[5]"); a backslash keeps a character as it is. Links must start with `/`, `#`, `https://`, `http://`, `mailto:` or `tel:`, so `javascript:` can't become a link.
  - Tour block kinds: `src/features/tours/components/editor/tour-blocks.tsx` (`TOUR_BLOCK_KINDS`, `TourBlocks`): Paragraph, List, Heading, Small label, Fact, Table.
  - Form kit: `set(path, value)` now also takes a function of the current value (used by lists and tables, so quick clicks in a row each count). `useEditor`, `IconButton`, `describedBy`, `textareaClass` exported for custom fields.
- **Tested:**
  - Markup round trip on every piece of formatted text in tours, cab pages and old-site pages: 8,010 checked, 0 differences (1,266 places where neighbouring plain runs merge into one, same page). Edge cases: escaped stars and brackets, unclosed bold, `javascript:` and addresses with spaces stay plain text.
  - API, 28 checks on `next start` with two temporary staff logins (one with `tours:edit`, one without): 401 / 403; list 93, counts, order, search, page 5 has 13; get; unknown and malformed id 404; empty title, `javascript:` link and missing suggested tour → 422 on the right field; stale version 409; save keeps the address and the tour page and `/tours/` card show the change at once; create → draft at `sort_order` 940, same address again 422, draft page 404; publish → page 200 and 94 cards; unpublish → 93 cards and the page 404s after the proxy's 15-second refresh; bad status 422.
  - Block editor in the browser, on a temporary page using `ContentEditor` and the real API, on "Adventure Camping in Dawki": Bold and Link wrap the selected words and select the address; table add row / column (fast clicks found a bug where the second click undid the first, fixed with the functional `set`), type in a new cell, remove a column (confirm) and a row; add a List block and type two items with bold and a link; move a fact up; remove a fact (confirm); Save → "Saved. The website shows the change now." and the public page showed every change.
  - Afterwards: the temporary page, the test tour, both test logins, their 5 sessions and 9 audit rows were deleted; the two edited tours were restored from JSON (import: 93 unchanged); type check, lint and production build pass.

### 2026-12-05: Tours step 11: admin screens; step 13: full test
- **Status:** Done. Tours are fully editable from the admin. Step 12 (clean-up) is deliberately not done: the owner's database is for testing, and the client's database will be filled from `src/content/tours/*.json` + `tour-archive.json` with `npm run content:import`. Until then the old files stay: `src/content/tours.ts` (no longer imported by the site), `tours/index.json`, the tour JSON files and both `scripts/sync-tour*.mjs`.
- **Screens** (sidebar "Tours", depart icon, needs `tours:view`; the "Soon" tag is gone and "Editing tours" left the dashboard's "being added" list):
  - `<ADMIN_BASE>/tours/` list: tabs All / Published / Draft, search by title or address, in `/tours/` order (20 per page), duration and first price, last saved and by whom; "Add tour" only with `tours:edit`. Cards on phones.
  - `/:id/` edit form in 12 sections: Basics (title, fixed address, duration), Search engines (title, description, share photo), Photos, Card (card photo, icon words), Prices, Page sections, Included / excluded, Policies, FAQs, Reviews, Suggested tours, Enquiry form; History panel underneath. View-only users see every field disabled and "View only".
  - `/new/`: add as a draft (needs `tours:edit`); it goes to the end of `/tours/` and opens its edit page.
- **Form details:**
  - Page sections are one reorderable list (shared `BlockList`, `typeKey="kind"`): Text (heading + blocks), Package includes, Highlights, Itinerary (days: title, what happens, notes), Hotels (options → stays). Free text and policies use the tour block editor.
  - Suggested tours: a list of drop-downs with every tour (drafts marked "(draft)", the tour itself left out), in order.
  - Fields the schema keeps as `null` when empty (share photo, card photo, duration, included/excluded, FAQs, reviews, suggested tours, adult/child limits) save `null`: new `nullable` option on form-kit's `Text`, `NumberField` and `Optional`.
  - The place on `/tours/` (`sort_order`) isn't in the form yet (the API accepts it); new tours go to the end.
- **New files:** `src/features/tours/components/editor/tour-editor.tsx`, `editor/blanks.ts`; pages `src/app/desk-7q4m9/(panel)/tours/page.tsx`, `[id]/page.tsx`, `new/page.tsx`. **Changed:** `form-kit.tsx` (`nullable`), `block-editor.tsx` (`typeKey`, `noun`), `admin-nav.ts` (Tours ready), `dashboard.tsx`.
- **Step 13, tested** on `next start` (3457) in the browser with three temporary logins (tours edit, tours view, no tours):
  - List: 93 tours in `/tours/` order, counts 93 / 93 / 0, search "kaziranga" 11, page 5 "81–93 of 93"; sidebar shows only the sections the user may see.
  - Edit "Shillong One Day Tour": all 12 sections load (4 photos, 5 page sections, 5 policies, 5 FAQs, 10 suggested tours). Changed the price, added a highlight, turned on Reviews and added one, cleared the share photo and the adult limit, added a suggested tour from the drop-down (the tour itself isn't offered), moved a page section. An empty title was refused before saving ("Title: Required.", field and section marked). Saved: the database has `ogImage: null`, `adultsMax: null`, passes `tourSchema`; the public page showed the new title, price, highlight, review, section order and the suggested card; History shows the edit.
  - Unpublish → `/tours/` 92 cards, the page 404 after the proxy refresh; Publish → 200 and 93 cards again.
  - Add tour: filled title, address, page title, price, duration and a Text section with a bold word → "Add as draft" opened its edit page, its page 404 while a draft; Publish → 200 with the bold word, price and duration, last of 94 cards on `/tours/`.
  - View-only login: no "Add tour", `/new/` sends to the dashboard, all 115 fields disabled and no buttons, API save and unpublish 403. No-tours login: no Tours in the sidebar, `/tours/` sends to the dashboard.
  - Public sweep: home, `/tours/`, `/tours/page/3/`, two tour pages, a cab page, a guide, an experience, the Meghalaya hub, sitemap and live-slugs 200; unknown tour 404; no errors in the server log.
  - Afterwards the test tour, the 3 logins and their 5 audit rows were deleted and Shillong was restored from JSON (import: 93 unchanged). Type check, lint and production build pass.
- **Seen while testing, not changed:**
  - A tour with no share photo has no `og:image` at all: the tour page sets its own `openGraph` without the site's default photo (this was already so before). The form's hint says so.
  - The dashboard tells a user whose only access is content (tours, experiences or destinations) "You don't have access to any sections yet", because it only counts the two enquiry sections (already so before tours).

### 2026-12-05: Destinations list page; share photos on tour pages; dashboard shows content sections
- **Status:** Done.
- **`/destinations/` is now a list page** (was a redirect to the first published destination, `app/destinations/route.ts`, deleted). The header's "Destinations" opens it, like "Tours" opens `/tours/`. Same layout as `/tours/`: big "Destinations" heading, a line of intro, then one card per published destination, A–Z: first slideshow photo, name, tagline, "13 tours · 8 attractions", buttons "Explore" (the hub) and "Tours" (`/destinations/<slug>/tours/`). Breadcrumb and ItemList structured data. If the database can't be read the page still answers, with a link to `/tours/`.
  - Data: `listDestinationCards()` in `destinations.service.ts` (built on the cached `getDestination`, so tour counts only include tours whose experience is published, and publishing / unpublishing in the admin updates the page).
  - New: `src/app/destinations/page.tsx`, `src/features/destinations/components/destination-index.tsx`. Changed: `served-paths.ts` and `site-header.tsx` comments.
  - The sitemap still leaves out every `/destinations/…` page (sample content), now including this one.
- **Share photos (link previews) on tour pages:** a page that sets its own `openGraph` replaces the layout's, so it has to name a photo. Tour pages now use the tour's share photo, else its first photo, else the site's photo (`siteShareImage`, new in `src/content/home.ts`: the home hero, as the layout uses). `/tours/` and `/tours/page/<n>/` use the site's photo. Before, 4 tours (2 with photos, 2 without) and both list pages had no `og:image`. The editor's hint says this. Still without a photo (not changed): the destination Attractions, Cabs and Experiences pages.
- **Dashboard:** new "Website content" row for users who may view Tours, Experiences or Destinations: a card each with published (and draft) counts, linking to the list. Content-only staff now read "Here's the website content you look after." instead of "You don't have access to any sections yet". New `tourCounts`, `experienceCounts`, `destinationCounts` in the three services (each checks its view permission).
- **Tested** on `next start` (3457): `/destinations/` 200 (`/destinations` 308 to it), one Meghalaya card with photo, tagline, "13 tours · 8 attractions", links to the hub and its tours; the header marks Destinations as current; clicking the card opens the hub and the header's link opens the list; phone layout checked. `og:image` on Shillong One Day Tour (its own), Camping at Dawki and Splendid Meghalaya Day Trip (their first photo), Scuba and Snorkeling (the site's photo), `/tours/` and `/tours/page/2/` (the site's photo). Dashboard with a temporary content-only login (tours / experiences / destinations view): the new message and three cards (93, 3, 1 published). The login was deleted afterwards; import: all content unchanged. Type check, lint and production build pass.

### 2026-12-07: Cab pages step 1: Prisma models, zod schemas, import
- **Status:** Done. The 14 cab route pages, the /cars/ page, the cab booking form's options and the 2 redirects are in the database. Nothing reads them yet: `/cars/`, `/cars/<slug>/`, `/cab-search/`, the cab enquiry check, destinations, search and the proxy still read `src/content/cabs.ts` and the JSON files until the next steps.
- **Database:** migration `20261207050038_cab_pages`:
  - enum `CabPageStatus` (`published`, `draft`); table `cab_pages`: `id` (UUID v7), `slug` (unique, varchar 120), `status` (default draft), `content` (JSONB: the page as `cabPageSchema` describes it, minus the slug), `title` (copy of the h1, for the admin list), `updated_by_id`, `updated_by_name`, timestamps; indexes like `tours`.
  - table `redirects`: `from_path` (unique, varchar 500, a site path with a trailing slash), `to_path` (varchar 2000), `status_code` (smallint, 301 or 302), who saved it, timestamps. For every content type, not only cabs.
  - table `content_settings`: single records by `key` (unique, varchar 60) with `content` (JSONB), who saved it, timestamps. Holds `cabs.index` (the /cars/ page) and `cabs.form` (the form's options); the home page and site settings can go here later. Each key has its own zod schema.
  - `AuditTargetType` gets `cab_page`, `redirect`, `content_setting` (the TypeScript list in `audit.types.ts` gets them with the permissions/audit step).
- **Zod schemas** (safe for the browser):
  - `src/content/cabs/schema.ts`: `cabPageSchema`, `cabIndexSchema` (same without the slug), `cabFormSchema`, `CAB_BLOCK_TYPES`, `CAB_SETTING_KEYS`. Limits on every text field; links must start with `/`, `#`, `https://`, `http://`, `mailto:` or `tel:`.
  - Changes from the old shape: the page's h1 (always the first block) is now `title`; headings in the blocks are level 2–4. `url` and `seo.canonical` are gone (always `/cars/<slug>/`). `features` is gone (the page stopped showing it at the client's request). Table cells lost the unused `image`. "cards" blocks (copies of tour cards) became `{ type: "tours", title, slugs }`; the cards are built from the tours, as on tour pages. A tour can be in a rail only once.
  - Form: drop-down options are unique and fit the `cab_enquiries` columns (time 8 characters, others 100); `cf7FormId` (WordPress) is gone.
  - `src/content/cabs/slugs.ts` (no imports): `CAB_SLUG_PATTERN`, `cabPath`.
  - `src/content/redirects/schema.ts`: `redirectSchema` (`from`, `to`, `status`): the old address starts and ends with `/`, the target is a site path or a full web address and differs from the old address.
- **Import:** `npm run content:import -- --only cabs` (also part of the plain `npm run content:import`). Converts each old file as above after checking that its `url` and canonical are `/cars/<slug>/` and its first block is the h1; checks `index.json` against the page files, every tour in a rail exists (files or database), no redirect starts at a live cab page, no old address is listed twice. Adds / updates / leaves alone by slug, key and old address. The files are not changed.
- **Changed:** `prisma/schema.prisma`, `scripts/import-content.ts`.
- **Tested:** dry run, then import (14 pages, 2 settings, 2 redirects added); full import again: everything unchanged. Read back: every row passes its schema again; each page's blocks, SEO and hero photo match its old file apart from the changes above (h1 and card hrefs rebuilt and compared); the form matches `form.json` minus the form id. The schemas refuse a `javascript:` link, the same tour twice, an h1 in the blocks, an empty title, a bad slug, a redirect to itself, an old address without the trailing slash, status 307 and a repeated time option. Type check and lint pass.
- **Owner:** run `npx prisma generate` after pulling (Prisma 7's `migrate dev` didn't regenerate the client here; I ran it), and restart `npm run dev` before the next cab step, because the running server's Prisma client doesn't know the new tables.

### 2026-12-07: Cab pages step 2: service with cached reads; cab pages read the database
- **Status:** Done. `/cars/`, `/cars/<slug>/` and the route write-up under `/cab-search/` results read PostgreSQL. Not yet switched (later steps): the destinations service (cab cards and their link picker), the search index, the cab enquiry check (form options, still `form.json`), and the proxy (which cab addresses exist: `cabs/index.json`; redirects: `cabs/redirects.json`). `src/content/cabs.ts` stays for those until then.
- **Service** `src/features/cabs/server/cab-pages.service.ts` (cached with `"use cache"`, `cacheLife("hours")`, tag `cab-pages`). Kept apart from `cabs.service.ts`, which handles cab enquiries.
  - `getCabPage(slug)`: the published page, checked by zod. Null for unknown, draft, malformed slug, or data that fails the check (logged as `[cab-pages]`).
  - `listLiveCabSlugs()`: published slugs, A–Z.
  - `getCabIndexPage()`: the /cars/ page from `content_settings` (`cabs.index`); null and logged if missing or failing the check.
  - Admin functions come with the permissions / API step.
- **Pages:**
  - `/cars/<slug>/`: `generateStaticParams` from the database; canonical and `og:url` from `cabPath(slug)` (the stored `canonical` is gone).
  - `/cars/`: metadata now comes from `generateMetadata`; 404 if the page is missing from the database.
  - `/cab-search/`: the route's write-up comes from `getCabPage`, so a draft page's write-up isn't shown (the fares still are). No more filtering of the h1: it's the page's `title` now.
- **Components:** `CabPageView` takes `{ page, slug }` (`slug` null for /cars/); the hero uses `page.title`, the article is `page.blocks`. `CabBlocks` turns each `tours` block into the published tours' cards (title, photo, short duration, first price; unknown and unpublished left out, an empty rail hidden), like before; it no longer handles the old `cards` block or images in table cells.
- **Tested:**
  - Type check, lint and production build pass; the 14 cab pages and `/cars/` prerendered from the database.
  - The HTML of all 15 pages was compared with the 5 Dec build (scripts, chunk names and React's generated ids left out): identical. The same comparison between two different pages finds hundreds of differences, so it does detect changes.
  - On `next start` (3457): `/cars/`, two cab pages and `/destinations/meghalaya/cabs/` 200; unknown cab 404; `/cars/guwahati-to-shillong-cabs/` 301 to `/guwahati-to-shillong-cabs/`; `/cab-search/?from=Shillong&to=Dawki` shows the Dawki write-up without the page's h1; Guwahati → Shillong (no page) 200. No errors in the server log.
  - Shillong to Dawki set to draft and the server restarted: the search no longer shows its write-up and still shows the fares. Set back to published (import: 14 unchanged).
- **Known gap until the proxy and admin steps:** the proxy still decides which cab addresses exist from `cabs/index.json`, and a prerendered page that is set to draft keeps showing for up to an hour (nothing expires the `cab-pages` tag yet). A cab page added in the database but not in `index.json` gets a 404 from the proxy.
- **Owner:** restart `npm run dev` (and run `npx prisma generate` first if you haven't since step 1): the running server's Prisma client doesn't know the cab tables.

### 2026-12-07: Cab pages step 3: every other reader on the database; proxy redirects from the database
- **Status:** Done. Nothing on the website reads `src/content/cabs.ts`, `cabs/index.json`, `cabs/redirects.json` or `cabs/form.json` any more. They stay (like the tour files) until the client's database has been filled from them; `scripts/sync-cabs-snapshot.mjs` still writes them.
- **Destinations** (`destinations.service.ts`): a hub keeps only cab cards whose page is published (`listLiveCabSlugs`; `getDestination` now also carries the `cab-pages` cache tag); card titles are the page's `title`; the editor's cab page picker lists every cab page from the database, drafts marked "(draft)"; a save checks each cab card against every cab page in the database (drafts allowed, as for experiences). The import script's destination check accepts cab slugs from `cabs/index.json` or the database.
- **Search index:** `/cars/` and every published cab page from the database (title = the page's h1, as before); search still works if the database can't be read.
- **Sitemap:** lists published cab pages itself (`/cars/` stays in `servedPaths`); still answers without them if the database can't be read.
- **Served paths:** every `/cars/<slug>/` counts as served (`isCabPath`, new in `src/content/cabs/slugs.ts`), like tours.
- **Cab enquiry check** (`cabs.service.ts`): the drop-down options come from `getCabForm()` (new in `cab-pages.service.ts`: `content_settings` key `cabs.form`, cached, tag `cab-form`). If they can't be read (database down, record missing or failing its check) the enquiry gets the usual "couldn't save, please call" answer (503), logged.
- **Redirects:** new `src/features/redirects/server/redirects.service.ts`: `listRedirects()` (cached, tag `redirects`; rows that fail `redirectSchema` are ignored and logged).
- **Proxy:**
  - `/api/content/live-slugs/` now also returns `cabs` (published slugs) and `redirects` (`from`, `to`, `status`).
  - `src/server/content/live-slugs.ts`: kind `cabs`; new `redirectFor(path)`: the redirect list loads once (the first request waits) and refreshes in the background every 15 seconds; a miss never asks the app again, since every request checks it. If the list can't be read nothing is redirected.
  - `src/proxy.ts`: `/cars/<slug>/` asks `isLiveSlug("cabs", …)`; redirects from the database with their own status (301 or 302); a target that is a full web address is sent there as it is. The WordPress redirects (photos, Yoast sitemaps, `/cars/page/<n>/`) and the tour paging redirects are unchanged.
- **Tested:**
  - Type check, lint and production build pass (279 pages).
  - The sitemap is byte-for-byte the same as step 2's (built from the JSON); so is the search index (`/api/search-index/`, all 28 KB).
  - On `next start` (3457): live-slugs lists 14 cabs and the 2 redirects; `/cars/`, a cab page, the Meghalaya hub and its cabs page 200 (all 9 cab cards with their titles and links); unknown cab 404; both old addresses 301 to `/guwahati-to-shillong-cabs/`; `/cars/page/2/` and `/tours/page/1/` 301 as before.
  - Cab enquiry (`POST /api/cab-enquiry/`): a made-up pickup and time, and a made-up vehicle and country code → 422 with the right field errors; a valid request with the hidden bot field filled → the usual success, nothing saved (so the real options were accepted). No real enquiry was sent (it would email the admin).
  - In the database: Shillong to Dawki set to draft, a 302 redirect `/cars/test-old-route/` → Shillong to Cherrapunji and a 301 `/test-away/` → https://example.com/ added, server restarted: Dawki 404, the search no longer lists it, the 302 and the 301 to the other site work. Afterwards Dawki was published again and both test redirects deleted (import: everything unchanged). No errors in the server log.
- **Still until the admin step:** prerendered pages (a cab page, the Meghalaya hub and its cabs page, the sitemap) keep what they showed when built for up to an hour after a change in the database, and the cached lists (live cab slugs, redirects, the form) likewise; the admin's saves will expire the tags.
- **Owner:** restart `npm run dev`; the running server's proxy still has the old cab list.

### 2026-12-07: Cab pages step 4: permissions, audit, admin service and API
- **Status:** Done. Cab pages, the /cars/ page, the cab booking form's options and redirects can be listed, added, edited, published and removed through the API (Postman). The sidebar shows "Cab pages" and "Redirects" as "Soon" until their screens exist.
- **Permissions** (`permissions.ts`): new sections `cab_pages` ("Cab pages": the /cars/<slug>/ pages, the /cars/ page and the form's options) and `redirects` ("Redirects"), each with view / edit; publishing is part of edit. The staff form picks them up.
- **Audit:** actions `cab_page.create`, `cab_page.update` (added / edited / published / unpublished the cab page), `content_setting.update` ("edited the /cars/ page", "edited the cab booking form"), `redirect.create`, `redirect.update`, `redirect.delete`; target types `cab_page`, `redirect`, `content_setting` (the database enum got them in step 1). Activity tabs "Cab pages", "Redirects", "Settings". `auditFor` now reads the needed permission from one map; `content_setting` needs `cab_pages:view` (every setting is a cab one today; decide by key when home settings move in).
- **Admin paths and sidebar:** `ADMIN_PATHS.cabPages` (`/cab-pages/`), `ADMIN_PATHS.redirects` (`/redirects/`); items "Cab pages" (steering icon) and "Redirects" (arrow icon), `ready: false`.
- **Redirect rule tightened** (`src/content/redirects/schema.ts`, `REDIRECT_FROM_PATTERN`): an old address must be one part (`/old-page/`) or cars / tours / places / blog / experiences / destinations / taxi-packages plus one part, because the proxy only runs on those shapes (its `matcher`); a redirect from any other shape would never fire.
- **Cab pages service** (`cab-pages.service.ts`, admin part; each function checks `cab_pages:view` / `cab_pages:edit`):
  - `listCabPagesAdmin` (tabs All / Published / Draft, search by address or title, A–Z by title, 20 per page), `cabPageCounts`, `cabPageLinkOptions` (every tour, drafts marked, for the tour rails; needs only `cab_pages:view`), `getCabPageAdmin`, `createCabPage` (draft; refused if a redirect starts at that address, since the redirect would win), `saveCabPage` (whole page; `version` must match or 409; the address can't change), `setCabPageStatus`.
  - `getCabIndexAdmin` / `saveCabIndex` (the /cars/ page), `getCabFormAdmin` / `saveCabForm` (the form's options; the enquiry check uses the new options from the next request on). Both with `version` (409).
  - Every save and publish checks the content with zod and that every tour in a tour rail exists (drafts allowed). Errors per field, e.g. `blocks.3.slugs.0`.
  - Saving a published page, publishing and unpublishing expire `cab-pages`; saving the /cars/ page expires `cab-pages`; saving the form expires `cab-form`.
  - New `src/features/cabs/cab-pages-admin.schema.ts` and `cab-pages-admin.types.ts`.
- **Redirects service** (`redirects.service.ts`, admin part; `redirects:view` / `redirects:edit`): `listRedirectsAdmin` (tabs All / 301 / 302, search either address, A–Z by old address), `getRedirectAdmin`, `createRedirect`, `saveRedirect` (`version`, 409), `deleteRedirect`. Every change expires `redirects`, so the proxy follows it within ~15 seconds. Checks: the schema; the old address isn't a page (a fixed page in `servedPaths`, or a cab page, tour, experience or destination in the database, draft or not); no chains (the new address isn't itself redirected, and no other redirect leads to the old address). New `src/features/redirects/redirects-admin.schema.ts` and `redirects-admin.types.ts`.
- **API** (`src/app/api/desk-7q4m9/`):
  - `GET /cab-pages/?status=&q=&page=` · `POST /cab-pages/` `{ page }` → 201 draft (1 MB body limit; the largest cab page is about 40 KB)
  - `GET /cab-pages/:id/` · `PUT /cab-pages/:id/` `{ page, version }` · `PATCH /cab-pages/:id/status/` `{ status }`
  - `GET /cab-pages/options/` (tours for the rails)
  - `GET /cab-settings/cars-page/` · `PUT` `{ content, version }`
  - `GET /cab-settings/form/` · `PUT` `{ content, version }`
  - `GET /redirects/?status=301|302|all&q=&page=` · `POST /redirects/` `{ redirect: { from, to, status } }`
  - `GET /redirects/:id/` · `PUT` `{ redirect, version }` · `DELETE`
- **Tested:** type check, lint and production build pass (284 pages). 60 checks on `next start` (3457) with three temporary staff logins (cab pages + redirects edit; view only; tours only), all passing on a clean server:
  - Access: no login 401; no cab / redirect access 403; view-only can read but not save, add, publish or delete (403); a save sent from another site's address 403.
  - Cab pages: list 14, A–Z, search, tour options 93; get, unknown and malformed id 404; save → the cab page shows the new title on the next visit; stale version 409; empty title, `javascript:` link and a missing tour in a rail → 422 on the right field; add → draft, same address again 422, an address that is redirected 422, draft page 404; publish → 200 with its bold text and tour card; unpublish → 404 after the proxy refresh; bad status 422.
  - /cars/ page: get, save → `/cars/` shows it on the next visit, stale version 409.
  - Form: a repeated time option 422; removing "Dawki" from the pickups → an enquiry from Dawki is refused (422), before it was accepted (sent with the hidden bot field filled, so nothing was saved and no email went out).
  - Redirects: list 2; add a 302 → the proxy redirects within 15 seconds; refused (422): from a live cab page, from `/cars/`, to a redirected address, from an address another redirect leads to, a three-part address, to itself, status 307, the same old address twice; change to a 301 to another site → the proxy follows; stale version 409; delete → 404 after the refresh.
  - Audit: all 9 changes recorded with the right actions and labels.
  - Afterwards the test page, redirect, logins, their sessions and audit rows were deleted, "last saved by" cleared, and the import restored the edited content (database checked: no test data left). No errors in the server log.
- **Seen while testing, not changed (already so before this step):**
  - **(Fixed 7 Dec 2026, see "First visit after a save showed the old page".)** Destination hub pages (`/destinations/meghalaya/` and its sections) show the old version once after a save and the new one from the next visit on, even when the save is the destination's own (tagline test) and even 3 seconds later. Their cache tags are right (`cab-pages` is on both); cab pages and `/cars/` show a change on the first visit. Worth finding out why before the client edits destinations.
  - A request in the same instant as a save can still get the old data (the form test needed a moment).
- **Owner:** restart `npm run dev` before using the new API: the running server has the old permission list and proxy.

### 2026-12-07: Cab pages step 5: admin screens
- **Status:** Done. Cab pages, the /cars/ page, the booking form's options and redirects are editable from the admin. Production build passes (293 pages) and every screen was tested in the browser.
- **Sidebar:** "Cab pages" and "Redirects" are ready (no "Soon"). **Dashboard:** "Cab pages" card with published / draft counts (needs `cab_pages:view`); the "being added" list now says other pages.
- **Shared editor frame** (`content-editor.tsx`): new `single` mode for records the site has one of (the /cars/ page, the cab form): always live, no status pill or Publish button, saved with `PUT <api>`. `publicPath` may be null (no "View on site"). The type parameter no longer needs a `slug`.
- **Cab blocks** (`src/features/cabs/components/editor/cab-blocks.tsx`, `cabBlockKinds(tours)`): Heading (with size h2 / h3 / h4), Paragraph, List (numbered or not), Table, FAQs, Links, Tour cards (tours picked from drop-downs, drafts marked), Photo, Route columns, Sample trips. Tables use their own grid (`CabTableGrid`): cells laid out as on the website, merged cells shown with a dashed border and kept as they are, several header rows; rows and header rows can be added and removed, columns only in tables without merged cells. A new row gets as many cells as the existing rows (some copied tables have a header cell marked wider than the rows under it, e.g. "Package Price" spanning 5 columns over one).
- **Editors:** `cab-page-editor.tsx`: `CabPageEditor` (Basics: title, address fixed after adding; Search engines; Top of the page: hero photo; Article: the blocks) and `CabIndexEditor` (the /cars/ page, same fields, address fixed, single mode). `cab-form-editor.tsx`: `CabFormEditor` (pickup and drop places, times, vehicles, phone codes, box texts and button, date range; single mode).
- **Pages** (`src/app/desk-7q4m9/(panel)/`):
  - `cab-pages/`: list (tabs All / Published / Draft, search, A–Z, last saved and by whom; cards on phones) with two links at the top: "The /cars/ page" and "Booking form options"; "Add cab page" with `cab_pages:edit`.
  - `cab-pages/:id/` edit with History; `cab-pages/new/` add as draft; `cab-pages/cars-page/`; `cab-pages/form/` (both with History).
  - `redirects/`: list (tabs All / 301 / 302, search either address; old → new, kind, last saved); `redirects/new/`; `redirects/:id/` (change, remove with a confirm; History). Form: `src/features/redirects/components/redirect-form.tsx` (adds the trailing "/" to the old address, checks with `redirectSchema` before sending, shows the server's field errors, reload on a conflict).
- **Fixed while testing:**
  - A table's new row took its width from the header, so the merged "Package Price" table got 8 cells instead of 4. Now from the rows (checked against all 48 cab tables).
  - form-kit's `Select`: an empty value (a newly added pick in a list, e.g. a tour card or a tour's suggested tour) looked as if the first option were chosen while nothing was; it now shows "Choose…". Shared, so the tour editor's "Suggested tours" gets it too.
  - An empty tour pick said "Not in the right format"; the tour slug now needs at least one character first, so it says "Required." (`src/content/cabs/schema.ts` and `src/content/tours/schema.ts`; every tour and cab file still passes).
- **Tested** on `next start` (3457) in the browser with two temporary staff logins (cab pages + redirects edit; view only):
  - Sidebar shows only Cab pages and Redirects; dashboard card "14 published".
  - List: 14 pages, both setting links, tabs and search; phone width: cards, no sideways scrolling.
  - Guwahati Airport to Shillong: all 60 blocks load (61 in the file minus the h1); the merged table shows its 5-column header cell dashed and offers no column buttons. Changed the title, a table cell; added a tour to the tour rail and a paragraph with a word made bold with the Bold button. An empty title → "Title: Required.", field and section marked. Saved: the database holds exactly those changes (merged header unchanged, only the one cell different, the new tour last, the paragraph's runs `bold: true` on "words") and the public page shows them.
  - /cars/ page: 32 blocks, only Save; title change shows on /cars/.
  - Booking form options: a 9-character time → "Times › Option 42: At most 8 characters."; removed Dawki from the pickups and saved → an enquiry from Dawki is refused (422), from Kaziranga accepted (bot path, nothing saved or emailed).
  - Redirects: list of 2; adding one from `/cars/shillong-to-dawki-cabs/` refused under the field ("is a page on this site…"); `/ui-test-old-page` (typed without "/") → `/cars/shillong-to-dawki-cabs/` as 302 added, the site redirected within 2 seconds, History showed it; Remove (confirm) → 404 within 2 seconds, back on the list.
  - Add cab page: title, address, page title and a table typed in → "Add as draft" opened its page, public page 404; Publish → 200 with its title and table.
  - View-only login: no "Add cab page", all 232 fields of a page disabled, no buttons, "View only"; `cab-pages/new/` and `redirects/new/` send to the dashboard; a redirect's form is read-only.
  - Afterwards the test page, the two logins, their session and 7 audit rows were deleted, "last saved by" cleared, and the import restored the edited content (database checked: no test data left). No errors in the server log.
- **Seen while testing, not changed:**
  - **(Fixed 7 Dec 2026, see "First visit after a save showed the old page".)** The "old version once" behaviour is not only on destination hub pages: after saving Guwahati Airport to Shillong, its own cab page showed the old title on the first visit and the new one from the second (the /cars/ page showed it at once). Step 4's API test happened to see a cab page update at once. Same follow-up as before; it covers every content page.
  - In this narrow browser pane, wide tables in the editor scroll sideways inside their box (the page itself doesn't).
- **Owner:** restart `npm run dev` to get the new screens.

### 2026-12-07: First visit after a save showed the old page (fixed)
- **Status:** Done. After any admin save, the first visit to every content page now shows the change.
- **What happened:** after a save, the first visitor to some pages got the old version and everyone after got the new one. Seen on destination hub pages (any destination or cab page save) and once on a cab page; not every time.
- **Cause** (found with `NEXT_PRIVATE_DEBUG_CACHE=1` and Next's source, `next@16.4.6`):
  1. A save calls `revalidateTag(tag, { expire: 0 })`. For a prerendered page with that tag, Next's file cache then answers "not cached" (`file-system-cache.js`, expired tags → `null`) instead of "stale".
  2. For a route with a dynamic segment (`[slug]`) and `partialPrefetching: true`, a page that isn't cached is served from the route's generic shell (`/destinations/[slug]/cabs` etc., made at build time) while the real page is generated in the background (`app-page-runtime.js`, fallback-shell upgrade).
  3. That generic shell carries the "use cache" results captured at build time (the resume data cache), and Next only throws those away for tags revalidated in the same request (`use-cache-wrapper.js`, `isRevalidatedAfter`), not for a save made earlier. So the first visitor got build-time data; the background render then stored the fresh page for the next visitor.
  4. Which pages were hit depended on whether the build-time data in the shell covered what the page shows (the hub's cab cards always; a cab page only sometimes). The same path also served the generic shell on the first visit after the server starts.
- **Fix:** `export const ensureStatic = "navigation"` on the ten public routes with a dynamic segment that read the database: `tours/[slug]`, `tours/page/[n]`, `cars/[slug]`, `experiences/[slug]`, `destinations/[slug]` and its `tours`, `experiences`, `attractions`, `attractions/[place]`, `cabs`. It is Next's supported setting for "the whole page is static": such routes are marked `_isEnsureStaticPage` in the build, have no generic shell, and an address with no fresh copy waits for its page to be generated (blocking) instead of getting the shell. The build checks that each page is fully static (it already was; no page changed). `partialPrefetching` stays on, as Next recommends. The other routes with a dynamic segment (`[page]`, `blog/[slug]`, `places/[slug]`, `taxi-packages/[slug]`) read JSON files, so a save can't make them stale.
- **Consequence for builds:** with `ensureStatic = "navigation"`, `generateStaticParams` must return at least one page, so each of these routes needs at least one published record when `npm run build` runs. On a new database, run `content:import` before building (launch order updated in section 5). If every tour, experience, cab page or destination were ever unpublished, the build would fail until one is published again.
- **Tested** on `next start` (3457) with a temporary admin login, saving and then requesting each page once, two rounds (right after start, and later saves):
  - Before the fix: `/destinations/meghalaya/cabs/` showed the old cab title on the first visit (no `x-nextjs-cache` header: the generic shell resumed with build-time data), the new one on the second.
  - After the fix: 30 of 30 first visits fresh: cab page (with and without a tour rail) on its page and the Meghalaya cabs page; tour on its page and `/tours/`; destination tagline on the hub, its cabs and tours pages and `/destinations/`; attraction text on the attraction page and the attractions list; an experience; the `/cars/` page. Every first visit was a fresh render (`MISS`), the next a `HIT`. No reads of generic shells in the debug log.
  - A cab page added and published after the build: 200 with its content on the first visit.
  - Production build passes (291 pages; the generic shells of the ten routes are no longer generated). Afterwards the test login, test page and audit rows were deleted and the import restored the edited content (database checked).
- **Changed:** the ten `page.tsx` files above (one export and a comment each); plan.md.
