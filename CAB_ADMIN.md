# Cabs page of a destination: admin and data

Written 16 Dec 2026. The Cabs page of a destination is `/destinations/<destination>/cabs/`,
for example `/destinations/meghalaya/cabs/`. Its texts are edited on
**Admin → Destinations → (destination) → Cabs page** tab. Not deployed yet; nothing is committed.

Work on the cab part continues later (see "Still open" at the end).

## What was done (16 Dec 2026)

1. **Numbers block removed.** The block with "87 tours to choose from", "4.7 from 11,479
   ratings", "1–13 days" and "₹400 lowest price, per person", and the two lines of text beside
   it ("Every cab in Meghalaya comes with a local driver…"), are gone from the Cabs page
   (client request: those numbers are about tours, not cabs).
2. **The Cabs page tab became a full page editor**, like the Tours, Things to do and
   Attractions page tabs. Sections are listed in the page's order; each box left empty shows the
   standard text (greyed) or the main page's.
3. **Background photo.** The Cabs page can have its own photo at the top. Empty = the main
   page's photos and film, as before.
4. **Fixed on the way:** the Things to do page tab already had a "Background photo" box, but the
   page ignored it. It now shows that photo (empty = the main page's photos and film).

Nothing was saved to the database: until someone saves the destination, the Cabs page looks
exactly as before (same titles, same 10 cabs, same order, same Google title).

## The Cabs page tab, section by section

| # | Section | What you can change | What stays automatic |
|---|---------|---------------------|----------------------|
| 1 | Top of the page | Title (standard "Cabs in Meghalaya"), the line under it (standard: the main page's tagline), text under the photos (empty = no text) | — |
| 2 | Background photo | Its own photo, with a description | Empty = the main page's photos and film |
| 3 | Booking box | Title (standard "Book a cab in Meghalaya") | The booking form itself (Outstation, Sightseeing, Airport, Hourly) |
| 4 | Cab routes | Title (standard "Cab routes in Meghalaya") and the **order of the cab cards** (drag, or the arrows) | Which cabs show, their title, photo, price and filter chips |
| 5 | Popular outstation routes | Title | The routes and prices |
| 6 | Sightseeing taxi packages | Title | The packages and prices |
| 7 | Airport transfers & hourly | Both titles | The transfers, hourly options and prices |
| 8 | Reviews | Title | The reviews (Admin → Reviews) |
| 9 | Questions (FAQs) | Title (standard "Questions about cabs in Meghalaya"), its own questions, the "Couldn't find what you're looking for?" box | Empty = the main page's |
| 10 | Popular related destinations | Title, its own cards | Empty = the main page's. A card linking to `/destinations/kaziranga/` opens Kaziranga's **Cabs page** (as on the other page tabs; before, it opened the main page) |
| 11 | Why choose us | Title, its own reasons | Empty = the main page's |
| 12 | Explore links | Title, its own link blocks and more sections | Empty = the main page's |
| 13 | Search engines | Google title (standard "Cabs in Meghalaya"), description, share photo | Description empty = its first intro paragraph, else "Book a cab in Meghalaya: outstation routes, airport transfers, sightseeing and hourly rentals with local drivers." Share photo empty = the main page's |

The cab order set in section 4 is also the order of the **Cabs** row on the destination's main
page. Cabs not arranged yet (a new cab page) show first, A–Z, marked "new, not arranged yet".
The Cabs page has no travel information, blog rows or travel guides sections.

## Where the cab data comes from

Everything is matched against the destination's **Places** list (Destination → **Settings** tab).
For Meghalaya: Shillong, Shillong Airport (Umroi), Cherrapunji, Dawki, Mawlynnong, Laitlum,
Nongriat, Nongjrong, Mawsynram, Shnongpdeng, Krang Suri, Sohbar, Mawphlang, Umiam, Root Bridge.

Names are compared ignoring capitals, so a place must be spelled the same in Cab fares as in
Places ("Cherrapunji" ≠ "Cherrapunjee"). Places are never shown on the website. Nothing about the
cabs themselves is typed on the destination.

### 1. Cab routes in Meghalaya (the cab cards)

- **Which cabs:** every **published** cab page (Admin → **Cab pages**) whose trip starts or ends
  at one of the places. The trip comes from **Cab fares**:
  - an outstation cab page: the route linked to it in Cab fares → Routes (e.g. Shillong → Dawki);
  - an airport or hourly cab page: its booking settings on the cab page (from, to, city).
  - Draft cab pages that match are listed under the arranged list as "Not shown yet".
- **Title and photo:** the cab page's own title (h1) and top photo.
- **Price ("from ₹…"):** from Cab fares: a route's cheapest one-way cab, or an airport page's
  cheapest transfer in its direction. When Cab fares has no price (shared cabs, tempo traveller,
  hourly pages), the cab page's own "starting price on cards".
- **Filter chips** (Outstation, Airport transfers, Day sightseeing…): the cab page's own
  **Cab type**; when not set, worked out from Cab fares (a route = Outstation, an airport page =
  Airport transfers).
- **Order:** the Cabs page tab (section 4).
- Code: `getDestination` and `getHubCabs` in `src/features/destinations/server/destinations.service.ts`,
  `cabPageTouches` in `src/features/cab-booking/cab-places.ts`, `pagePlaces` / `cardFare` /
  `cabTypeOf` in `src/features/cab-booking/server/fare-engine.ts`.

### 2. Popular outstation routes

- Every route in **Admin → Cab fares → Routes** whose From or To is one of the places.
- Price: that route's cheapest fare.
- Click: the route's cab page when it is linked to one, otherwise a booking search for that route.
- Code: `cabsForPlaces` in `src/features/cab-booking/cab-places.ts`, shown by
  `src/features/cab-booking/components/cabs-overview.tsx`.

### 3. Sightseeing taxi packages

- Every **published** package in **Admin → Taxi packages** that covers one of the places.
- A package's places are the booking locations ticked on it (the locations list is in Cab fares'
  booking settings).
- Prices: the package's own price list.

### 4. Airport transfers

- Every transfer in **Admin → Cab fares → Airport transfers** whose airport or drop area is one of
  the places (e.g. Guwahati Airport → Shillong).
- Prices: that transfer's pickup and drop fares.

### 5. Hourly rentals

- Since 25 Dec 2026 each hourly package in **Cab fares → Hourly** belongs to **one city** and has its
  own prices. For the same hours in another city, add another package.
- This section lists the packages that tick this destination, each with its city and cheapest price.
- A package always shows in the Hourly search for its city, on /cars/, and on its city's hourly taxi
  page (/shillong-taxi/ shows Shillong's shortest one). A package with no city is not on the website.
- The Hourly tab in the search shows by itself once a city has a package. The old "Cities with hourly
  rental" list in Settings is gone.

### Where to change what

| To change… | Go to |
|------------|-------|
| Which cabs, routes, packages, transfers or prices show | Cab pages, Cab fares, Taxi packages |
| Pull in cabs from another town | Add the town to the destination's Places (Settings tab) |
| Titles, cab order, intro, photo, FAQs, Google texts | The destination's Cabs page tab |

## How it is stored

- `cabsPage` on the destination: the page's own texts (title, tagline, intro, photo, FAQs,
  callback, nearby, why, link blocks, Google texts, `headings`) and `rows` (the six section
  titles: `book`, `cabs`, `outstation`, `packages`, `transfers`, `hourly`). Same shape as the
  other page tabs (`src/content/destinations/schema.ts`).
- `cabOrder` on the destination: the cab cards' order (cab page addresses). A destination saved
  before 16 Dec 2026 gets it from its older `cabs` list, so its order is unchanged.
- `cabs` (the older list) is kept only for the live site's older code; see TODO.md
  ("Cabs page: remove the older cab list").
- Standard titles and texts: `cabRowStandard`, `cabsSeoDescription` and `subPageContent(…, "cabs")`
  in `src/features/destinations/sub-page.ts`. The page: `src/app/destinations/[slug]/cabs/page.tsx`.
  The tab: the "Cabs page" part of
  `src/features/destinations/components/editor/destination-editor.tsx`.

## Cab availability (17 Dec 2026)

Admin → Cab fares → **Availability** shows, route by route, how many cabs are free on a day, so the
office can tell whether a route can still be sold.

> **Since 25 Dec 2026:** cities and their cabs are both kept in **Admin → Cab inventory** (Add city,
> Rename, Remove, normal numbers, dates). There is no Service areas tab. A trip uses the city whose name
> is in its start place ("Guwahati Airport" → Guwahati); a fare can't be saved for a place no city
> covers. 1 or more cabs free = Book now, 0 = Send query.
> Each city has three steps: **1. Number of cabs**, **2. Extra charges** (extra km, extra hour, waiting,
> extra day per cab, for trips starting there; a route's own extra day wins; empty = none), **3. Special
> dates**. Cab types have no charges any more. The rest of this section is the older design.

**Stock is shared (decided 17 Dec 2026).** Cabs are counted per **service area and cab type** (Admin →
Cab fares → Areas and stock: Meghalaya 21 cabs, Assam 26), not per route: the same cars drive every
route. A trip takes its cab from the area of its **pickup** city, one cab for each day it runs. So
Guwahati → Shillong uses Assam's cabs (it starts in Guwahati), Shillong → Guwahati uses Meghalaya's.
Routes that start in the same area show the same pool, and a booking on one lowers the others.

**The screen:**
- Pick a **destination** (Meghalaya) and a **day** (today by default; ← and → move a day, or type a date).
- The last choice, **"Not on any destination"** (shown only when there are some), lists the lines that
  tick no destination, so none is ever missing from the screen. On 17 Dec 2026 these are the Assam-only
  ones (there is no Assam destination yet): Guwahati → Kaziranga, Jorhat → Kaziranga, Guwahati Airport ⇄
  Guwahati City and ⇄ Kaziranga, the Guwahati City Tour package and hourly rentals in Guwahati. Ticking a
  destination on one (Routes, Airport, Taxi packages or Hourly)
  moves it under that destination.
- Four groups: **Outstation routes**, **Airport transfers** (each direction is its own line, as the
  two directions start in different places), **Taxi packages** (by their start place), **Hourly
  rentals** (by city). A line shows when it ticks the destination (in its own screen).
- Each line says where it starts and whose cabs it uses, then a box for **each cab the route offers**:
  "**2 free**", then "8 in stock · 6 booked (3 here)": booked is the whole pool; "here" is this route's.
  Amber = a third or less left, dark = full, red = overbooked (the stock was lowered after bookings).
- **"See the N bookings on this route"** opens that day's bookings: reference (opens the booking),
  customer, cab, pickup time, "waiting for payment". Staff without Cab enquiries & bookings access
  see only how many per cab.

**What counts:** exactly what the website counts for "sold out": confirmed bookings, and bookings
waiting for payment still inside their 15-minute hold. Cancelled and expired ones don't count.
**Bookings taken by phone are not in the system yet, so they are not counted** (BOOKING_AND_PAYMENT.md, D9).
To change how many cabs there are, use Areas and stock.

**Code:** `getRouteAvailability` in `src/features/cab-booking/server/route-availability.service.ts`
(read fresh every time; shape in `route-availability.types.ts`); the screen is
`src/app/desk-7q4m9/(panel)/cab-fares/availability/page.tsx` and
`src/features/cab-booking/components/admin/route-availability-view.tsx`. The destination and day are in
the address (`?destination=<slug>&date=YYYY-MM-DD`). Nothing is stored; no database change.

## Until deploy

- The live site on Hostinger runs older code on the same database. A new cab order set on the
  Cabs page tab shows only on this code's site until it is deployed; the live site orders its cab
  cards by the older `cabs` list.
- The new texts and photo are ignored by the live site until deploy.

## Still open (to continue later)

- The Attractions page tab has no background photo box yet (Tours, Things to do and Cabs have one).
- Anything else the client wants on the cab part.
