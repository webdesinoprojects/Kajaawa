# To do

## One tour list: deploy steps, then remove the experiences table

Added 18 Dec 2026. Admin → Tours and Admin → Experiences are one "Tours" section (client
decisions): every item is a tour in one shape (`src/content/tours/unified-schema.ts`) with a
Type (Tour / Experience), experience-style packages, and its own payment (in full, or an advance
of a percentage). The new code reads tours in both the older and the new shape.

**Why it waits.** The live site on Hostinger reads the same Neon database with older code, which
can't read the new shape. The switch was run once on 18 Dec 2026 and broke the live tour pages;
it was undone from its backup (`scripts/restore-one-tour-list.ts`). Until the deploy, don't save
a tour in the local admin: a save writes the new shape.

**Deploy, in this order:**
1. Deploy the new code to Hostinger.
2. Right away, run the switch (it saves a backup to `.switch-backups/` first, and can be run again):
   `npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-one-tour-list.ts --dry-run`,
   then without `--dry-run`. It rewrites every tour in the new shape (30% advance), copies each
   experience into `tours` (type Experience, paid in full) and sets its own row to draft, and
   gives staff with Experiences access Tours access at the same level.
3. Restart the app (the website's cached tours refresh).
4. After every `npm run content:import` (it still writes the older shapes), run the switch again.
   To undo a switch: `scripts/restore-one-tour-list.ts <backup.json>`.

**After the switch has run on the live database:**
- remove the website's reads of the `experiences` table: `features/experiences/server/experiences.service.ts`
  and its callers (the experience branch of `app/tours/[slug]/page.tsx`, `app/experiences/[slug]/page.tsx`,
  the destination lists, attraction visitors, search index, linkable pages, card photos, sitemap,
  live slugs), and the "not moved yet" fallbacks in bookings, reviews, hotels, labels, related
  choices, gallery usage and the destination editor;
- make the import write tours and experiences into `tours` in the new shape, then remove
  `src/content/experiences/data`'s import and the `experiences` table;
- the older tour shape's converters (`toUnifiedTour`, `upgradeTour`, `tourSchema`) can go once no
  stored tour is in it.

## Photos: stop cutting them in cards (waiting for the client)

Added 14 Dec 2026. Built once, then reverted until the client decides.

**The problem.** Almost every photo on the site is wide (975 × 600, about 16:10).
Most card photo boxes are square (or 4:5, 3:4), so the site cuts off the left and
right of each photo to fill the box. Example: in a square tour card, a Nohkalikai
Falls photo loses the cliffs on both sides.

**Agreed approach (Fix 1), on hold.**
- Card and in-page photo boxes take the photos' own shape, 16:10, so most photos
  fit exactly with nothing cut. Cards get a little shorter.
- A photo of a different shape (tall, square, extra wide; about 26 of 309) is shown
  whole, and the leftover space is filled with a soft blurred copy of the same photo.
  Done with a `fit="whole"` option on `BlurImage` (src/ui/blur-image.tsx): same
  photo address, so it is downloaded once.
- Layouts that had to change: "Explore <destination> your way" tiles (equal 16:10
  tiles instead of the big/small mosaic), the desktop "related destinations"
  hover panels (a grid of 16:10 cards instead), the home intro photos (stacked).
- Left as they are (they fill their box behind text): the big top covers on
  destination, tour, cab, home and old-site pages, the blog header banner, and the
  tour page's round/arched photo collage.

**Places it touches (about 35 files):** tour, cab, attraction, experience, blog,
destination and package cards; photo galleries; home page photos; old-site page
cards; in-page photos in blog posts, cab pages and old-site pages.

**Separate issue, no code needed.** Covers look soft because the photos are only
975 px wide and the cover is about 1,840 px wide on a desktop. Fix: upload bigger
originals (2,000 px wide or more) through the admin.

**Decide with the client.**
1. Go ahead with Fix 1, or keep the cropping?
2. Is the blurred fill OK for odd-shaped photos?
3. Are the layout changes above OK?

## Reviews: remove the old review lists (after this work is deployed)

Added 15 Dec 2026. Since then every review lives in Admin → Reviews (`reviews` table,
file `src/content/reviews/reviews.json`, `npm run content:import -- --only reviews`), and
tour, experience and destination pages read only from there.

The old typed lists are still stored but no longer read or editable:
- tours: `reviews` (src/content/tours/schema.ts, the tour JSON files, the database);
- experiences: `reviews` (src/content/experiences/schema.ts, its JSON files, the database);
- destinations: `reviews`, and `toursPage` / `thingsPage` / `attractionsPage` `.reviews`
  (src/content/destinations/schema.ts, meghalaya.json, the database).

**Why they wait.** The live site on Hostinger uses the same Neon database with older code,
and that code requires every tour to have a `reviews` field. Removing it from the schema
now would make the next tour save or import drop it, and the live tour pages would fail.

**After deploy:** remove the fields from the three schemas, the JSON files, the editors'
blank records (`newReview` in tours/experiences/destinations `blanks.ts`) and the stored
records, then run the full import dry run.

## Themes: remove the old shared list (after this work is deployed)

Added 15 Dec 2026. Since then tours, experiences and attractions each have their own theme
list on Admin → Themes (`content_settings` row `themes.lists`), and the website reads only
those.

Still stored for the live site's older code, no longer read or edited:
- the old shared list: `content_settings` row `themes`, written by the import from
  `defaultThemes` / `themesSchema` (src/content/themes/schema.ts, scripts/import-content.ts);
- each destination's `attractionThemes` (src/content/destinations/schema.ts, meghalaya.json):
  every destination save stores a copy of the shared attraction list there, because the
  live code checks each attraction's ticks against it (destinations.service.ts, checkForSave).

**After deploy:** remove the `themes` row and its import step, `defaultThemes` and
`themesSchema` (the new lists' code reuses their `theme` item and `withIds`: keep those), the
`attractionThemes` field (schema, JSON, `blankDestination`, the copy in checkForSave), and
`scripts/switch-theme-lists.ts`; then run the full import dry run.

## Attractions: deploy steps, then remove the copy inside each destination

Added 16 Dec 2026. Since then each attraction is its own record (the `attractions` table,
Admin → Attractions, files in `src/content/attractions/data/`), and the website reads only
those, in each destination's `attractionOrder`.

**When deploying:** the shared database already has the table (migration
`20261216100000_attractions`), the 8 Meghalaya attractions, and Meghalaya's
`attractionOrder` (`scripts/switch-attractions.ts`, already run; running it again changes
nothing). On a new database: `npx prisma migrate deploy`, `npm run content:import` (the
attractions step runs after destinations), then `scripts/switch-attractions.ts` is not
needed (the destination files carry `attractionOrder`). Restart the site after deploying, so
no page cached before the switch keeps the old order.

**Still stored for the live site's older code, no longer read:** each destination's own
`attractions` list. Every save or publish on Admin → Attractions rewrites it
(`writeDestinationCopy`), and so does every destination save (`saveDestination`, in the order
just saved); both use `destinationCopy` in `src/features/attractions/server/attractions.copy.ts`.

**After deploy:** remove `attractions.copy.ts`, `writeDestinationCopy` and their calls, the
`attractions` field (the destination schema, `meghalaya.json`, `blankDestination`, the copy
rebuilt in `saveDestination` and set to [] in `createDestination`), and
`scripts/switch-attractions.ts`; then run the full import dry run.

Also remove each attraction's `stops` ("Route stops", schema, the JSON files, the editor's
blank): since 16 Dec 2026 tours and experiences pick attractions in their itinerary days, and
`stops` is kept only for the older code, which needs at least one in the destination's copy
(`destinationCopy` fills it with the place when empty).

## Destinations: remove the typed itineraries (after this work is deployed)

Added 16 Dec 2026. The itineraries rows on a destination's Main, Tours, Things to do and
Attractions pages now come from the blog: Travel Itineraries posts that tick the
destination and the page (Admin → Blog → Settings), next to a new travel guides row
(Travel Guides posts). The typed `itineraries` list is no longer shown or edited, but
it is still in the destination schema (src/content/destinations/schema.ts), the
destination JSON files and the database, and `ItineraryCard`
(src/features/destinations/components/hub-sections.tsx) is still there.

**Before deploy:** write the itineraries as Travel Itineraries blog posts (the typed ones
are the starting text), tick their destinations and pages.

**After deploy:** remove `itineraries` from the schema, the JSON files and the editor's
blank destination, and remove `ItineraryCard`.

## Show on: remove the older `showOn` (after this work is deployed)

Added 16 Dec 2026. Since then tours, experiences and attractions tick the destination pages
they show on (`pages`: Tours, Things to do, Attractions; src/content/destinations/listing-pages.ts),
and the Attractions page's tour rows and the "Top attractions" rows take only items ticking
that page. The database and the repo files were switched with `scripts/switch-show-on-pages.ts`
(already run on the shared database and the files; running it again changes nothing).

Tours and experiences still store the older `showOn` ("tours" | "things" | "both"), kept in
step with `pages` on every save, because the live site's older code reads it. A tour ticking
only the Attractions page stores `showOn: "tours"` (an experience `"things"`), so until deploy
the live site lists it on that page.

**After deploy:** remove `showOn` from the tour and experience schemas, `showOnFromPages` and
the `showOn` part of `withListingPages` (listing-pages.ts), `showOn` in the editors' blank
records, `tour-as-experience.ts` and the tour and experience JSON files; make `pages` required
in the files (drop the `pagesFromShowOn` fallback); remove `scripts/switch-show-on-pages.ts`;
then run the full import dry run.

## Cabs page: remove the older cab list (after this work is deployed)

Added 16 Dec 2026. The destination's Cabs page tab now sets the Cabs page's own texts
(`cabsPage`) and the cab cards' order (`cabOrder`); the cards still fill themselves by places.
A destination saved earlier gets `cabOrder` from its stored `cabs` list (`withCabOrder` in
src/content/destinations/schema.ts), so its order is unchanged.

`cabs` is no longer read or edited here, but the live site's older code orders its cab cards
by it. Until deploy, a new order set on the Cabs page tab shows only on this code's site.

**After deploy:** remove `cabs` (the destination schema, `hubCab`, meghalaya.json, the checks
in destination-references.ts and the schema's cab theme check) and `withCabOrder`; then run
the full import dry run.

## Tour cards: remove the older card photo (after this work is deployed)

Added 16 Dec 2026. A tour's cards now show its page photos (`gallery`), photo 1 first (client
decision); the tour editor has no "Card photo" box any more. Cards read `cardPhotosOf`
(src/content/tours/schema.ts).

`card.image` is still stored, set to the first page photo on every read and save
(`withCardPhoto`), because the live site's older code shows it on its cards. Until deploy, a
tour not saved since keeps its older card photo on the live site.

**After deploy:** remove `card.image` from the tour schema, `withCardPhoto`, the
`card.image` fallback in `cardPhotosOf` and in `tour-as-experience.ts`, `image` in the editor's
blank tour and the tour JSON files, and the `card.image` line in scripts/import-content.ts;
remove scripts/switch-card-photos.ts (already run on the shared database and the files: 16 tours
got their card photo added at the end of their page photos); then run the full import dry run.

## Hotels: deploy steps, then remove the typed hotel lines

Added 16 Dec 2026. Tour and experience stays pick hotels from Admin → Hotels (the `hotels`
table, src/content/hotels/data/); see HOTELS.md.

**When deploying:** the shared database already has the table (migration
`20261216180000_hotels`), the 98 hotels, and every tour's and experience's links
(`scripts/switch-hotels.ts`, `scripts/switch-experience-hotels.ts`, already run; running them
again changes nothing). On a new database: `npx prisma migrate deploy`, then `npm run
content:import` (hotels import before tours; the tour and experience files carry the links), so
neither switch script is needed. Restart the site after deploying.

**Until then, don't edit tours or experiences in the live admin:** its older code drops the
hotel picks (`hotels`, `similar`) on save.

**Still stored for the live site's older code, no longer the source:**
- each tour stop's typed line `names` (src/content/tours/schema.ts `stay`): rewritten from the
  picked hotels on every save (`linkStops`, src/features/hotels/server/hotel-links.ts);
- each experience stay's `name`, `stars`, `image` and `images`
  (src/content/experiences/schema.ts `hotel`): `name` and `stars` rewritten and the photos
  dropped on every save (`linkStays`, src/features/experiences/server/experiences.service.ts).

**After deploy:**
- remove `names` from the tour stay, and `name`, `stars`, `image`, `images` from the experience
  stay (schemas, the tour and experience JSON files, the editors' blank stops `newStay` /
  `newHotel`, `stopLine` / `stayName` and the rewriting in `linkStops` / `linkStays`, the
  "Typed before the hotel list" note in the two editors, and the typed-line fallback in
  `StayList`), after linking or emptying the one stop that is still typed (it only says "Similar");
- the part of `upgradeTour` (src/content/tours/schema.ts) that puts back a stop stuck in a
  package's name can go: no file has one any more (the three that did were fixed:
  amazing-meghalaya-tour, awesome-meghalaya-trip, meghalaya-tour-with-cherrapunji);
- remove `scripts/switch-hotels.ts` and `scripts/switch-experience-hotels.ts`;
- then run the full import dry run.

## Cabs: destinations tick cabs (after this work is deployed)

Added 17 Dec 2026. Since then cab pages, outstation routes, airport transfers, taxi packages and
hourly-rental cities tick the destinations they show on (like tours), and cab pages tick one or
more trip types from the "Trip types" list (Admin → Themes; `cabTypes` in the code). Before, a destination's `places`
picked them by the places on their trip. The migration `20261217120000_cab_destinations` adds
`destinations` to `cab_routes` and `cab_transfers`; the rest is inside existing JSON.

**Still stored for the live site's older code, no longer read (website switched 17 Dec 2026):** each
destination's `places` (schema, `meghalaya.json`, `blankDestination`, the hidden field), each cab
page's `cabType` (one of the six fixed types) and the six fixed types in `src/content/cabs/types.ts`
(`CAB_TYPES` also gives the Trip types list its starting six, so keep that part). **After deploy:**
remove `places` and `cabType`, and `CAB_TYPE_IDS`. The places matching code is already gone
(`src/features/cab-booking/cab-places.ts` now only holds `cabsForDestination`).

## Ratings from reviews: deploy, then remove the typed rating

Added 18 Dec 2026. A tour's star rating is now the average of its shown reviews (on its page,
its cards and for Google); a tour with no shown reviews shows no stars and no reviews section.
Each destination page's rating is the average of the reviews shown on that page (Overview and
Attractions: all; Tours and its theme pages: the Tours page's; Things to do: its own). Reviews
are added, changed, hidden and deleted inside each tour's editor (Reviews card), as well as in
Admin → Reviews. Cab pages, taxi packages and the Cabs page are unchanged (reviews, no stars).

**When deploying:** no database change, no migration, no script. Restart the site. Until then
the live site keeps showing the typed ratings (e.g. "4.8 · 126 ratings"); after it, most tours
show no stars until they get reviews (the client knows).

The typed rating is still stored but no longer shown or editable: the tour's `rating`
(`average`, `count`, topic scores `breakdown`) in src/content/tours/unified-schema.ts, the tour
JSON files and the database (and older `card.rating`). `getTour` replaces it with the review
average on every read.

**Why it waits.** The live site's older code reads the typed rating from the same database;
removing it now would make the next tour save drop it and break those pages.

**After deploy:** remove `rating` from the tour schema, the blanks (`one-tour-blanks.ts`), the
JSON files and the stored records; `getTour` then sets the rating without overriding anything.
Run the full import dry run.

## Theme pages content: deploy steps

Added 19 Dec 2026. Each destination theme page (/destinations/<slug>/tours/<theme>/) can have
its own top photo, title, line under the title, intro, heading above the cards, FAQs and
Google title/description/share photo: Admin → Destinations → a destination → Theme pages tab.
Every box is optional; empty = the automatic or Tours page's version, as before. Stored in the
destination's content as `themePages` (by theme id); no database change.

**Until deployed, don't save destinations in the live site's admin once theme page content
has been typed here.** The live site's older code doesn't know `themePages` and would drop it
on save (its pages simply ignore it, so reading is safe). Deploying first avoids this.

**When deploying:** nothing else to run. Restart the site. If the JSON content files are
used to fill a new database (`content:import`), theme page content typed in the admin must be
in meghalaya.json etc. first, like any other admin edit.

## Booking without an email code: deploy steps

Added 18 Dec 2026. Anyone can book (tour, cab, taxi package) without verifying their email
with a code; the code is only for logging in to My bookings. Logged in, the email stays locked
to the account. A guest's booking joins the account of its email at once if there is one, else
when that email first logs in. The forms show "Did you mean …@gmail.com?" for common typos and
"Confirmation goes to …" in the Pay bar; the confirmation email links to the booking in My
bookings. New limits: at most 2 unpaid bookings per email and 3 per connection at once (besides
2 per phone and 10 tries per 10 minutes).

**When deploying:** no database change, no migration, no script. Restart the site. Until then
the live site still asks for the code.

**Nginx must send the visitor's address:** the limits read `X-Real-IP` (`getClientIp`), so every
site's `location /` block needs `proxy_set_header X-Real-IP $remote_addr;` (both have it, 28 Dec
2026). Without it every visitor counts as "unknown": the limit of 3 unpaid bookings per connection
is skipped, and all visitors share the other limits.

**Docs:** CUSTOMER_ACCOUNTS.md (Phase 4) still says booking needs a login; update it when you
next edit it.

## Cab and taxi reviews: deploy steps

Added 17 Dec 2026. Admin → Reviews can now be about a cab page or a taxi package (`cab` and
`taxi`, next to tour, experience and general). They show on that page, after the article (cab
page) or after "Please note" (taxi package), and on the Cabs page of the destinations the cab
page or package ticks, where they are the only reviews (no tour, experience or general ones,
and no star number). The main and Attractions pages are unchanged.

**When deploying:** the shared database already has the two new values (migration
`20261217140000_review_cab_taxi`). On a new database: `npx prisma migrate deploy`. Restart the
site after deploying.

**Until then, add cab or taxi reviews only to test, and delete them:** the live site's older
code can't read the two new values, so its admin Reviews list would fail while one exists (its
website pages don't read them, so they stay fine). There are none now.

**Nothing to remove afterwards.** Before this, the Cabs page showed every tour and experience
review of its destination; that is gone, with nothing stored for the older code.

## Home photo-card rows picked in Admin → Home (19 Dec 2026)

The rows' cards are now picked by page search in Admin → Home page (`pageRows[].picks`), not
ticked on each page. Rows not saved since then still read the pages' ticks, so nothing changes
on the website until the home page is saved once.

**Until deploy:** a save stores `picks` and keeps `order` equal to them, so the live site (older
code) keeps its cards and order. A card added for a page that isn't ticked won't show on the
live site until the new code is deployed.

**After deploy, once the home page has been saved:** the old ticks (`content.home` on pages:
`rows`, `title`, `image`) are no longer read and can be cleared from the pages table.

## Cab locations (19 Dec 2026)

Cab pages tick cab locations (`locations`), listed on the /cars/ page (`cabLocations`, edited on
Cab pages → the /cars/ page). **Until deploy:** the live site's older admin doesn't know these
values, so saving the /cars/ page or a cab page from the live admin drops them. Add and tick
locations from the new code's admin only, after deploy (or re-tick them then).

## Old photo addresses (19 Dec 2026, dev/HANDOFF-images.md)

The repo's files already use the old site's photo addresses (`/wp-content/uploads/YYYY/MM/…`);
the database still has `/media/…` until the switch. **Right after deploying this code** (not
before: the running site's older code can't show photos at the old addresses), run:

    npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-old-photo-addresses.ts
    npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-old-photo-addresses.ts --db

The first only reports (expect about 1,746 addresses in 214 rows and 309 Gallery photos); the
second changes the database, after writing a backup to `.switch-backups/`. Then restart the app.
Needs the server's nginx to serve `/wp-content/uploads/` (done on tripnova.tech).

## Admin uploads on our own server (19 Dec 2026)

Gallery uploads are saved in `UPLOADS_DIR/YYYY/MM/<name>` and shown at
`/wp-content/uploads/YYYY/MM/<name>` (src/server/media/uploads.ts); Cloudinary is gone.
**On the server, before deploying:**
- `.env.local`: `UPLOADS_DIR=/var/www/kajaawa-uploads` (the folder nginx serves at `/wp-content/uploads/`).
- The app's user (pm2) must be able to write there; new year/month folders are made by the app.
- Put that folder in the server backup: it is the only copy of uploaded photos.
- nginx `client_max_body_size` at least `11m` (10 MB photos).
- The `CLOUDINARY_*` values can be removed from `.env.local` (server and laptop); nothing reads them.
The `media.public_id` column is no longer used; drop it in a later migration, after deploy.

## New page and photo addresses (21 Dec 2026)

New pages get the client's coded addresses (`delhi-d101`, `…-t101`, `/attractions/…-a101/`,
`/cars/…-tp101/`); theme pages moved to `/destinations/<slug>/<theme>-tours/` and
`…/<theme>-things-to-do/` (old addresses 301). New Gallery uploads are saved as WebP at
`/images/<title>-i101.webp` (src/server/media/uploads.ts); earlier photos keep their addresses.
**On the server, when deploying:**
- `npm run db:deploy` (adds the `address_codes` table; already added to the shared database).
- Make the photo folder, owned by the app's user (pm2), and put it in the server backup (it is
  the only copy of new photos): `/var/www/kajaawa-uploads-images`. The app finds it on its own
  (`<UPLOADS_DIR>-images`); set `IMAGES_DIR` in `.env.local` only to use another folder.
- nginx serves it at `/images/`. Add this inside the site's `server {}` block, beside the
  `/wp-content/uploads/` one, then `sudo nginx -t && sudo systemctl reload nginx`:

  ```nginx
  location /images/ {
      alias /var/www/kajaawa-uploads-images/;
      access_log off;
      expires 30d;
      add_header Cache-Control "public, max-age=2592000, immutable";
      # Only images; never run or list anything here.
      location ~* \.(php|phtml|phar|pl|py|cgi|sh)$ { deny all; }
      autoindex off;
      try_files $uri =404;
  }
  ```
- The deploy's app restart picks up the proxy's new addresses (they are read at start-up).

## Remove the /media copies of old photos (after the photo switch)

Only once the new code is deployed **and** `switch-old-photo-addresses.ts --db` has run, and
the site is checked: nothing points to `/media/<cabs|home|pages|tours>/…` any more except our
video poster. Then `public/media/{cabs,home,pages,tours}` can go (keep `public/media/video/`
and `public/media/home/hero-mountains*`). Before deleting, decide how local work shows the old
photos: today `npm run dev` sends old addresses to those /media files (src/proxy.ts,
src/content/old-photo-files.json); without them, copy the server's uploads folder into
`public/wp-content/uploads/` on the laptop (git-ignored) and the proxy rule can be removed.

## Cab inventory: deploy steps (20 Dec 2026, in progress)

Stock is moving from areas to trips: each route one way and round trip, each airport direction,
each taxi package and each hourly city has its own cab counts (client decisions 20 Dec 2026:
route stock only, starting numbers copied from the areas, hourly per city, own "Cab inventory"
menu and permission, "Only N left" at 3 or fewer, Service areas keep only the town lists).

**Phase 1 done:** the shared database already has the new `cab_stock` table and the empty
`cab_holds.pool` column (migration `20261220090000_cab_stock`, adds only, so the live site is
unaffected). On a new database: `npx prisma migrate deploy`.

**Right after deploying (not before),** run the switch, first as a dry run:
`npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-cab-stock.ts --dry-run`,
then without `--dry-run`. It copies the area counts into every trip, links bookings already made
to their trip, and gives staff with "Cab fares & packages" the same "Cab inventory" access. It
only adds, so running it again changes nothing. Take a backup first (`scripts/backup-db.ps1`).

**Afterwards:** remove the area cab counts (`cab_area_stock`, the `stock` of areas in
src/content/cab-booking/data.json) and `cab_holds.area_id` once nothing reads them; the
database also still has three unused `cab_order` columns (cab_routes, cab_transfers,
cab_hourly_slabs) that the schema no longer lists.

## Gallery "Replace photo" (21 Dec 2026)

A photo's picture can be replaced at the same address (Gallery → photo → Replace photo, WebP
only). **On the server, for it to work and show:**
- The app's user must be able to create and write `/var/www/kajaawa-uploads-replaced/` (backups
  of replaced files; or set `UPLOADS_BACKUP_DIR`). Not inside the folder nginx serves. Add it to
  the backup too.
- The app's user must be able to write the old site's files in `/var/www/kajaawa-uploads/`
  (they were copied there by hand; check their owner).
- nginx, in `location /wp-content/uploads/`: browsers now keep photos 30 days without asking
  (`expires 30d` + `immutable`), so a replaced photo would reach returning visitors only after a
  month. Change to a daily check (unchanged photos answer "304 not modified", no download):

      expires 1d;
      add_header Cache-Control "public, max-age=86400";   # no "immutable"

To undo a replacement: copy the files from `/var/www/kajaawa-uploads-replaced/<time>/YYYY/MM/`
back into `/var/www/kajaawa-uploads/YYYY/MM/`.
On the laptop, old site photos are sent to /media (src/proxy.ts), so replacing one shows only on
the server; photos uploaded in the admin show the new picture locally too.

## Hourly packages per city: deploy steps (25 Dec 2026)

Database change: migration `20261225120000_hourly_city` adds `city` and `destinations` to
`cab_hourly_slabs`. It only adds columns, so the running site is not affected by it.

1. Take a backup on the server (`/root/backup-db.sh`).
2. In the project folder: get the new code, `npm ci`, then `npm run db:deploy` BEFORE `npm run build`
   (the build reads the new columns), then `pm2 reload ecosystem.config.cjs`.
3. Live's one package (4 hrs / 40 km) has no city, so it is off the website until it gets one:
   Admin → Cab fares → Hourly → open it → City → Save.
4. Same deploy: cab buttons follow Cab inventory, so any cab with a fare and stock can be paid for
   online at once. Check the numbers in Cab inventory first.

## Cities moved into Cab inventory (25 Dec 2026)

Nothing to run: no database change. Live's cities (Guwahati, Shillong) and their cab numbers stay as
they are. Staff who add cities now need "Cab inventory" edit access (it was "Cab fares & packages").
The `cab_service_areas` table stays, hidden: every city and booking is still filed under a row of it.

## Extra charges per city: deploy steps (25 Dec 2026)

Database change: migration `20261225140000_cab_city_charges` adds the table `cab_city_charges` and copies
any charge typed on a cab type into every city (live's are all 0, so nothing is copied there). It only
adds. Same order as above: backup, new code, `npm ci`, `npm run db:deploy`, `npm run build`, then
`pm2 reload ecosystem.config.cjs`. Then the client fills in Cab inventory → city → 2. Extra charges.

**Afterwards:** the four charge columns on `cab_vehicles` are unused and can be dropped.

## Round trip price per day by trip length: deploy steps (25 Dec 2026)

Database change: migration `20261225160000_round_trip_days` adds `cab_routes.round_days` and
`cab_route_fares.per_day`. It only adds columns; every route keeps its same-day + extra day prices until
staff pick "Price per day changes with trip length" on it. Same order as above (`npm run db:deploy`
before `npm run build`); one run applies this and the two other migrations of 25 Dec.
Included km: there and back once, unless the route has its own km per day (30 Dec, last section).

## Locations in Cab inventory: deploy steps (26 Dec 2026)

Database change: migration `20261226120000_cab_places` adds the table `cab_places` (locations under
each city) and fills it with the places today's fares and taxi packages use. It changes nothing the
running site reads. A place with no matching city becomes a city with 0 cabs; an airport with no
matching city is left out (add it by hand under its city).

1. Take a backup on the server (`/root/backup-db.sh`).
2. In the project folder: get the new code, `npm ci`, then `npm run db:deploy` BEFORE `npm run build`,
   then `pm2 reload ecosystem.config.cjs`.
3. Check Cab inventory → Shillong lists "Shillong Airport" (Airport) and "Shillong City", and that
   /shillong-airport-taxi/ shows the client's cab cards.
4. That page's article text and Google title still say Rs.1,480 / 1,780 / 2,980 / 4,480: edit them in
   Admin → Pages.

## Cabs filled by dates only: deploy steps (26 Dec 2026)

Client decision: no everyday number of cabs any more. Migration `20261226150000_cabs_by_date_only`
writes each city's everyday numbers onto the next 365 days (dates that already have their own number
keep it), so no cab changes on the website at deploy. The old table `cab_city_stock` stays, unused.

1. Same deploy as "Locations in Cab inventory": backup, `npm ci`, `npm run db:deploy` BEFORE
   `npm run build`, then `pm2 reload ecosystem.config.cjs`.
2. Nobody should change numbers in Cab inventory between `db:deploy` and the reload: an everyday number
   saved in between would be lost.
3. Open Cab inventory for each city and check "filled until". A cab whose everyday number was 0 but
   had some special dates shows in the warning: fill it, or type 0 for the dates it isn't offered.

## Extra day only on routes, own same-day price (26 Dec 2026)

Same deploy as the two sections above (`npm run db:deploy` BEFORE `npm run build`). Migration
`20261226170000_extra_day_on_routes` writes a city's old "Extra day" amount onto its routes that used
it, so no price changes. Routes priced per day with "1–3 days" together show "Same day" and "2–3
days" at the same price in the editor: type the real same-day price and save.

## Cancel request in My bookings: deploy steps (26 Dec 2026)

"Cancel booking" in My bookings emails the office; nothing is cancelled until the office does it.

1. `npx prisma migrate deploy` (migration `20261226190000_booking_cancel_request`), before the new code runs.
2. Restart the website **and the worker**: an old worker can't send the new email.

## Old "Amount doesn't match" flags: deploy step (26 Dec 2026)

Migration `20261226200000_close_fee_only_payment_flags` closes the flags left from before the
Cashfree fee fix (4 on live). It runs with the same `npx prisma migrate deploy`; nothing else to do.

## "Edit own" staff access: deploy steps (29 Dec 2026)

Database change: migration `20261229090000_created_by` adds an empty `created_by_id` to the 14 item
tables (tours, hotels, destinations, attractions, blog posts, cab pages, cab types, routes, transfers,
hourly, taxi packages, pages, reviews, redirects). Run `npx prisma migrate deploy` on the live
database before the new code starts. Adds only: the older code keeps working.

Items added before then have no creator, so "Edit own" staff can only view them. Photos already
stored who uploaded them, so there "Edit own" also covers photos uploaded earlier.

## Tour inventory by package: deploy steps (30 Dec 2026)

Each package has its own adult and child places by date (client request), instead of the items
(tents, rooms…) of 29 Dec.

**Deploy:** migration `20261230120000_tour_places` adds the tables `tour_package_days` and
`tour_places`, and copies in the places of tour bookings already made. Run `npx prisma migrate deploy`
on the live database before the new code starts, and restart the worker with the site (late
payments check the places too). Adds only: the older code keeps working.

The old item numbers are not carried over (tents can't be turned into adults and children): after
the deploy, fill the dates in Admin → Tours → a tour → Inventory. Only dates filled in can be
booked online; a package or date left empty takes queries only, and tours have no "Book online" tick any more
(1 Jan 2027). Just before that deploy run `node scripts/list-tours-tick-change.mjs`: it lists the
live tours that change. On 1 Jan: none start taking payments; "Camping in Sohbar" (tick on, no
dates) becomes Send query unless its dates are filled first. Delete the script afterwards.

**Once this is live and working:** drop the unused tables `tour_stock_days` and `tour_holds` with
their models (`TourStockDay`, `TourHold`) in a migration, and `experience.stock` in
bookings.schema.ts with the "Inventory" line on the admin's booking page if no booking has it.

## Km included per day on routes: deploy steps (30 Dec 2026)

Multi-day round trips include days × the route's "Km included per day" (client request), never less
than there and back. Same-day and one-way trips are unchanged.

1. Run `npx prisma migrate deploy` on the live database before the new code starts (migration
   `20261230150000_route_km_per_day`, adds one empty column).
2. Fill it in Admin → Cab fares → Routes → a route → Fares (about 180 for Meghalaya, 170 for Sikkim,
   as the client said). A route left empty keeps today's km.
