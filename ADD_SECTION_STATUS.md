# Add section: status

Updated 30 Dec 2026: built on every content page. Everything here is on the laptop only: nothing
is committed or live.

**What it is.** In the admin form of a page, "+ Add section here" between two sections adds your
own section there: cards for any pages (tours, cabs, destinations, taxi packages, attractions,
guides, blog posts), found by one search, or text with a photo and a button.

## Where it is

| Page | Edited in |
|---|---|
| Home page | Home page |
| Cab pages and /cars/ | Cab pages |
| Old-site pages (Shillong Taxi, package lists, guides) | Pages |
| Tours and experiences | Tours |
| Taxi packages | Taxi packages |
| Attractions | Attractions |
| Blog posts (below the article and below the suggested tours) | Blog |
| Destination: Main, Tours, Things to do, Attractions, Cabs | Destinations, each page's own tab |
| Destination theme pages (only when the theme has its own page) | Destinations → Theme pages |
| /tours/ list | Home page → The /tours/ page |
| /destinations/ and /taxi-packages/ lists | Site settings → Destinations list / Taxi packages list |

Left out on purpose: search results, booking, payment, My bookings, login, and the company and
legal pages.

**What a section can do:** mix any pages, reorder by drag or arrows, move up and down, hide,
remove, live preview (not in Site settings, which has no preview). At most 10 sections in a page's
gaps, 10 more inside an article, and 24 cards in each. A card whose page isn't published is hidden
on the website and red in the admin.

## Tested (30 Dec 2026)

- Every gap of every page type listed from "Tours" down is drawn, in the same order as the form.
- Cards, and text with a photo, list and button. No sideways scrolling on a phone; on tours and
  taxi packages the sections stay clear of the price box.
- Saving, then the public page: one of each kind, except an attraction (the test database has none;
  checked in the preview only) and a places theme page (needs an attraction; same code as the other
  theme pages).
- In the form: add, move, hide, remove.
- Types, lint and tests pass.

## Fixed on the way

- Taxi packages dropped added sections when saved.
- Things to do page: the gap after the cards was not on the website; "Box between the things to do"
  was saved but never shown (it now shows after the 5th card, when there are at least 6); the form now lists the blog
  rows before "Important information", like the page.

## When it is deployed

Add section needs no database change. The same uncommitted work also holds the new tour
inventory, which does need one: see "Tour inventory by package" in `TODO.md`.

A destination whose "Box between the things to do" was filled in earlier will start showing it.

## Where the code is

- `src/content/sections/`: what is saved, and the rules for placing and moving.
- `src/features/sections/`: the admin tool, and the sections on the website.
- Each page type's gaps: `home-slots.ts`, `cab-slots.ts`, `page-slots.ts`, `tour-slots.ts`,
  `package-slots.ts`, `attraction-slots.ts`, `post-slots.ts`, `destination-slots.ts`,
  `list-page-slots.ts`. A form uses them through `makeGaps` and `gaps` on `ContentEditor`.
