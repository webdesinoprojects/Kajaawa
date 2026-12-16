# To do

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
