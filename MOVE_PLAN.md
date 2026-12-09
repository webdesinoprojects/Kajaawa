# Move plan: "other pages" from JSON to the database

Written 7 Dec 2026, before any code for this move.
The move is done **in phases, one page category at a time** (section 11.0).
- **Phase 1 (the 27 tour package lists): done, 7 Dec 2026.**
- **Phase 2 (the 39 guides and the route guide, 40 pages): done, 7 Dec 2026.** The home
  page's three guide sections read them from the database (13.3).
- **Phase 3 (company and legal, 4 pages): done, 7 Dec 2026.** Edited in Admin →
  Company & legal.
- **Phase 4 (the 4 taxi pages): built, 7 Dec 2026.** Fixed pages, edited in Admin → Pages.
  The admin screens (4B) are written but not yet checked in the browser.
- **Left: 2 pages** (`/places/`, `/places/nongjrong/`): **on hold** (7 Dec 2026) while image
  uploads and the media gallery are built first (Cloudinary). Then the Blog and the home page
  (section 13).

The decisions for each phase are in section 10.

Experiences, destinations, tours and cab pages already live in PostgreSQL (Neon) through
Prisma. This plan covers the next group: the **79 pages copied from the old WordPress
site** that are still read from `src/content/pages/*.json`.

- **77 of them** move into a new `pages` table in this move (sections 3–12).
- **The 2 blog pages** become part of a new **Blog** feature, built after image uploads
  (section 13). Until then they keep reading their JSON.

After this, the only content still in JSON will be the home page and site-wide settings
(`home.snapshot.json`, `tour-archive.json`), which move later (section 13.3).

---

## 1. Goal

- Every one of the 77 pages is read from the database, not from JSON.
- The admin can edit, add, publish and unpublish them, and a change is live within
  seconds without a rebuild.
- Every page keeps its **exact address** and looks the same as today, with these
  agreed changes:
  - tour cards show the tour's own card (section 4.4); the big "package" cards keep
    their look, with route and description taken from the tour (section 4.5);
  - 6 place labels on package lists are corrected (section 4.5);
  - pages without an H1 get one (decision 10.4).
- Every page gets a **category** (package list, tourism, places to visit, things to do,
  company, legal…), so the admin can find pages by kind and the home page can later list
  the guides by category (sections 3.6 and 13.3).
- The 4 company and legal pages are **fixed pages** in their own admin area
  (section 6.3).
- The JSON files stay in the repo as the source for filling any database
  (`npm run content:import`), the same as tours and cab pages, until the client's
  database has been filled at launch.

---

## 2. What is still read from JSON today

| File | What it holds | Moves in |
|---|---|---|
| `src/content/pages/*.json` + `pages/index.json` (77 pages) | Old-site pages | **This plan** |
| `src/content/pages/blog.json`, `blog__shillong-trip-…json` | The blog index and its 1 post | Blog feature (13.2) |
| `src/content/home.snapshot.json` | Home page, header, top bar, footer, enquiry labels | Home and site settings (13.3) |
| `src/content/tour-archive.json` | `/tours/` page settings (SEO, heading, page size) | Home and site settings (13.3) |
| `src/content/cab-booking/data.json` | Taxi packages, vehicles, fares | Not content: decided with cab bookings |
| `business.ts`, `media-manifest.json`, `wp-ids.json` | Google listing details, old-WordPress address maps | Stay in code |

---

## 3. All 79 pages

Each page today is one JSON file with:

```
url        "/meghalaya-tour-packages/"
key        file name
template   which old-site template it used
seo        { title, description, canonical, robots }
hero       { src, alt } or null
blocks     the page body, in order
```

Block types used: `heading`, `p` (paragraph with bold and links), `list`, `table`,
`image`, `faq`, `cards`, `button`.

Across all 79 pages there are **2,539 cards**: **2,161 point to a tour**
(`/tours/<slug>/`) and 378 point to other pages or are vehicle cards. No card group
mixes the two kinds. Every one of the 2,161 tour cards points to one of the 93 tours
that exist, so none is lost when the cards are linked. The 2 blog pages have no cards.

### 3.1 Tour package lists: `tour-page-template` (27 pages)

Covered in detail in section 4.

| Tour packages (12) | Honeymoon packages (12) | Camping (3) |
|---|---|---|
| `/meghalaya-tour-packages/` | `/meghalaya-honeymoon-packages/` | `/camping-in-meghalaya/` |
| `/shillong-tour-packages/` | `/shillong-honeymoon-packages/` | `/camping-in-shillong/` |
| `/cherrapunji-tour-packages/` | `/cherrapunji-honeymoon-packages/` | `/camping-in-cherrapunji/` |
| `/dawki-tour-packages/` | `/dawki-honeymoon-packages/` | |
| `/jowai-tour-packages/` | `/jowai-honeymoon-packages/` | |
| `/mawsynram-tour-packages/` | `/mawsynram-honeymoon-packages/` | |
| `/guwahati-tour-packages/` | `/guwahati-honeymoon-packages/` | |
| `/kaziranga-tour-packages/` | `/kaziranga-honeymoon-packages/` | |
| `/majuli-tour-packages/` | `/majuli-honeymoon-packages/` | |
| `/assam-tour-packages/` | `/assam-honeymoon-packages/` | |
| `/arunachal-pradesh-tour-packages/` | `/arunachal-pradesh-honeymoon-packages/` | |
| `/tawang-tour-packages/` | `/tawang-honeymoon-tour-packages/` | |

559 cards, 465 of them tour cards.

### 3.2 Travel guides: `multi-template` (20 pages)

Covered in detail in section 5.

| Tourism guides, long (13) | Short guides (7) |
|---|---|
| `/meghalaya-tourism/` | `/things-to-do-in-arunachal-pradesh/` |
| `/shillong-tourism/` | `/things-to-do-in-kaziranga/` |
| `/cherrapunji-tourism/` | `/things-to-do-in-majuli/` |
| `/dawki-tourism/` | `/things-to-do-in-mawsynram/` |
| `/jowai-tourism/` | `/things-to-do-in-northeast/` |
| `/mawsynram-tourism/` | `/things-to-do-in-tawang/` |
| `/guwahati-tourism/` | `/places-to-visit-in-northeast/` |
| `/kaziranga-tourism/` | |
| `/majuli-tourism/` | |
| `/assam-tourism/` | |
| `/arunachal-pradesh-tourism/` | |
| `/tawang-tourism/` | |
| `/northeast-tourism/` | |

1,056 cards in 118 card groups, 920 of them tour cards.

### 3.3 Basic pages: `default` (26 pages)

Covered in detail in section 6.

| Kind | Pages |
|---|---|
| Company (2) | `/about-us/`, `/contact-us/` |
| Legal (2) | `/privacy-policy/`, `/terms-and-conditions/` |
| Blog (2) | `/blog/`, `/blog/shillong-trip-a-complete-guide-before-you-go/` (moves with the Blog feature, 13.2) |
| Route guide (1) | `/guwahati-to-shillong/` |
| Places to visit (12) | `/places-to-visit-in-` + `meghalaya`, `shillong`, `cherrapunji`, `dawki`, `jowai`, `mawsynram`, `guwahati`, `kaziranga`, `majuli`, `assam`, `arunachal-pradesh`, `tawang` |
| Things to do (7) | `/things-to-do-in-` + `meghalaya`, `shillong`, `cherrapunji`, `dawki`, `jowai`, `guwahati`, `assam` |

The other 6 things-to-do pages and `/places-to-visit-in-northeast/` use
`multi-template` (3.2).

900 cards, 760 of them tour cards.

### 3.4 Taxi landing pages: `cab-template` (4 pages)

`/shillong-taxi/`, `/shillong-airport-taxi/`, `/shillong-sightseeing-taxi/`,
`/guwahati-to-shillong-cabs/`

These show the cab booking box in the hero and use the "Cabs" header highlight. Two
card groups here are vehicle cards (Hatchback, Sedan… with a price and "Book Now"),
not links. 18 cards, 10 of them tour cards.

### 3.5 Places: `places-archive` and `place` (2 pages)

`/places/` (list page) and `/places/nongjrong/` (one place). 6 tour cards.

### 3.6 How the pages are grouped after the move: layout and category

**The old templates mostly don't change how a page looks.** The page view
(`legacy-page-view.tsx`) changes the layout only for `cab-template` (booking box in the
hero, "Cabs" highlighted). The other five templates all look the same. So after the
move a page has:

- a **layout**, which decides how it looks: `standard` (73 pages) or `taxi` (4 pages);
- a **category**, which says what kind of page it is. The admin filters by it, and the
  home page lists the three guide categories (13.3).

| Category | Pages | Count | Old template |
|---|---|---|---|
| `package_list` | `/…-tour-packages/`, `/…-honeymoon-packages/`, `/camping-in-…/` | 27 | `tour-page-template` |
| `tourism` | `/…-tourism/` | 13 | `multi-template` |
| `places_to_visit` | `/places-to-visit-in-…/` | 13 | 12 `default`, 1 `multi-template` |
| `things_to_do` | `/things-to-do-in-…/` | 13 | 7 `default`, 6 `multi-template` |
| `route_guide` | `/guwahati-to-shillong/` | 1 | `default` |
| `taxi` | `/shillong-taxi/`, `/shillong-airport-taxi/`, `/shillong-sightseeing-taxi/`, `/guwahati-to-shillong-cabs/` | 4 | `cab-template` |
| `places` | `/places/`, `/places/nongjrong/` | 2 | `places-archive`, `place` |
| `company` | `/about-us/`, `/contact-us/` | 2 | `default` |
| `legal` | `/privacy-policy/`, `/terms-and-conditions/` | 2 | `default` |
| **Total** | | **77** | |

The address tells the category, so the import fills it in. All 39 guide pages
(`tourism`, `places_to_visit`, `things_to_do`) have a hero photo, which the home page
cards can use.

---

## 4. The tour package lists (`tour-page-template`) in detail

### 4.1 What a visitor sees

1. **Hero:** the page's photo with a dark overlay, a breadcrumb (Home / page title)
   and the H1 ("Meghalaya Tour Packages").
2. **Body,** in the old site's order:
   - intro paragraphs, with bold text and links to tours;
   - **tour card rails:** a heading, then a row of tour cards (photo, title, duration,
     price, "View Details"); some groups are larger "package" cards with a long
     description;
   - on the big pages (Meghalaya, Shillong, Guwahati, Assam, Kaziranga) also photos,
     tables and lists;
   - an **FAQ** accordion, also sent to Google as FAQ structured data.
3. **Site frame:** header with "Tours" highlighted, the taxi links, footer, contact dock.

Size varies a lot: `/tawang-tour-packages/` has 3 cards and a few paragraphs;
`/meghalaya-tour-packages/` has 28 headings, 11 photos, 2 tables, 8 lists and 46 cards.

### 4.2 How a visit works today

The same for all 79 pages:

```
Visitor opens /meghalaya-tour-packages/
  → src/proxy.ts
      top-level address → isServedPath() → is it in pages/index.json?
      yes → serve it        no → old WordPress site
  → src/app/[page]/page.tsx
      generateStaticParams() lists every page from pages/index.json (built ahead of time)
  → getLegacyPage(url)        src/content/pages.ts reads pages/meghalaya-tour-packages.json
  → legacyMetadata()          SEO title, description, canonical, robots
  → LegacyPageView            src/features/pages/components/legacy-page-view.tsx
      withoutUnpublishedTours(): asks the database which tours are published and drops
      cards for the others (no card leads to a 404)
  → page rendered
```

`/blog/` has its own route (`app/blog/page.tsx`); `/places/` and `/places/<slug>/`,
`/blog/<slug>/` have theirs too, all using the same view.

The same JSON also feeds:
- `src/content/served-paths.ts` (which addresses this app serves),
- `src/features/search/server/search-index.ts` (site search),
- `src/features/pages/server/rss.ts` (blog feed, for the blog post only).

The sitemap (`src/app/sitemap.ts`) lists the old-site pages too.

### 4.3 Where these pages are linked from

| Place | Links to |
|---|---|
| Home: "Explore our Tour Packages" | 10 tour-package pages |
| Home: "Our Honeymoon Listings" | 10 honeymoon pages |
| Home: "Our Camping Tours" | the 3 camping pages |
| Home: "Explore our Arunachal Tour Packages" | Arunachal, Tawang |
| "Our Tour Packages" link list at the bottom of about 40 pages | most tour-package and honeymoon pages (taxi pages, tourism guides, places-to-visit, things-to-do) |
| Card rails on other package pages and guides | each other |
| Header menu (Home / Tours / Cabs), footer | none of them |

`/mawsynram-honeymoon-packages/` is linked from nowhere: visitors reach it only from
Google, the sitemap or site search.

`/meghalaya-tour-packages/`, `/meghalaya-honeymoon-packages/` and
`/shillong-tour-packages/` are not on the home page but are linked from many other pages.

### 4.4 The problem with the cards today

Each card stores its own copy of the tour's title, photos, duration and price. Of the
465 tour cards on these 27 pages, only 1 matches the tour's own card exactly:

| | Page card (copy) | Tour's own card |
|---|---|---|
| Price | "Starting From 25,700per person on twin sharing basis" | "Starting From: 25,700per person" |
| Duration | "3D/2N" | the tour's own format |
| Title | differs on 31 cards | the tour's title |

So if the admin changes a tour's price, these pages keep showing the old one.

**Decision (7 Dec 2026): link the cards to the tours.** A tour card stores only the
tour's slug. Its title, photo, duration, price and "includes" come from the tour in
the database. This is already how cab pages store tour cards (the `tours` block in
`src/content/cabs/schema.ts`). Cards that point to other pages (landing pages, guides)
stay stored cards. The same rule applies to the tour cards on all 77 pages.

What visitors will notice: the price wording, the duration format, 31 titles and the
card photos change to the tour's own. Nothing else on the page changes.

### 4.5 The big "package" cards (decision 10.1)

Every one of the 27 pages has exactly **one** "package" card group: the page's main tour
listing (3–20 tours, no heading above it). Each big card shows, besides title, photo,
duration and price:

| Line | Example | Where it comes from after the move |
|---|---|---|
| Place | "📍 Cherrapunji" | The **page**: one `place` label on the `tours` block, the same for every card in the list |
| Route | "Shillong (1N) Cherrapunji (1N)" | The **tour**: new card field `route` |
| Short description | "Witness the breathtaking beauty of Meghalaya…" | The **tour**: new card field `summary` |
| Includes | Hotel, Transportation, Breakfast, Sightseeing | The **tour**: existing card field `includes` |

Checked against the JSON: 68 tours appear in these lists, 67 of them on several pages,
and for every one of them the route, description and includes are **identical on every
page**, so moving them onto the tour loses nothing. Only the place label differs, because
it belongs to the page, not the tour.

The tour editor gets two new boxes, "Route" and "Short description", under the card
section. The import fills them from the copied cards.

**Place labels fixed in the import** (6 pages):

| Pages | Old label | New label |
|---|---|---|
| `/arunachal-pradesh-tour-packages/`, `/arunachal-pradesh-honeymoon-packages/` | Arunachal pradesh,tawang | Arunachal Pradesh, Tawang |
| `/majuli-tour-packages/`, `/majuli-honeymoon-packages/` | Majuli,guwahati | Majuli, Guwahati |
| `/mawsynram-tour-packages/`, `/mawsynram-honeymoon-packages/` | Mawsynram,shillong | Mawsynram, Shillong |

`/assam-honeymoon-packages/` keeps "Meghalaya" for now: most of its 20 tours are
Meghalaya-only (decision 10.7), so "Assam" would be wrong on them. The admin changes it
once the page's tours are fixed.

---

## 5. The travel guides (`multi-template`) in detail

### 5.1 What a visitor sees

Hero and site frame are the same as the package lists (photo, breadcrumb, title,
"Tours" highlighted).

The 13 **tourism guides** follow roughly the same outline:

1. Intro; "What makes X famous"; best time to visit; how to reach; history, language
   and people.
2. **Tour rail:** "Popular X Tourism Packages".
3. **"Travel Guides" cards:** 4 cards linking to other guides.
4. **Top tourist attractions:** a small heading (H3) and a paragraph per place,
   sometimes a photo.
5. **Tour rail:** "Popular X Honeymoon Tour Packages".
6. Travel advice; tips (a list).
7. **Tour rail:** "X Tourism Day Tours".
8. Rainfall or weather; things to do; adventure activities.
9. **Tour rails:** "Suggested Tour Packages", "X Adventure Tour Packages", "X Camping
   Tourism Packages".
10. **"Explore our Tour Packages" cards:** 6 cards linking to package list pages.
11. **Tables:** "Best Places to Stay" (Hotel / Location / Prices) and weather
    (Months / Temperature / Weather).
12. **FAQ:** 5–16 questions, also sent to Google as FAQ structured data.

The 7 **short guides** have 4 card groups: popular packages, Travel Guides, honeymoon
packages, day tours.

Size: `/shillong-tourism/` has 66 headings, 20 photos, 2 tables, 9 card groups and
15 FAQs; `/things-to-do-in-tawang/` has 16 headings, 4 card groups and 5 FAQs.

How a visit works is the same as in 4.2.

### 5.2 Where these pages are linked from

| Page | Linked from |
|---|---|
| `/shillong-tourism/` | 34 pages (the "Travel Guides" cards); not on the home page |
| `/cherrapunji-tourism/`, `/dawki-tourism/`, `/jowai-tourism/` | Home "Suggested Tourism" and 5 other pages |
| `/mawsynram-tourism/` | Home "Suggested Tourism" and 3 other pages |
| `/things-to-do-in-mawsynram/` | Home "Suggested Things to do in Meghalaya" and 3 other pages |
| `/things-to-do-in-arunachal-pradesh/`, `/things-to-do-in-kaziranga/` | 1 page each |
| **The other 12** | **Nowhere**: only Google, the sitemap and site search |

The 12 linked from nowhere: the Meghalaya, Assam, Arunachal, Guwahati, Kaziranga,
Majuli, Tawang and Northeast tourism guides, `/places-to-visit-in-northeast/`,
`/things-to-do-in-majuli/`, `/things-to-do-in-northeast/` and
`/things-to-do-in-tawang/`. The home page guide sections (13.3) fix this.

### 5.3 How they differ from the package lists

**a) The cards are simpler.** All 118 groups are normal rails; there are no
long-description "package" cards. The copied cards hold only a title, one photo, a
duration and a bare price ("33,000"), so linking them to tours changes very little.

**b) Many card groups repeat across pages.**
- "Travel Guides": the same 4 cards on 14 pages (`/places-to-visit-in-shillong/`,
  `/things-to-do-in-shillong/`, `/guwahati-to-shillong/`, `/shillong-tourism/`).
- "Explore our Tour Packages": the same 6 cards on 10 pages.
- Tour groups too: the same 10 day tours appear on 7 guides.

**c) Some guides show tours from another region.** The Arunachal, Tawang and Assam
guides show Meghalaya tours (for example "Scuba Diving in Meghalaya" under "Arunachal
Pradesh Tourism Day Tours"). This is how the old site was.

**d) 10 of the 20 have no H1.** The old site put the title in a paragraph
("Arunachal Pradesh Tourism"): the Arunachal, Cherrapunji, Guwahati, Kaziranga,
Majuli, Northeast and Tawang tourism guides, `/places-to-visit-in-northeast/`,
`/things-to-do-in-mawsynram/` and `/things-to-do-in-northeast/`. Today the hero uses
the first heading instead (on some that is "Guwahati Overview" or "Tawang Overview"),
and the title paragraph still shows at the top of the body.

### 5.4 How they are stored and edited

Same `pages` table and content format as every other page (section 7): layout
`standard`, category `tourism`, `places_to_visit` or `things_to_do`. The body stays a
list of blocks, not fixed sections: the guides share a rough outline, but the order and
which sections appear differ from page to page.

```json
{
  "blocks": [
    { "type": "heading", "level": 1, "text": "Shillong Tourism" },
    { "type": "tours", "title": "Popular Shillong Tourism Packages", "layout": "rail", "slugs": ["…"] },
    { "type": "cards", "title": "Travel Guides",
      "items": [{ "title": "Places to visit in Shillong", "href": "/places-to-visit-in-shillong/", "image": "/media/…jpg" }] },
    { "type": "heading", "level": 3, "text": "Elephant Falls" },
    { "type": "p", "content": [{ "text": "…" }] },
    { "type": "image", "src": "/media/…jpg", "alt": "Elephant Falls" },
    { "type": "table", "head": [[{ "text": "Hotel" }, { "text": "Location" }, { "text": "Prices (tentative)" }]], "rows": [] },
    { "type": "faq", "items": [] }
  ]
}
```

Repeated groups ("Travel Guides", "Explore our Tour Packages") are stored on each page,
as today (decision 10.6).

Editing: Admin → Pages, filtered to a guide category (section 9). Guides use more block
kinds: H3 headings for attractions, photos, hotel and weather tables, tip lists and the
FAQ. Tour rails get the tour picker; "Travel Guides" and "Explore" groups get the link
card editor (title, link, photo).

Unpublishing `/shillong-tourism/` affects the 34 pages that link to it, so the
"warn before unpublishing a linked page" check (decision 10.3) matters most here.

---

## 6. The basic pages (`default`) in detail

`default` is not one kind of page: it holds 5 kinds that only share a plain layout.

### 6.1 Places to visit (12) and things to do (7)

These are treated exactly like the short travel guides (section 5): same categories
(`places_to_visit`, `things_to_do`), same editor, same home page sections, same H1 fix.

**What a visitor sees:**
- An opening H2 ("Shillong Tourist Places", "Things to Do in Dawki"), intro, then a
  "Popular X Packages" tour rail.
- Numbered attractions or activities ("1. Laitlum Canyons"): heading, photo, text.
  Many have their own small tour group of 1–4 tours ("Laitlum Canyons Tours &
  Activities"). `/places-to-visit-in-shillong/` has 13 card groups,
  `/things-to-do-in-meghalaya/` has 17.
- Honeymoon and day-tour rails, the "Travel Guides" cards, an FAQ (5–24 questions).

**Linked from:**

| Page | Linked from |
|---|---|
| `/places-to-visit-in-shillong/` | 37 pages (Travel Guides cards) and the home page |
| `/things-to-do-in-shillong/` | 32 pages and the home page |
| Places to visit in Meghalaya, Cherrapunji, Dawki, Jowai, Mawsynram | Home "Suggested Tourism" and 5–6 pages each |
| Things to do in Meghalaya, Cherrapunji, Dawki, Jowai | Home "Suggested Things to do in Meghalaya" |
| `/places-to-visit-in-guwahati/`, `/things-to-do-in-assam/` | 1–2 pages |
| **Nowhere (6)** | Places to visit in Arunachal, Assam, Kaziranga, Majuli, Tawang; things to do in Guwahati |

The home page guide sections (13.3) give all 6 a link.

**No H1 on 16 of them:** all 12 places-to-visit pages and things to do in Assam, Dawki,
Meghalaya, Shillong. Their first heading is an H2, which the hero shows today. The
import turns it into the H1 (decision 10.4).

**Old years in SEO titles** ("Places to visit in Guwahati, 2023", "…Assam, 2025"):
not changed in the move; the admin can update them in the SEO section.

### 6.2 Route guide: `/guwahati-to-shillong/` (1)

A long travel guide (distance, routes, stops): 55 headings, 20 photos, 2 tables, 6 card
groups, 12 FAQs. Linked from 35 pages (Travel Guides cards). Category `route_guide`;
stored and edited like a guide.

### 6.3 Company and legal (4): fixed pages

| Page | Today | Linked from |
|---|---|---|
| `/about-us/` | H1 "Trusted Local Taxi Services Across Meghalaya", "Our Journey" timeline (years as paragraphs), 6 photos | Footer |
| `/contact-us/` | Name, phone, email and address typed as paragraphs; no hero photo, no form | Footer |
| `/privacy-policy/` | 37 paragraphs, 21 headings, 8 lists; **no H1** (opens with "Last updated: Mar 20, 2025"); no hero photo | Footer |
| `/terms-and-conditions/` | H1, 83 paragraphs, 30 lists; no hero photo | Footer |

**Plan:**
- Their own admin area, **Admin → Company & legal**, listing just these 4 pages.
- They are **fixed** (`locked`): the footer links to them, so they can't be deleted,
  unpublished or moved to another address. Only their content and SEO are edited.
- **Contact Us:** the phone, email and address are not stored on the page. They come
  from the site settings (`business.ts` today, the database later, 13.3), so they always
  match the Google listing. The admin edits only the intro text.
- **Privacy Policy and Terms:** the "last updated" date becomes its own field, shown
  under the title. Privacy Policy gets the H1 "Privacy Policy".
- **Editor:** they are mostly long text (headings, paragraphs, lists). In this move they
  use the block editor; once the Blog's Word-style editor exists (13.2) they switch to it
  (decision 10.10).
- **Header highlight:** today they highlight "Tours"; after the move they highlight
  nothing (decision 10.9).

### 6.4 Blog (2): moves with the Blog feature, not here

- `/blog/`: H1 "Blog", three paragraphs saying posts are coming, 5 links to tours,
  packages and a cab page. **It does not link to its one post.**
- `/blog/shillong-trip-a-complete-guide-before-you-go/`: 108 paragraphs, 28 headings,
  9 photos. Its first paragraph is the old site's date line, copied badly:
  "08-Oct-202607-Oct-2026 by Kajaawa", linking to an old WordPress address
  (`/author/kajaawa/`). The RSS feed at `/feed/` lists it without a date.
- Neither is linked from anywhere.

They keep reading their JSON (`src/content/pages.ts`) until the Blog feature replaces
them (13.2).

---

## 7. How the pages are stored in the database

### 7.1 One table for all 77 pages

```prisma
/// Only `published` pages are shown on the website. New ones start as drafts.
enum PageStatus {
  published
  draft
}

/// How a page looks.
enum PageLayout {
  standard   // hero, breadcrumb, blocks; "Tours" highlighted (nothing for company/legal)
  taxi       // booking box in the hero; "Cabs" highlighted
}

/// What kind of page it is: the admin filters by it, the home page lists the guide kinds.
enum PageCategory {
  package_list     // /…-tour-packages/, /…-honeymoon-packages/, /camping-in-…/
  tourism          // /…-tourism/
  places_to_visit  // /places-to-visit-in-…/
  things_to_do     // /things-to-do-in-…/
  route_guide      // /guwahati-to-shillong/
  taxi             // the 4 taxi landing pages
  places           // /places/, /places/<slug>/
  company          // /about-us/, /contact-us/
  legal            // /privacy-policy/, /terms-and-conditions/
}

/// A page copied from the old site, at its own address (e.g. /meghalaya-tour-packages/).
model Page {
  id            String       @id @default(uuid(7)) @db.Uuid
  /// The full address with slashes, e.g. "/meghalaya-tour-packages/" or "/places/<slug>/".
  /// Changing it adds a redirect from the old address.
  path          String       @unique @db.VarChar(160)
  layout        PageLayout   @default(standard)
  category      PageCategory
  status        PageStatus   @default(draft)
  /// Fixed pages (company and legal): can't be deleted, unpublished or moved.
  locked        Boolean      @default(false)
  /// { seo, title, hero, blocks, lastUpdated? } as `pageSchema` (zod, src/content/pages/schema.ts)
  /// describes it. Zod checks it on every save, in the import script, and again on every read.
  content       Json
  /// Copy of content.title (the H1), set on every save, so the admin list can search and sort it.
  title         String
  /// Position inside its category (home page sections, admin list), smallest first.
  sortOrder     Int          @default(0) @map("sort_order")
  updatedById   String?      @map("updated_by_id") @db.Uuid
  updatedByName String?      @map("updated_by_name") @db.VarChar(80)
  createdAt     DateTime     @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt     DateTime     @updatedAt @map("updated_at") @db.Timestamptz(3)

  // Home page sections and admin filters: published pages of one category, in order.
  @@index([status, category, sortOrder])
  @@index([createdAt(sort: Desc)])
  @@map("pages")
}
```

- **One table:** all 77 pages have the same shape (SEO, hero, blocks). The same editor
  works for all of them.
- **`path`, not `slug`:** these pages live at the top level (`/shillong-tourism/`) and
  under `/places/`, so the full address is the key.
- **`layout` and `category` are separate:** `layout` decides how the page looks (only
  taxi pages differ), `category` says what kind of page it is.

### 7.2 What goes in `content`

```json
{
  "seo": {
    "title": "20 Best Meghalaya Tour Packages- 2026 | Kajaawa",
    "description": "Book our Meghalaya Tour Packages this summer…",
    "robots": "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"
  },
  "title": "Meghalaya Tour Packages",
  "hero": { "src": "/media/pages/Seven-Sisters-Fall-5-kaga.jpg", "alt": "" },
  "blocks": [
    { "type": "p", "content": [{ "text": "Set out on a memorable expedition…" },
                               { "text": "Mesmerizing Meghalaya Tour", "href": "/tours/mesmerizing-meghalaya-tour/" }] },
    { "type": "tours", "layout": "package", "place": "Meghalaya",
      "slugs": ["meghalaya-tour-package-with-dawki", "shillong-tour-package-from-guwahati"] },
    { "type": "tours", "title": "Meghalaya Honeymoon Packages", "layout": "rail",
      "slugs": ["romantic-meghalaya-tour"] },
    { "type": "cards", "title": "Explore More Packages",
      "items": [{ "title": "Shillong Tour Packages", "href": "/shillong-tour-packages/",
                  "image": "/media/…jpg" }] },
    { "type": "faq", "items": [{ "question": "…", "answer": [{ "text": "…" }] }] }
  ]
}
```

- `title` is the page's main title (the H1 in the hero and the breadcrumb). It has its own
  box in the editor, the same as cab pages (decision 10.13); it is not a block, so it
  can't be deleted by mistake or doubled.
- `canonical` is not stored: it is always the page's own `path`.
- `lastUpdated` (a date) is used only by the legal pages.
- The heading right before a card group becomes that group's `title`
  (284 of the 312 card groups have one today).

### 7.3 Block types

| Block | Fields | Notes |
|---|---|---|
| `heading` | level 2–4, text | The H1 is the page's `title` field, not a block |
| `p` | inline runs: text, bold, link | Same as cab pages |
| `list` | ordered, items of inline runs | Same as cab pages |
| `table` | caption, head, rows of cells (text, link, image, col/row span) | Same as today's page tables |
| `image` | src, alt, caption | |
| `faq` | question, answer | Also builds the FAQ structured data |
| `button` | label, href | |
| **`tours`** | title (optional), layout (`rail` or `package`), place (package only), slugs (max 24) | **Linked tour cards**. `package` cards show the tour's `route`, `summary` and `includes` (4.5) |
| `cards` | title, items: title, href, image, short lines | Only for cards that point to other pages |
| `vehicles` | title, items: name, price, lines | Taxi pages only (the 2 vehicle card groups) |

The schema reuses the cab page schema's pieces (`inlineRun`, table cell, `tours` block)
so a block means the same thing everywhere.

### 7.4 Rules checked on every save (zod)

- `path` matches `^/([a-z0-9-]+/)+$`, is not taken by another page, and does not clash
  with this app's own routes (`/tours/`, `/cars/`, `/destinations/`, `/blog/`,
  `/desk-7q4m9/` …).
- `title` is not empty; no level-1 heading inside the blocks.
- SEO title and description are not empty and within length limits.
- A page in a guide category (`tourism`, `places_to_visit`, `things_to_do`) has a hero
  photo (the home page card needs it).
- Layout `taxi` only with category `taxi`.
- A `locked` page stays published and keeps its path and category.
- Every slug in a `tours` block is a tour that exists (published or draft; drafts are
  hidden on the website).
- Internal links start with `/` and end with `/`; external links are `https://`.

---

## 8. How the pages work after the move

```
Visitor opens /meghalaya-tour-packages/
  → src/proxy.ts
      top-level address → isLiveSlug("pages", path)
      (asks /api/content/live-slugs/, kept in memory for 15 s, the same way as tours and cab pages)
      published → serve it      draft or unknown → 404 (or redirect, if one is set)
  → src/app/[page]/page.tsx
      generateStaticParams() lists the published pages from the database
  → getPage(path)             features/pages/server/pages.service.ts
      cached ("use cache", cacheTag "pages"), zod-checked on read
  → pageMetadata()            SEO from content.seo, canonical = path
  → PageView                  the same layout as today (taxi layout for the 4 taxi pages)
      `tours` blocks → getTourCards(slugs): published tours only, in the stored order;
      an empty group is hidden
      Contact Us → phone, email and address from the site settings
  → page rendered
```

When the admin saves: `revalidateTag("pages")` clears the cache, so the next visit
shows the change.

---

## 9. How the admin edits and publishes

### 9.1 The screens

**Admin → Pages** (new sidebar entry, `desk-7q4m9/pages/`): the 73 non-fixed pages.

- List with filters for category (Package lists, Tourism, Places to visit, Things to do,
  Route guide, Taxi, Places) and status (Published, Draft); search by title or address;
  who edited last and when.
- **Add page** button.

**Admin → Company & legal** (new sidebar entry, `desk-7q4m9/company-pages/`): the 4
fixed pages, each opening the same editor without the address, category and status
controls.

**Edit page** (`desk-7q4m9/pages/<id>/`), in sections:

1. **Address:** the path. Shown read-only once published, with a "Change address"
   action that also creates a redirect from the old one (in the existing Redirects
   table). Hidden for fixed pages.
2. **Category and layout:** what kind of page it is, and standard or taxi layout.
   Hidden for fixed pages.
3. **SEO:** title, description (with character counters), robots.
4. **Hero:** photo path and alt text. Until image uploads exist (13.1) it is a path
   under `/media/`.
5. **Content:** the shared block editor (`admin-shell/components/block-editor.tsx`) with
   the page block kinds from 7.3. The `tours` block gets a **tour picker**: search tours
   by name, add, drag to reorder, remove; draft tours are marked "hidden on the site".
   Legal pages also show a "Last updated" date; Contact Us shows a note that phone, email
   and address come from the site settings.
6. **Save / Publish / Unpublish** buttons (only Save for fixed pages), and "View on site"
   for published pages.

### 9.2 What happens on each action

| Action | Result |
|---|---|
| **Save** | Zod check → errors shown on the field → saved → audit log entry → cache cleared → live within seconds |
| **Publish** | Status `published`: page reachable, in the sitemap and search within ~15 s (and, after the home move, in its home section) |
| **Unpublish** | Status `draft`: 404 within ~15 s, out of the sitemap, search and home section; nothing is deleted. Not possible on fixed pages |
| **Add page** | Starts as a draft with an empty H1 and SEO; published when ready |
| **Change address** | Saves the new path and adds a 301 redirect from the old one. Not possible on fixed pages |

### 9.3 Who can do it

New permission section `pages` (View, Edit) in `src/server/auth/permissions.ts`,
covering both Pages and Company & legal. Admins always can; staff only if ticked. Every
save, publish and unpublish is written to the audit log with who did it.

---

## 10. Decisions

### Made

- **Tour cards are linked to the tours** (7 Dec 2026, section 4.4).
- **Guides get a category** and the home page lists them by category, after client
  approval (section 13.3).
- **Places to visit and things to do are guides** like the travel guides, whatever
  their old template (section 6.1).
- **Two layouts only** (`standard`, `taxi`); the kind of page is the category (3.6).
- **Company and legal are fixed pages** in their own admin area (6.3).
- **The blog becomes its own feature** with a Word-style editor, after image uploads
  (13.1, 13.2).

### Made for phase 1 (7 Dec 2026)

- **10.1** **"Package" card groups: keep the big cards.** The route and short description move
   onto each tour (new card fields `route` and `summary`, two new boxes in the tour
   editor); the place label is stored once on the page's `tours` block. 6 wrong place
   labels are fixed in the import; `/assam-honeymoon-packages/` keeps "Meghalaya" for
   now (section 4.5).
- **10.3** **Links to an unpublished page are hidden, with a warning first.** Cards and link-list
   items that point to an unpublished page are left out (like tour cards). Before
   unpublishing, the admin sees how many pages link to it ("12 pages link to this page.
   Unpublish anyway?"). Until the home page moves (13.3), its links are fixed text and
   can't be hidden, so the warning also says when the home page links to it. While the
   move is in phases, the check covers pages in the database and pages still in JSON.
- **10.6** **Repeated card groups: each page keeps its own copy** (5.3 b). Shared card sets can be
   added later without redoing anything.
- **10.7** **Tours from another region: imported as they are.** Which tours a page sells is the
   client's call; the admin fixes them with the tour picker (5.3 c). Example:
   `/assam-honeymoon-packages/` lists mostly Meghalaya-only tours.
- **10.13** **The main title (H1) has its own box** (`content.title`), the same as cab pages, not
  a level-1 heading block (7.2).
- **10.14** **The heading on a tour list is optional:** none of the 27 package groups has one.
- **10.15** **Each phase is complete:** database, website and admin screens for its pages, so no
  page is ever left without a way to edit it (11.0).
- **10.16** **Phase 1 is built in two parts, not all at once:** 1A (database and website),
  then 1B (admin for pages), with a review stop after each (11.0). Between 1A and 1B the
  27 pages are edited in their JSON and re-imported; fine while the site isn't live.

### Made for phase 2 (7 Dec 2026)

- **10.17** **Phase 2 moves all the guides, by kind, not by old template: 40 pages.** The 13
  tourism guides, the 13 places-to-visit pages, the 13 things-to-do pages and the route
  guide `/guwahati-to-shillong/`. Moving only the 20 `multi-template` pages isn't possible:
  "places to visit" and "things to do" pages are split across `multi-template` and
  `default`, and the move works one category at a time (11.0). The route guide is built
  like the guides, so it comes along at almost no extra cost; 35 pages link to it.
- **10.4** **Missing H1 on the guides (25 pages): option A.** Checked against the JSON: 25 of
  the 39 guides have no H1 (not 26 as first counted: `/cherrapunji-tourism/` has one).
  - **9 pages with a title paragraph** (the old site's title, written as a paragraph):
    that paragraph becomes the page's `title` and leaves the blocks. The hero then shows
    the real title, and the heading it shows today stays as the first section heading.
    Example: `/guwahati-tourism/` shows "Guwahati Tourism" (today "Guwahati Overview").
    The 9: Arunachal Pradesh, Guwahati, Kaziranga, Majuli, Northeast and Tawang tourism,
    `/places-to-visit-in-northeast/`, `/things-to-do-in-mawsynram/`,
    `/things-to-do-in-northeast/`.
  - **16 pages without one** (12 places-to-visit, things to do in Assam, Dawki, Meghalaya,
    Shillong): their first heading ("Shillong Tourist Places") becomes the `title`, as the
    hero shows it today. These pages look the same as now.
  - Privacy Policy is still open (it moves with company and legal).
- **10.18** **Phase 2 is built in two parts, like phase 1:** 2A (database and website), then
  2B (admin additions), with a review stop after each (11.0).
- Already decided, and they apply to the guides too: tour cards linked to the tours (4.4),
  tours from another region imported as they are (10.7), repeated card groups copied on
  each page (10.6), old years in SEO titles left for the admin to change.

### Made after phase 2 (7 Dec 2026)

- **10.8** **Home page guide sections: approved by the client, built early.** The three
  sections (Suggested Tourism, Places to Visit, Things to Do) read the guides from the
  database now, ahead of the home page move (13.3). Their titles stay fixed in the code
  until then.

### Made for phase 3 (7 Dec 2026)

- **10.19** **Phase 3 is company and legal: 4 pages.** `/about-us/`, `/contact-us/`,
  `/privacy-policy/`, `/terms-and-conditions/`. Of the 26 `default` pages, 20 moved in
  phase 2 and the 2 blog pages move with the Blog feature (13.2).
- **10.4 (Privacy Policy)** **Its title is "Privacy Policy".** It has no H1 today: its first
  line is "Last updated: Mar 20, 2025", which goes into the date field (10.20).
- **10.5** **Contact details come from the site's business details,** not typed text on the
  page (6.3), so they can never disagree with the Google listing (`business.ts`) or the top
  bar. Visible change: the phone reads "+91-6033114867" instead of "6033114867".
- **10.9** **Company and legal pages highlight nothing in the header menu** (today "Tours").
- **10.10** **They use the block editor now,** and switch to the Word-style editor when the
  Blog is built (13.2).
- **10.20** **"Last updated" on the legal pages is set by hand,** in its own date box, and
  shown under the title. A small fix (a typo) doesn't count as a policy update, so it
  doesn't change on every save.

### Made for phase 4 (7 Dec 2026)

- **10.22 (T1)** **Taxi page prices move as they are** (typed text). They don't match the
  booking box on the same page (for example Shillong, 4 hours / 40 km, hatchback: page ₹1,980,
  booking box ₹1,350; extra km ₹22 against ₹11; Guwahati to Shillong ₹2,180 against ₹2,200).
  The client is told. Linking the page prices to the booking fares waits until the cab
  booking fares move to the database.
- **10.23 (T2)** **The 4 taxi pages are fixed** (`locked`): the header and footer link to them
  on every page, in text that can't be hidden. They can be edited, but not unpublished or
  moved. Unlike company and legal, they stay in Admin → Pages (marked "Fixed"); new taxi
  pages can still be added.
- **10.24 (T3)** **The Sightseeing taxi FAQ becomes a real FAQ block** (accordion and Google FAQ
  data). The wording stays; the numbers "1." to "11." go, and an answer's extra paragraphs
  (question 1's shared-taxi prices, question 4's inclusions) run on inside the answer.
- **10.25 (T4)** **Links to unpublished cab pages are hidden too.** The rule in 10.3 also covers
  `/cars/…` pages, and unpublishing a cab page shows the same "N pages link to this page"
  warning.
- **10.26 (T5)** **"₹ Get Instant Fare"** on `/shillong-taxi/` jumps to the booking box (it was
  plain text). **`/shillong-airport-taxi/`** stays without a hero photo; one can be added
  later in the admin.

### Made for image uploads and the gallery (7 Dec 2026)

- **10.11** **Image storage: Cloudinary** (not a server folder or Cloudflare R2, as first
  suggested). The owner creates the account (free plan to start) and puts its 3 keys in
  `.env.local` (13.1).
- **10.27** **The 310 existing photos** (`public/media/`; 313 files with the 3 video files) **are listed in the gallery but
  stay where they are,** marked "Old site photo": they can be picked, not deleted, and no page
  changes. New uploads go to Cloudinary. Moving them to Cloudinary can be done later, at launch.
- **10.28** **Every staff member can open the gallery, pick photos and upload,** with no tick
  needed (uploading from any form just works). Editing a photo's name or description and
  deleting need the new **Gallery → Edit** permission; admins always have it.
- **10.29** **A photo in use can't be deleted.** The gallery says where it is used, with links
  ("Used in 3 places: Kongthong experience (cover), …"). An unused photo still asks "Delete this
  photo for good?": it is removed from Cloudinary too.
- **10.30** **Upload limits:** JPG, PNG, WebP; iPhone HEIC turned into JPG; no GIF, no SVG (it can
  carry code). At most 10 MB a photo (the Cloudinary free plan's limit too), shrunk on upload to
  at most 2560 px on the longest side, up to 20 photos at once. A file that breaks a rule is named
  with the reason, and the others still upload.
- **10.31** **Photos only:** no video uploads for now. The one video (the Meghalaya destination's
  background film) stays a typed path.
- **10.32** **Smaller points:** each photo has a default description that fills in when it is
  picked and can be changed on that page; search by file name and description, filters for
  unused and old-site photos, no folders for now; each photo shows who uploaded it and when.

### Made for the Blog (8 Dec 2026)

- **10.33** **The author is a name typed by hand** (e.g. "Kajaawa Team"), not linked to a staff
  account.
- **10.34** **No categories or tags for now.** They can be added later without changing posts.
- **10.2** **Draft preview: included, for blog posts.** A "Preview" link on a draft, visible only
  to logged-in staff; visitors and search engines never see a draft.
- **10.12** **"Blog" goes in the header menu now** (Home / Tours / Cabs / Blog). If the client
  disagrees it is taken out again.
- **10.35** **Company & legal switch to the Word-style editor as Part C** of the Blog (10.10).

### Made for the home page and site settings (8 Dec 2026)

- **10.36** **The home page keeps its fixed order** (hero, intro, tour rows, Adventure Day Tours,
  page cards and guide sections, Our Cab Services); it is not a free page builder. Inside
  each part staff can rename a row, choose and reorder its tours or pages, and add or
  delete rows. (Tour cards already show each tour's own title, photo and price.)
- **10.37** **Contact details are edited in one place, by admins only:** Site settings → Contact
  details (business name, phone, WhatsApp number, email, address). The top bar, the floating
  buttons, Contact Us, the footer, the booking box and Google's business data all read it.
  The screen warns that it must match the Google Business listing. Phone numbers written
  inside page text stay as written.
- **10.38** **Header menu and the footer's two link groups stay fixed in code** (they are tied
  to the site's sections and to the 8 fixed pages, and the menu is fitted to phone width).
  **Social links and the copyright line are editable** in Site settings. Before building,
  check that a change to anything in the shared header, footer or top bar shows on every
  page without the errors met with destinations; if not, say so before going another way.
- **10.39** **Page cards on the home page keep their own short title and photo** ("Explore our Tour
  Packages", "Our Camping Tours", "Our Honeymoon Listings", "Explore our Arunachal Tour
  Packages"). Staff choose the page; the card's title and photo start filled from the page
  and can be changed. A card whose page is unpublished is hidden.
- **10.40** **Top of the home page:** the headline is editable as 4 short lines (about 18
  letters each; each line keeps its own look and animation); the 3 hero photos, the 2 intro
  photos (gallery or upload, with descriptions) and the intro text are editable. The
  background film stays a fixed file (10.31).
- **10.41** **A new "Home page" permission section** (View / Edit) covers the home page screen and
  the /tours/ page's heading, intro and search text. Site settings (10.37, 10.38) stay
  admin-only.
- **10.42** **Smaller points:** "Our Cab Services" links are editable (pick cab pages, change the
  link text; unpublished ones hidden). The 3 guide sections' titles are editable; their cards
  stay automatic. The home page's search title and description are editable. The home
  enquiry form stays fixed (labels are tied to its checks and shared with other pages).
  `/tours/`: heading and search text editable; "Load More" and 9 per load stay fixed (the
  old `/tours/page/2/`…`/10/` addresses depend on them). The default share photo is in Site
  settings (admins). Short card titles (10.21) stay open.

### Still open

- **10.21** **Short card titles on the home page:** the guide cards show each guide's main
   title, some long ("Meghalaya Tourism: An Ideal Travel Guide"). Option: a separate short
   card title per guide. Not decided.

---

## 11. Steps to build it

Same order as cab pages. Each step ends with type check, lint and a test.

### 11.0 Phases

The steps below run once per phase, each for one group of pages:

| Phase | Pages | Count | State |
|---|---|---|---|
| **1** | Tour package lists (`package_list`) | 27 | Done, 7 Dec 2026 |
| **2** | Guides: tourism, places to visit, things to do (`tourism`, `places_to_visit`, `things_to_do`) and the route guide (`route_guide`) | 40 | Done, 7 Dec 2026 |
| **3** | Company and legal (`company`, `legal`) | 4 | Done, 7 Dec 2026 |
| **4** | Taxi landing pages (`taxi`) | 4 | Built, 7 Dec 2026 (4B not yet checked in the browser) |
| 5 and later | Places (2) | 2 | On hold (7 Dec 2026): image uploads first |

**Built once, in phase 1:** the full `Page` model with every category in the enum, the
zod `pageSchema` with every block kind, the page service, the page view, the
Admin → Pages screen and the `pages` permission. Later phases only import their pages
and add what is special to them (vehicle cards, fixed pages, contact details…).

**While the move is in phases, pages come from two places.** Pages already moved are read
from the database; the rest keep reading their JSON exactly as today. `[page]/page.tsx`,
`proxy.ts`, `served-paths.ts`, the sitemap and search check the database first and fall
back to the JSON. A page is never in both: the import marks which categories have moved,
and the JSON reader skips them.

**Phase 1 is built in two parts (decision 10.16),** each ending with a test and a stop
for review before the next.

#### Phase 1A: database and website (steps 1–3)

Built:
- the `pages` table and migration; the zod `pageSchema` with every block kind;
- the import (`--only pages`, package lists only): links the tour cards, fixes the 6
  place labels (4.5), moves the H1 into `title`;
- tour card fields `route` and `summary`, filled by the import for the 68 tours, and two
  boxes for them in the existing tour editor;
- the page service and page view: the 27 pages read from the database; `package` and
  `rail` tour blocks drawn from the tours; cards linking to an unpublished page hidden
  (decision 10.3, without the admin warning yet);
- `proxy.ts`, `served-paths.ts`, live slugs, sitemap and search: database first, JSON for
  the other 50 pages.

Not yet: any Pages admin screen or page API. Until 1B, a package page is changed by
editing its JSON and running the import again.

Done when:
- the import fills 27 rows in the test database, and running it twice changes nothing;
- all 27 addresses open and look the same apart from the agreed changes (linked tour
  cards, fixed place labels);
- changing a tour's price in the admin shows on the package pages within seconds;
- the other 50 pages and the 2 blog pages work exactly as before;
- type check, lint and `npm run build` pass.

#### Phase 1B: admin for pages (steps 4–5)

Built:
- the `pages` permission (View, Edit) and the audit entries (`page.created`,
  `page.saved`, `page.published`, `page.unpublished`, `page.address_changed`);
- the admin service and API (`src/app/api/desk-7q4m9/pages/`): list, get, add, save,
  publish, unpublish, change address (with a 301 redirect), the tour options for the
  picker, and the "pages link to this page" count. Tested in Postman first;
- the screens: Admin → Pages list (search, status filter, Add page), the edit page
  (address, SEO, hero, title, content blocks, tour picker with drag to reorder), the
  unpublish warning (decision 10.3, including the home page note), the dashboard count.

Done when:
- every action works through the API with the right 401/403/422, then in the browser;
- staff without `pages` get 403; the audit log shows each change;
- an unpublished page returns 404 and its cards disappear from other pages; a changed
  address redirects with 301;
- type check, lint and `npm run build` pass.

#### Phase 1: what was built, and notes for the next phases

Built as above, plus:
- the import takes the big cards' route and short description into the **tours** import
  (it reads them from the package pages' JSON), so run tours before pages:
  `npm run content:import -- --only tours --only pages`;
- moving a page back to an address it left earlier works (that address's redirect is
  removed); a redirect to an address made in the admin stays on this site;
- audit entries are named like the other sections: `page.create`, `page.update` (a
  status change shows as publish / unpublish), `page.address_change`.

Visible change found in testing: the green "includes" tags on the big cards now come from
the tour, and for 42 of the 68 tours they differ from the old page cards (most lose
"Sightseeing" or "Activities"); fixed per tour in its Card section.

Known limits, still open:
- a link typed into page text that points to an address made in the admin goes to the
  old WordPress site (the link code only knows the addresses in the JSON files);
- the edit screen scrolls sideways in a narrow window (the shared block editor; cab pages
  do the same);
- staff without the `pages` permission were not tested (no such login); the check is the
  same as for cab pages.

#### Phase 2A: database and website (the 40 guide pages)

The data, checked against the JSON (39 guides; the route guide is the same shape):
- 252 card groups, every one a row of small cards with an h2 heading above it (it becomes
  the group's title); no big package cards, no vehicle cards;
- 1,646 tour cards (they become linked `tours` blocks) and 268 cards that link to other
  pages (guides and package lists; they stay `cards`);
- headings are h1 (14 pages), h2 and h3 only; every guide has a hero photo (needed later
  for its home page card).

Built:
- `MOVED_PAGE_CATEGORIES` gets `tourism`, `places_to_visit`, `things_to_do` and
  `route_guide`: those pages are read from the database, and the JSON reader skips them;
- the import fixes the 25 missing titles (decision 10.4, option A): a title paragraph
  becomes `title` on the 9 pages that have one, the first heading on the other 16; it
  stops if a page fits neither rule;
- `sortOrder` in each category: Meghalaya first, then Shillong, then the old site's order
  (already in the import).

Not changed: the page view, proxy, sitemap and search already handle any moved category.

Done when:
- the import fills 40 more rows (67 in all), and running it twice changes nothing;
- all 40 addresses open and match their JSON apart from the agreed changes (linked tour
  cards, the 25 titles), checked page by page like the package lists;
- `listPageCards()` returns 13 pages for each guide category, Meghalaya and Shillong first;
- the 27 package lists, the 10 pages still in JSON and the 2 blog pages work as before; sitemap
  and search list each page once;
- type check, lint and `npm run build` pass.

What visitors notice: the guides' tour cards show the tour's own photo, title, duration
and price wording ("Starting From: 33,000 per person" instead of "33,000"), and 9 guides
show their real title in the hero. Nothing else changes; the home page keeps its links
until it moves (13.3).

#### Phase 2B: admin additions

Built:
- the Pages list gets a filter by kind (it grows from 27 to 67 pages);
- "Add page" offers a choice of kind among the moved ones: Package list, Tourism guide,
  Places to visit, Things to do, Route guide;
- the browser test on a guide: edit it, the tour picker on its many small groups, the
  page cards, and the unpublish warning on a much-linked guide (`/shillong-tourism/`,
  34 pages link to it; cancelled, not done).

Done when:
- the kind filter and Add page work in the browser, and a new guide gets the hero photo
  check;
- type check, lint and `npm run build` pass.

#### Phase 2: what was built, and notes

Built as above. Found on the way:
- on 6 guides the old site listed the same tour twice in one row of cards; the import keeps
  each tour once (9 repeats in all);
- Kaziranga tourism and the two Northeast guides have a section heading with the same
  words as their title, now that the title paragraph is the title; the admin can remove it;
- the home page's guide sections were built early, after the client agreed (10.8, 13.3).

#### Phase 3A: database and website (the 4 company and legal pages)

The data, checked against the JSON:
- About Us: H1, 19 headings, 21 paragraphs, 6 photos, a timeline (years as paragraphs),
  a hero photo, and an empty paragraph at the end;
- Contact Us: H1, one intro line, then name, phone, email and address typed as paragraphs;
  no hero photo;
- Privacy Policy: no H1 (first line "Last updated: Mar 20, 2025"), headings h2 to h4,
  37 paragraphs, 8 lists; no hero photo;
- Terms and Conditions: H1, second line "Last updated March 20, 2025", 83 paragraphs,
  30 lists; no hero photo;
- no card groups; the only links are to WhatsApp, `/` and `/privacy-policy/`.

Built:
- `MOVED_PAGE_CATEGORIES` gets `company` and `legal`; the import marks the 4 pages fixed
  (`locked`);
- the import takes the "Last updated …" line into `lastUpdated` (2025-03-20) on both legal
  pages, gives Privacy Policy the title "Privacy Policy" (10.4), leaves the typed name,
  phone, email and address out of Contact Us (10.5), and drops About Us's empty paragraph;
- the page view: the "Last updated" date under the title on the legal pages (10.20);
  Contact Us shows the business's name, phone, email and address from `business.ts` and
  the site's email (10.5); company and legal pages highlight nothing in the header (10.9).

Done when:
- the import fills 4 more rows (71 in all), and running it twice changes nothing;
- the 4 addresses match their JSON apart from the agreed changes (Privacy Policy's title,
  the date under the title, the contact details' phone format, no header highlight);
- the footer links, sitemap and search still list each page once; the other 6 JSON pages,
  the 67 moved pages and the blog work as before;
- type check, lint and `npm run build` pass.

#### Phase 3B: admin for company and legal

Built:
- **Admin → Company & legal** in the sidebar (`desk-7q4m9/company-pages/`, decided in 6.3):
  the 4 fixed pages, each opening the page editor without the address, kind and
  Publish / Unpublish controls; the Pages list leaves them out;
- a "Last updated" date box on the legal pages (10.20);
- on Contact Us, a note that phone, email and address come from the site's business
  details;
- the same `pages` permission covers it (9.3).

Done when:
- the 4 pages can be edited and saved in the browser, and their changes show on the site;
- unpublishing or moving a fixed page is refused through the API;
- type check, lint and `npm run build` pass.

#### Phase 3: what was built, and notes

Built as above, plus:
- `FIXED_PAGE_CATEGORIES` (`company`, `legal`): no new page of these kinds can be added;
  the Pages list, its kind filter and the dashboard count leave them out;
- a fixed page opened under Pages (e.g. from the Activity log) goes to Company & legal;
- the shared editor frame got a `fixed` option: no status pill, no Publish / Unpublish;
- About Us lost an invisible WhatsApp link with no text at its end (an icon on the old
  site); the page already has a WhatsApp button;
- on Contact Us the phone and email are now links (tel:, mailto:).

#### Phase 4A: database and website (the 4 taxi pages)

The data, checked against the JSON:
- `/shillong-taxi/`: 34 headings, 7 fare tables, 4 vehicle cards, 10 FAQs, a "Get Instant Fare"
  line of plain text; `/shillong-airport-taxi/`: 51 headings, 4 vehicle cards, 17 FAQs, no hero
  photo; `/shillong-sightseeing-taxi/`: 26 headings, 8 fare tables, an FAQ written as
  paragraphs; `/guwahati-to-shillong-cabs/`: 31 headings, 4 tables, 1 row of 10 tour cards,
  10 FAQs;
- all 4 open with 4 badge paragraphs ("Clean & Maintained Cars"…) before the H1, then the booking
  box in the hero and "Cabs" highlighted in the header (the taxi layout, already built in phase 1);
- the 4 pages link to 11 different cab pages under `/cars/` (10 on `/shillong-taxi/`), in link lists; 5 attraction names on
  `/shillong-taxi/` are level-5 headings (pages go down to level 4).

Built:
- `taxi` joins `MOVED_PAGE_CATEGORIES`; `LOCKED_TAXI_PATHS` lists the 4 fixed addresses, and the
  import sets `locked` on them (10.23);
- the import: vehicle cards → `vehicles` blocks, the 10 tour cards → a linked `tours` row, the
  H1 → `title` (the badges stay as the first blocks), the 5 level-5 headings → level 4, the
  FAQ paragraphs → an `faq` block (10.24), and "Get Instant Fare" → a link to `#book` (10.26;
  `resolveSitePath` now leaves `#…` links alone);
- cab pages in the hidden-links list (`listHiddenPagePaths`, tagged with the cab pages cache)
  (10.25);
- the admin lists tell fixed company and legal pages from other pages by kind, not by `locked`,
  so the locked taxi pages stay in Pages.

Done when:
- the import fills 4 more rows (75 in all), and running it twice changes nothing;
- the 4 addresses match their JSON apart from the agreed changes (the FAQ accordion, the
  level-4 headings, the Get Instant Fare link); the booking box, the Google business details
  on the 3 Shillong pages and the FAQ data are unchanged;
- sitemap and search list each page once; the 2 JSON pages left, the 71 moved pages and the blog
  work as before;
- type check and lint pass.

#### Phase 4B: admin for the taxi pages

Built:
- a fixed taxi page opens in Pages without the status pill, Publish / Unpublish or Change
  address, with the address shown as "fixed: the header and footer link to it" (the editor's
  `fixed` follows `locked`; the company and legal screen follows the kind);
- the Pages list marks them "Fixed";
- "Taxi page" is a kind in the filter and in Add page; the editor's check gives a new taxi page
  the taxi layout, as the server does;
- the warning before unpublishing a cab page: `GET /api/desk-7q4m9/cab-pages/<id>/links/`
  (needs `cab_pages:view`) and one shared warning text for pages and cab pages
  (`unpublish-warning.ts`).

Done when (to be checked in the browser):
- the 4 pages open without publish controls; the list shows "Fixed"; Add page works with the
  Taxi page kind;
- unpublishing a cab page asks first and says how many pages link to it; its link then leaves
  the taxi pages;
- unpublishing or moving a taxi page is refused through the API;
- type check, lint and `npm run build` pass.

#### Phase 4: what was built, and notes

Built as above. Notes:
- the 4 pages keep their old order (`sortOrder` 10 to 40, alphabetical by key), not Shillong first;
- the cab page warning counts old-site pages and the home page only: destination cab cards and
  links between cab pages aren't counted, because the hidden-links rule only affects pages;
- not yet checked: the admin screens in the browser, the API refusal for the locked pages, the
  hidden cab links after unpublishing a cab page (the website refreshes within an hour), and
  `npm run build`.

### Step 1: model, schema, import
- `prisma/schema.prisma`: `Page`, `PageStatus`, `PageLayout`, `PageCategory`;
  migration `pages`.
- `src/content/pages/schema.ts`: zod `pageSchema` and the block types (7.3).
- `src/content/tours/schema.ts`: tour `card` gets `route` and `summary` (both optional,
  4.5); the tour editor gets the two boxes.
- `scripts/import-content.ts`: add `--only pages`. For each JSON page **except the 2
  blog pages**:
  - `layout`: `taxi` for `cab-template`, `standard` for the rest;
  - `category` from the address (3.6);
  - `locked` for the 4 company and legal pages;
  - `sortOrder`: Meghalaya first, then Shillong, then the rest in the old site's order;
  - `cards` groups whose cards all point to `/tours/<slug>/` → a `tours` block with
    the slugs in order (the import stops if a slug is not a known tour);
  - a heading right before a card group → that group's `title`;
  - "package" card groups → a `tours` block with layout `package` and the page's
    `place` label (fixed as in 4.5); each tour's `route` and `summary` are filled from
    the copied card (tours update only if the field is empty or differs, with the usual
    `--dry-run` report);
  - the level-1 heading → the page's `title` field, removed from the blocks;
  - vehicle card groups → `vehicles`; other card groups → `cards`;
  - missing H1 → the title paragraph or first heading becomes the H1; Privacy Policy
    gets "Privacy Policy" (if decision 10.4 is yes);
  - legal pages: the "Last updated …" paragraph → `lastUpdated`;
  - Contact Us: the typed name, phone, email and address paragraphs are dropped (if
    decision 10.5 is yes);
  - `canonical` dropped (always the path);
  - status `published`.
  - Same rules as the other importers: `--dry-run` shows what would change, an existing
    page is updated only if its content differs, pages in the database but not in the
    JSON are reported and left alone.
- **Done when:** `npm run content:import -- --only pages` fills 77 rows in the test
  database with the counts in 3.6, and running it twice changes nothing.

### Step 2: service and routes
- `src/features/pages/server/pages.service.ts`: `getPage(path)`, `listLivePagePaths()`,
  `listPageCards(category)` (published pages of one category, in order: title, path,
  hero photo; used later by the home page), cached with `cacheTag("pages")`.
- Switch `src/app/[page]/page.tsx`, `places/page.tsx`, `places/[slug]/page.tsx` to it.
  `blog/page.tsx`, `blog/[slug]/page.tsx` and `rss.ts` keep reading the JSON until the
  Blog feature (13.2).
- `legacy-page-view.tsx` → renders the new blocks by `layout`; `tours` blocks read the
  tours; Contact Us reads the site settings; legal pages show `lastUpdated`; company and
  legal highlight nothing in the header (if decision 10.9 is yes).
  `withoutUnpublishedTours()` is no longer needed.
- `legacy-metadata.ts` → reads the database page.
- **Done when:** all 77 addresses render from the database and look the same apart
  from the agreed changes (tour cards, H1s, contact details, header highlight).

### Step 3: everything else that read the JSON
- `src/content/served-paths.ts`: stop reading `pages/index.json` (keep the 2 blog paths
  until the Blog feature).
- `src/server/content/live-slugs.ts` and `/api/content/live-slugs/`: add kind `pages`.
- `src/proxy.ts`: top-level and `/places/<slug>/` addresses ask `isLiveSlug("pages", …)`.
- `src/app/sitemap.ts`: published pages from the database.
- `src/features/search/server/search-index.ts`: pages from the database.
- **Done when:** only the blog routes, `rss.ts` and the import script still read
  `src/content/pages.ts`.

### Step 4: permissions, audit, admin API
- `permissions.ts`: `pages` section.
- Audit: `page.created`, `page.saved`, `page.published`, `page.unpublished`,
  `page.address_changed` in `audit.types.ts` / `audit-format.ts`.
- Admin service: list (filter by category, status), get, create, save, set status,
  change address (with redirect), each checking the user and refusing status, address
  and category changes on locked pages.
- API: `src/app/api/desk-7q4m9/pages/` (`route.ts`, `[id]/route.ts`) and a tour options
  route for the picker (reuse `tourOptions`).
- **Done when:** every action works through the API (Postman) with the right
  401/403/422, and locked pages refuse unpublish and address changes.

### Step 5: admin screens
- `src/app/desk-7q4m9/(panel)/pages/`: list, `new/`, `[id]/`.
- `src/app/desk-7q4m9/(panel)/company-pages/`: the 4 fixed pages.
- Page editor with category and layout, the block kinds, the tour picker, vehicle and
  link cards, the legal "Last updated" date.
- Sidebar entries and a dashboard count (published / drafts).
- **Done when:** a page can be edited, published, unpublished and added in the browser,
  its category changed, and the 4 fixed pages edited.

### Step 6: full test
- Type check, lint, `npm run build`.
- All 77 addresses return 200 and match today's page, apart from the agreed changes.
- An unpublished page returns 404, a changed address redirects with 301, an unknown
  top-level address still behaves as today; `/blog/` and its post still work.
- Sitemap and search include the right pages.
- `listPageCards()` returns 13 pages for each guide category, Meghalaya and Shillong first.
- Staff without `pages` get 403; the audit log shows each change.

### Step 7: clean-up (on hold, like tours and cab pages)
After the client's database has been filled at launch and the Blog feature is built:
delete `src/content/pages/*.json`, `src/content/pages.ts` and
`scripts/sync-pages-snapshot.mjs`.

---

## 12. What this move does not change

- Page addresses, the page layout and the site design.
- The home page and its links to these pages (the home page moves later, 13.3).
- The blog pages (they move with the Blog feature, 13.2).
- Tours, cab pages, destinations and experiences.
- WordPress fallback for addresses this app does not serve.

---

## 13. After this move

Suggested order: **this move → image uploads → Blog → home and site settings → launch.**
The places pages (phase 5) are on hold until image uploads are done (decided 7 Dec 2026).

### 13.1 Image uploads and the gallery (Cloudinary)

Decided 7 Dec 2026 (decisions 10.11 and 10.27–10.32). **Part A built 8 Dec 2026** (the 310 old
photos are listed in the test database) and checked in the browser the same day. Not tried: an
iPhone HEIC file, and a login without Gallery → Edit. **Part B built 8 Dec 2026:** the two
buttons are on every photo field; upload, pick, save and show on the site were checked on a tour.

Needed by the Blog editor, and useful everywhere. Today every photo field in the admin is a
text box for a path such as `/media/tours/umiam-lake.jpg`, and the photos are files in the
project: 313 files, 57 MB in `public/media/` (310 photos and 3 video files: tours 174, pages 78, home 58, cabs 2, video 1).
Photo fields are in the tour, experience, destination, cab page and page editors (one shared
`ImageFields` component in `form-kit.tsx`, plus single "photo address" boxes such as hero,
card and share photos).

**What it does:**
- **Cloudinary** keeps every uploaded photo.
- **Admin → Gallery:** every photo in one place: upload (several at once, or drag them in),
  browse, search, edit the name and description, delete.
- **Every photo field** in the admin gets two buttons: **"Choose from gallery"** (pick a photo
  already there) and **"Upload"** (straight from the form; the photo also goes into the gallery).
- Photo fields keep storing an address (a Cloudinary `https://` address, or `/media/…` for the
  old photos), so the website's pages don't change how they read photos. Next.js still resizes
  and compresses them when a page is shown; Cloudinary is added to its allowed image hosts.

**The rules** (section 10):

| | Rule |
|---|---|
| Existing photos | Listed in the gallery as "Old site photo", files stay in `public/media/`; can be picked, not deleted (10.27) |
| Who | All staff: open, pick, upload. Gallery → Edit: rename, edit description, delete (10.28) |
| Deleting | Blocked while a photo is in use, with a list of where; otherwise "Delete for good?" (10.29) |
| Limits | JPG, PNG, WebP, HEIC (→ JPG); no GIF or SVG; 10 MB a photo; shrunk to 2560 px; 20 at once (10.30) |
| Videos | Not uploaded; photos only (10.31) |
| Descriptions, search | Default description per photo; search name and description; filters: unused, old-site; no folders (10.32) |

**Stored:** a `media` table: Cloudinary id (none for old-site photos), address, file name,
width, height, size, default description, kind (`upload` or `old_site`), who uploaded it and
when. "Where is it used" is found by searching the saved content of tours, experiences,
destinations, cab pages and pages for the photo's address.

**Built in two parts, with a review stop after each:**

#### Part A: the gallery
- Cloudinary keys in `.env.local` (owner), the `media` table and migration;
- upload API: checks type and size, shrinks large photos, sends them to Cloudinary, saves the row;
- the 310 old photos added to the table (an import step; their files don't move; the 3 video files are left out);
- Admin → Gallery: grid of photos with search and filters, upload, edit description, delete with
  the "in use" check;
- the `gallery` permission section (Edit only matters: everyone can view and upload), audit
  entries for upload, edit and delete.

Done when: photos upload to Cloudinary and appear in the gallery; a wrong type or a too-big file
is refused with its reason while the others upload; a photo in use can't be deleted and the
gallery says where it's used; staff without Gallery → Edit can upload but not delete; type
check, lint and `npm run build` pass. Upload can't be tested until the Cloudinary keys are set.

#### Part B: the photo fields
- "Choose from gallery" and "Upload" on every photo field, in the tour, experience, destination,
  cab page and page editors; picking fills the address and, where the field has one, the
  description;
- an upload from a form also goes into the gallery;
- the typed address box stays available for now.

Done when: a photo can be picked and uploaded from each editor, the page shows it, and the
gallery says it's used there; type check, lint and `npm run build` pass.

### 13.2 Blog

A real blog with its own table and screens, replacing the 2 old blog pages.

**Visitors:**
- `/blog/`: a grid of cards, newest first (cover photo, title, short summary, date,
  reading time), with the blog's intro text above.
- `/blog/<slug>/`: the article (cover photo, title, date, author (a typed name, 10.33),
  content, suggested tours at the end).
- RSS feed at `/feed/` with dates, the sitemap, site search, Google article structured
  data (`BlogPosting`).
- **"Blog" in the header menu** (Home / Tours / Cabs / Blog), added now; taken out again if
  the client disagrees (decision 10.12).

**Admin → Blog:**
- List of posts with draft / published filters.
- Editor: title, address, summary, cover photo, SEO, author, published date, and a
  **Word-style body editor** built with **Tiptap** (open source, React): headings, bold,
  italic, lists, quotes, links, tables, **images anywhere in the text with a caption**,
  and a "tour card" button that drops a linked tour card into the post.
- Save as draft or publish; a published post appears on `/blog/` and in the feed at once.
- **Preview** link on drafts, for logged-in staff only (10.2).
- No categories or tags for now (10.34).

**Stored:** a `blog_posts` table (slug, title, summary, cover photo, body, author,
published date, status, SEO). The body is saved as Tiptap's structured content (JSON),
not raw HTML: the site draws it with its own design, so a pasted script can't run and
every post matches the site.

**Moving the existing post:** the import converts its blocks into the new format, drops
the broken date line and the dead author link, and sets the published date to
October 2026. The old `/blog/` intro text becomes the blog's intro. The blog routes then
stop reading the JSON.

**Company & legal** switch to the same Word-style editor (decision 10.10).

**Built in three parts, with a review stop after each** (decided 8 Dec 2026):
- **Part A, database and website:** the `blog_posts` table, importing the old post, `/blog/`,
  the post page, the feed, sitemap, search, Google article data, "Blog" in the header menu.
  Done when the old post looks as today but comes from the database.
  **Built 8 Dec 2026.** Dropped from the old post: the date line and "Categories blog". The
  /blog/ page's "Wait for awesome travel blog content…" line and its 5 links sit under the
  posts. A post with no chosen tours suggests the first 6 of /tours/. On phones under 360px
  wide the header has no room for "Blog".
- **Part B, admin:** Admin → Blog list, the Tiptap editor (photos with captions, tour cards),
  draft / publish / preview, the `blog` permission section, history, and the gallery's
  "where it is used" check covering posts. Needs the Tiptap packages installed (owner).
  **Built 8 Dec 2026** (Admin → Blog; preview at `<admin>/blog-preview/<id>/`; only drafts can
  be deleted). The /blog/ page's own intro text is not editable in the admin yet.
- **Part C, Company & legal** move to the same editor (10.35).
  **Built 8 Dec 2026.** Their text is `content.body` (the editor's content) instead of blocks;
  checked identical on the website before and after. These 4 pages can no longer get FAQ,
  button, card or tour-row blocks (they had none); single tour cards can be added.

### 13.3 Home and site settings

Decided 8 Dec 2026 (decisions 10.36–10.42). **Both parts built the same day.**

Today the home page, the shared header, top bar and footer, the business details and the
/tours/ page's text are fixed in files (`home.snapshot.json`, `business.ts`,
`tour-archive.json`, and photos and the headline in the components). Contact details are
typed in three places (`business.ts`, the home file's top bar, the cab booking file).

**What becomes editable**

| Screen | Who | What |
|---|---|---|
| **Admin → Home page** | `home` permission (10.41) | Headline (4 short lines), text under it, 3 hero photos, intro text and its 2 photos (10.40); the tour rows: rename, choose and reorder tours, add or delete rows, and Adventure Day Tours (10.36); the page-card rows with their own card title and photo (10.39); the 3 guide section titles; "Our Cab Services" links; the home page's search text (10.42) |
| **Admin → Home page → /tours/ page** | `home` permission | Heading and search text (10.42) |
| **Admin → Site settings** | Admins only | Contact details: name, phone, WhatsApp, email, address, with the Google listing warning (10.37); social links and the copyright line (10.38); the default share photo (10.42) |

**Stays fixed in code:** the home page's order of parts (10.36), the header menu and the
footer's two link groups (10.38), the background film (10.40), the home enquiry form, and
"Load More" with 9 per load on /tours/ (10.42).

**Stored:** `content_settings` rows, each with its own zod schema: `home` (the home page),
`tours.index` (the /tours/ page text) and `site` (contact details, social links, copyright,
share photo). Tour rows store tour slugs; page-card rows store the page address plus the
card's own title and photo; cab links store the cab page slug plus the link text. Cards and
links to anything unpublished are hidden (10.3).

**Built in two parts, with a review stop after each:**

#### Part A: database and website
- Check first (10.38): the header, top bar, footer and floating buttons are in every page's
  shared frame, and reading the database there once caused errors on pages with an address
  in them (destinations, 5 Dec 2026). Find a way for a settings change to show on every page
  without those errors; if there is none, stop and say so.
- zod schemas for `home`, `tours.index` and `site`; the import fills them from today's files
  (home rows turned into tour slugs and page addresses; the headline, photos and contact
  details taken from the code and files where they are typed today).
- The home page, `/tours/`, the header, top bar, footer, floating buttons, Contact Us, the
  booking box's phone and WhatsApp, and Google's business data read them.
- Done when: every page looks exactly as before (compared before and after), with the content
  from the database; type check, lint and `npm run build` pass.
- **Built 8 Dec 2026.** The header check passed: on Next 16.4.6 the shared footer and buttons
  read the database, and a change showed everywhere at once with no errors (production build
  and `next dev`), so the rule from 5 Dec ("the shared shell must not read the database") no
  longer applies to cached reads. 17 pages compared identical before and after. The header
  itself did not need to change. If a setting can't be read, the old site's values show.

#### Part B: admin screens
- `home` permission section, audit entries, Admin → Home page (with the /tours/ page) and
  Admin → Site settings (admins only).
- Done when: a change on each screen shows on the website at once, and staff without the
  permission can't open them; type check, lint and `npm run build` pass.
- **Built 8 Dec 2026.** Admin → Home page (with the /tours/ page) and Admin → Site settings;
  a save on each showed on the website at once. Staff need the new "Home page" permission.

**The three guide sections on the home page.** Today the home page has two guide
sections with fixed lists: "Suggested Tourism" (4 tourism guides mixed with 6
places-to-visit pages) and "Suggested Things to do in Meghalaya" (6 things-to-do pages).
Planned: three sections, each listing **every published page of one category**
(`listPageCards(category)`):

| Section | Shows | Count today |
|---|---|---|
| Suggested Tourism | category `tourism` | 13 |
| Places to Visit | category `places_to_visit` | 13 |
| Things to Do | category `things_to_do` | 13 |

- Each card: the page's hero photo and H1, linking to the page. Order: `sortOrder`
  (Meghalaya, Shillong, then the rest); the admin can change it.
- The home setting stores only each section's title and category, not a list of pages.
  A guide published in the admin appears on the home page by itself; an unpublished one
  disappears.
- **Result:** every one of the 39 guides is linked from the home page, including the
  guides that nothing links to today (5.2, 6.1).
- **Approved by the client and built, 7 Dec 2026** (decision 10.8), ahead of the rest of
  the home page: `DestinationsSection` puts the three sections where "Suggested Tourism"
  was and drops "Suggested Things to do in Meghalaya". If the database can't be read, the
  three sections are left out and the rest of the home page still shows. The section
  titles become editable when the home page moves; short card titles are open (10.21).

### 13.4 Launch and clean-up

1. On the client's database: `npm run db:deploy`, `npm run content:import`,
   `npm run admin:create`, then `npm run build`.
2. Clean-up of the JSON for tours, cab pages, other pages, the blog and home.
