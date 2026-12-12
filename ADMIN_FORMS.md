# Admin forms: problems and fixes

This file explains why the destination edit form in the admin panel confused the client, the decisions we made, everything that has been changed, and what is still open.

Started 2026-12-12. Last updated 2026-12-12. Branch: `feature/admin-and-experiences`.

---

## 1. The problems

### Problem 1: the form was not in the same order as the page

On the website, a destination page (for example `/destinations/meghalaya/`) goes from top to bottom like this:

1. Top of the page: big photos with the name and tagline, then a row of quick facts
2. "What makes Meghalaya a must-visit destination?": the big sentence, photos around it, intro text
3. Ways to explore (tours, things to do, attractions, cabs)
4. Top tours
5. Places to visit
6. Things to do
7. Good to know
8. Essential travel information
9. Travel guides
10. Cabs
11. Reviews
12. Questions (FAQs)
13. Related destinations
14. Why choose us
15. Explore links

The old admin form had its own order, which did not match:

| On the website | Where it was in the old form |
|---|---|
| Quick facts under the big photos (very top of the page) | Section 11 "Good to know" |
| Must-visit line (2nd block) | Section 1 "Basics" |
| Intro text under the must-visit line | Section 3 "Top of the page" |
| Essential travel information (middle) | Section 9 "Travel info" |
| Why choose us (near the bottom) | Section 11 "Good to know", next to the quick facts from the top |
| Travel guides (after travel info) | Section 14 "Guides" |
| Itineraries | Section 10, but they don't show on the main page at all, only on the Tours, Things to do and Attractions pages |

The old form also mixed **several website pages into one long list** (main page, Tours page, Things to do page, Attractions page), and nothing said which page a section belonged to. The client looked at a part of the website, opened the form, and couldn't find where that part was edited.

### Problem 2: things were typed twice

- Every tour card on the destination asked for its own title, summary, price, old price, rating, badge, days, duration and photos, although the experience it opened already had all of these. A price changed on the experience didn't change on the card.
- The admin already has a **Tours** section with **93 real tours** (each with its own page `/tours/<name>/`), 87 of them about Meghalaya. The destination used none of them. It showed 13 made-up tour cards built on only 3 experiences, so every new tour had to be written again inside the destination.
- Cab cards asked again for the photo and starting fare of a cab page that already has them, and every cab had to be **picked by hand** on every destination, although each cab is already added once in Cab pages and Cab fares.

### Problem 3: the travel information was one big block

On the website, "Essential travel information" has **three tabs**: Best time to visit, How to reach, Weather. In the form all three were one section with no headings, and the weather was **12 separate fold-out items** (one per month).

### Problem 4: the must-visit section showed only 3 photos

The slideshow had 4 photos but the must-visit section showed 3. It quietly used **slideshow photos 2 to 5** (photo 1 is already the big photo at the top), so with 4 slideshow photos only 3 were left. Nothing in the form explained this.

### Problem 5: unclear names

- "Slideshow photos" didn't say where they show, or that they take turns in one spot.
- The intro text sat under "Top of the page", but it shows under the must-visit line.

### Problem 6: the side menu ran off the screen

On a long form the section menu was taller than the screen and didn't move with the form, so the client couldn't see which section they were in.

### Problem 7: the Meghalaya Cabs page listed Assam-only cabs

Under "Cab routes in Meghalaya", the Cabs page has four blocks (outstation routes, sightseeing packages, airport transfers, hourly rentals) copied from the main `/cars/` page. They showed **every** cab, including Assam-only ones such as Jorhat → Kaziranga, Guwahati Airport ⇄ Guwahati City and the Guwahati City Tour. The cab price list has no states, only place names. Also, the Meghalaya cab cards had Kaziranga → Shillong but not the return trip Shillong → Kaziranga.

### Problem 8: cab card prices and photos didn't match the cabs

- The fares typed on the cab cards were old prices copied from the old website (mostly the shared-seat "from" prices). The real prices in **Cab fares** were different: Guwahati Airport → Shillong said ₹900 on the card but ₹2,700 in Cab fares; Shillong → Guwahati ₹600 against ₹2,200; Shillong → Cherrapunji ₹3,000 against ₹2,000.
- Two cabs had no price in Cab fares at all: the Shillong–Guwahati shared cab (₹500 a seat) and the Tempo Traveller in Shillong (₹7,500).
- Every cab page had the **same** top photo (Seven Sisters Falls), so the cards' different photos existed only on the destination.

---

## 2. What good admin forms do (research)

- **Build the form around how the editor thinks, not how the data is stored.** People who edit a website think in terms of the page they're looking at. ([Lullabot: the 7 pillars of a good editorial experience](https://www.lullabot.com/articles/7-pillars-good-editorial-experience), [Evolving Web: content editor UX](https://evolvingweb.com/blog/content-editor-ux-why-cms-usability-tough))
- **Split a large form into tabs, with groups inside each tab.** This is how big CMSs like Sanity handle long documents. ([Sanity: field groups](https://www.sanity.io/docs/studio/field-groups))
- **Tabs for a few long parts, fold-outs for many short ones.** ([Nielsen Norman Group: tabs vs accordions](https://www.nngroup.com/videos/tabs-vs-accordions/))
- **Watch out with tabs:** Save must clearly save everything, and a tab with a mistake must say so. ([Baymard: accordion and tab design](https://baymard.com/blog/accordion-and-tab-design))
- **Type each thing once.** A card that shows something stored elsewhere should read it from there, not keep a copy. (We decided the same for the old-site page tour cards on 2026-12-07.)

---

## 3. Decisions made (2026-12-12)

| # | Question | Decision |
|---|---|---|
| 1 | How to organise the destination form | One tab per website page; sections in the page's order |
| 2 | Tour cards and experiences | Cards read everything from the source, nothing typed twice |
| 3 | Must-visit photos | The section gets **its own photo list** (up to 4) |
| 4 | "Slideshow photos" | Renamed **"Big photos behind the title"**, with a clear hint |
| 5 | Fields shown elsewhere than their section | Every field sits in the section where it shows (e.g. intro text → Must-visit section) |
| 6 | Long side menu | Scrolls on its own and follows the form |
| 7 | Shillong → Kaziranga cab card | Added to Meghalaya |
| 8 | Assam-only cabs on the Meghalaya Cabs page | Filter the four cab blocks by the destination's places |
| 9 | Where the Tours page gets its tours | **Picked from the Tours section** (cards open `/tours/<name>/`); experiences move to Things to do |
| 10 | What Things to do shows | **Experiences and short tours** (a day or less) from the Tours section |
| 11 | How "Suggested for <destination>" finds tours | **One shared place list** per destination, used by both the cabs and the suggestions |
| 12 | A tour with no duration | Still pickable, **with a warning** to add its duration |
| 13 | Star ratings | For now, a **rating box on each tour** in the Tours section, typed by hand. ⏳ Final answer waits for the client. Since decision 27 it shows on the tour page too. |
| 14 | Price, drafts, "tours that visit" | Follow the site's existing rules (see section 5.H) |
| 15 | Meghalaya's starting tour list | **Add all suggested tours** |
| 16 | Show the client a filled-in page | Add **sample** Popular ticks, themes and ratings (section 5.I) |
| 17 | Where cab cards get their data | **Everything from Cab pages and Cab fares**; anything missing is added to the admin there, never typed on the destination |
| 18 | Cab card price | From **Cab fares** (route: cheapest one-way cab; airport: cheapest transfer). Only a cab Cab fares has no price for gets a typed **starting price on its cab page** |
| 19 | Cab card photo | The cab page's **top photo**. Each card's old photo was moved onto its cab page once |
| 20 | Which cabs a destination shows | **Automatic**: every published cab page whose trip starts or ends at one of the destination's places. No picking by hand |
| 21 | Cab filter chips | **One shared list of cab types**; each cab gets its type once (automatic from Cab fares, or chosen on the cab page) |
| 22 | Cab page's search form setting | Saved with the page's **one Save** (no separate card) |
| 23 | Tours: "Package Includes" icon section | Removed; the **card's icons** show in the icon row at the top of the tour page |
| 24 | Tours: note under the prices, button text | **Removed** (every tour had the same text; the page ignored them) |
| 25 | Tours: headings for FAQs, Reviews, Included / Excluded | **Removed**; the page keeps its fixed titles |
| 26 | Tours: packages and hotels | **Each package holds its own hotels** (name, price, description, hotels together); one shared itinerary for all packages |
| 27 | Tours: star rating | **One typed rating everywhere**: the card's rating also shows at the top of the tour page (updates decision 13; final answer still with the client) |
| 28 | Company & legal, blog, page forms | **Two tabs** like the others: Page content (top of the page together, then the content) and Settings (address, search engines, the blog's card summary) |
| 29 | Home page intro | **Three boxes** instead of one where the paragraph's position mattered |
| 30 | Taxi pages' Cabs search form | **Editable on the page**, saved with the page (was fixed in the code) |

---

## 4. Status

| | Change | Status |
|---|---|---|
| A | Tabs per website page, sections in page order | Done |
| B | Travel information in three parts, weather table | Done |
| C | Must-visit section: own photos and intro text | Done |
| D | Clearer names, fields where they show | Done |
| E | Side menu scrolls and follows the form | Done |
| F | Shillong → Kaziranga cab card | Done |
| G | Cabs page only lists cabs that touch the destination's places | Done |
| H | Destination picks tours and things to do instead of retyping them | Done |
| I | Sample Popular ticks, themes and ratings for Meghalaya | Done |
| J | Cab cards read their title, photo and price from the cab page and Cab fares | Done |
| K | Cab cards fill themselves from the destination's places (phase 1) | Done |
| L | Cab types set once on the cab; filter chips built from them (phase 2) | Done |
| M | Cab page form says where the cab shows; warnings when it can't show anywhere (phase 3) | Done |
| N | Remove the old stored cab list and cab themes (phase 4) | Not started |

Everything passes the type check and lint. The **website pages** have been checked in the browser. The **admin form** changes have **not** been checked in the browser yet, because the admin needs a login.

---

## 5. What has been changed

### A. Tabs, one per website page

The destination form has tabs along the top:

**Main page · Tours page · Things to do page · Attractions page · Cabs page · Settings**

- Each tab has a short line saying what it is and a **"View this page ↗"** link (once the destination is published).
- The side menu lists only the open tab's sections, **numbered**; the same number is on each section's heading.
- Other tabs stay loaded in the background, so nothing typed is lost when switching.
- **Save saves all tabs at once.**
- A tab with a mistake shows a **red count**. Clicking a mistake in the error list opens the right tab and jumps to the field.

**Main page** (same order as the page):

| # | Section | What's in it |
|---|---|---|
| 1 | Top of the page | Name, tagline, big photos behind the title, background film, quick facts under the photos |
| 2 | Must-visit section | The big sentence, the photos around it (up to 4), the intro text under it |
| 3 | Ways to explore | Filled in automatically (note only) |
| 4 | Top tours | Filled in automatically from tours ticked Popular (note + **Edit tours →**) |
| 5 | Places to visit | Filled in automatically from the attractions (note + **Edit attractions →**) |
| 6 | Things to do | Filled in automatically from the Things to do picks (note + **Edit things to do →**) |
| 7 | Good to know | The facts with a big figure |
| 8 | Essential travel information | Three parts, see B |
| 9 | Travel guides | Guide and blog cards |
| 10 | Cabs | Filled in automatically: the cabs that touch this destination's places, see K (note with the live count + **Edit cabs →**) |
| 11 | Reviews | Reviews (also shown on the other pages) |
| 12 | Questions (FAQs) | Questions and the "Couldn't find what you're looking for?" box |
| 13 | Related destinations | The "Popular related destinations" cards |
| 14 | Why choose us | The reasons near the bottom |
| 15 | Explore links | The link blocks at the very bottom |

"Filled in automatically" cards have no fields: they keep their place in the list, say where the part is really edited, and show a count.

**Tours page:** 1 Filters (tour themes) · 2 Tours on this page (picker, see H) · 3 Box between the tours

**Things to do page:** 1 Intro, cover and FAQs · 2 Filters (things to do themes) · 3 Things to do on this page (picker, see H)

**Attractions page:** 1 Intro, cover and FAQs · 2 Filters (attraction themes) · 3 Attractions · 4 Itineraries

**Cabs page:** 1 Filters (read-only note: the chips are the cab types, see L) · 2 Cab cards (read-only list, filled in automatically, see K)

**Settings:** 1 Page address · 2 This destination's places (see G) · 3 Search engines

### B. Essential travel information in three parts

Main page section 8 has three framed parts, like the three tabs on the website:

1. **Best time to visit**: summary, then the seasons. A note says the month bars come from the weather table in part 3.
2. **How to reach**: one block per way (By air / By rail / By road).
3. **Weather**: **one 12-row table**, January first, columns *High °C · Low °C · Rain mm*, then the note under the chart. Month names are fixed; mistakes show with the month name ("Mar high: …").

### C. Must-visit section: its own photos and intro text

- Its **own photo list** ("Photos around the line", up to 4; the Add button disappears at 4). The hint says where each goes: top left, top right, bottom left, bottom right; a row under the line on phones.
- The page shows exactly those photos. Today's three (Dawki river, Laitlum canyons, Double Decker bridge) were copied in; a 4th can be added.
- The **intro text** moved here from "Top of the page". Its hint says it is also the intro on the Tours page, and on the Things to do and Attractions pages unless they have their own.
- Records saved before this change get slideshow photos 2–5 as their starting must-visit photos.

### D. Clearer names, every field where it shows

- "Slideshow photos" → **"Big photos behind the title"**: *They take turns behind the title at the top of this destination's pages, about every 6 seconds. Photo 1 is also the destination's card photo and the picture shown when the page is shared. At least 3.*
- "Quick facts beside the title" → **"Quick facts under the photos"**.
- The tagline hint says it is also on the destination's card on the Destinations page.
- Hints say where things also show (Popular → "Shown in Top tours on the main page"; Reviews → "Also shows on the Tours, Things to do, Attractions and Cabs pages").
- "Experience themes" → "Things to do themes"; "Nearby places" → "Related destinations".
- A mistake is counted under the section where its field sits.

### E. Side menu

Never taller than the screen; scrolls by itself on a long tab; follows the form so the current section stays in view; shows the current tab's name at the top. Part of the shared form frame, so every admin form gets it.

### F. Shillong → Kaziranga cab card

Added after Kaziranga → Shillong: ₹7,000 (same as the return trip), Seven Sisters Falls photo from its cab page, theme Outstation. Meghalaya has 10 cab cards, all starting or ending in Meghalaya.

*Since J and K, cab cards are no longer typed or picked: this cab now shows because its trip touches Shillong, and its price (₹7,000) comes from Cab fares.*

### G. One place list per destination; Cabs page filtered by it

- **Settings → This destination's places.** The client types any place, or clicks a place the cab price list knows ("From the cab price list: + Shillong …"). Places from the price list are marked "· cabs".
- **Meghalaya's places (15):** Shillong, Shillong Airport (Umroi), Cherrapunji, Dawki, Mawlynnong, Laitlum, Nongriat, Nongjrong, Mawsynram, Shnongpdeng, Krang Suri, Sohbar, Mawphlang, Umiam, Root Bridge. ("Root Bridge" was added because two Root Bridge treks didn't name any place.)
- **Used for cabs:** the four blocks on the Cabs page only show cabs that start or end at one of these places; a block with nothing left is hidden. The main `/cars/` page still shows everything. No places = everything shows. Matching is by exact name, so a place only affects cabs if the price list uses the same name.
- **Used for the cab cards too** (since K): a destination shows every published cab page whose trip starts or ends at one of these places. Unlike the four blocks, no places = no cab cards (the form says to add places).
- **Used for suggestions:** see H.

What the Meghalaya Cabs page shows now (checked in the browser):

| Block | Shown | Hidden |
|---|---|---|
| Outstation routes | Guwahati → Shillong, Shillong → Guwahati, Shillong → Cherrapunji, Shillong → Dawki, Guwahati → Cherrapunji, Kaziranga → Shillong, Shillong → Kaziranga | Guwahati → Kaziranga, Jorhat → Kaziranga |
| Airport transfers | Guwahati Airport ⇄ Shillong / Cherrapunji / Dawki, Shillong Airport (Umroi) ⇄ Shillong / Cherrapunji | Guwahati Airport ⇄ Guwahati City, Guwahati Airport ⇄ Kaziranga |
| Sightseeing packages | All 5 Shillong, Cherrapunji and Dawki packages | Guwahati City Tour |
| Hourly rentals | Shillong | Guwahati |

### H. The destination picks tours and things to do

**What the destination stores now:** for each picked tour only its address, **Popular** and its **tour themes**; for each thing to do only what it is (experience or tour), its address and its **things to do themes**. The list order is the card order. The 13 made-up tour cards (and their typed titles, prices, photos and ratings) are gone.

**What the card shows is read from the tour or experience itself** each time the page is built:

| On the card | From a tour (Tours section) | From an experience |
|---|---|---|
| Link | `/tours/<name>/` | its experience page |
| Title, summary | Title; card summary (or the Google description) | Title, summary |
| Photos | Card photo, then the gallery | Gallery |
| Duration | The Duration box ("6 Days / 5 Nights") | Its duration |
| Length (for filters) | Read from the duration: "6 Days" → 6, "1-Day", "1-2 hr", "30 min" → a day or less; unreadable → no length | Day or hours → a day; several days → read from the text |
| Price | The **first** price ("from ₹13,600"); none → "Price on request" | Its lowest price |
| Rating | The rating box on the tour (decision 13); none → no stars | Its rating |
| Route ("tours that visit" an attraction) | The card's route line: "Shillong (1N) Cherrapunji (1N)" → Shillong, Cherrapunji (matched without regard to capitals) | none |

**Rules:** draft (unpublished) tours and experiences can be picked but are left off the website until published, as before. A price, photo or rating changed in Tours changes on the destination too.

**In the form (Tours page tab → "Tours on this page"):**
- The picked tours as a list (reorder with the arrows, remove with ×). Each shows its duration, an **Edit tour ↗** link, **Popular**, **Tour themes**, and warnings: *"It's a draft…"*, *"No duration: it shows only without a length filter. Add it in Tours ↗"*, *"This tour no longer exists"*.
- Under it, **"Add tours"**: a search box, **"Only suggested for this destination"** (on by default), tick boxes, **"Add ticked"** and **"Add all suggested"**.
- **Suggested** = the tour's name or address mentions the destination's name or one of its places, as whole words ("Camping in Nongriat" → Nongriat).

**Things to do page tab → "Things to do on this page":** the same picker, offering every experience plus the Tours section's tours that last a day or less, marked "Tour" or "Experience". Each item has only its **things to do themes**.

**On the website:**
- Tours page, Top tours, "Recommended tours", Ways to explore counts, the tab counts and each attraction's "Tours that visit" use the picked tours.
- Things to do page, the main page's Things to do, and the Attractions and Tours pages' "things to do" rails use the things-to-do picks.
- Tours with no themes only show under "All": theme filters that no tour carries are hidden (instead of showing "Waterfalls 0").
- With no rated tours, the rating figure is hidden (instead of "0.0 from 0 reviews").
- Saving checks that every picked tour and experience exists (drafts are fine). The content import script checks the same against the tour files.

**Meghalaya after the switch (checked in the browser):**
- **87 tours** on the Tours page (all suggested Meghalaya tours, minus a demo tour that only exists in the test database). Length filter: 12 a day or less, 17 two to three days, 57 four days or more, 1 with no duration ("Shillong Tour Package From Guwahati": shown under "All" only).
- **15 things to do**: the 3 experiences and 12 short tours (Shillong Sightseeing Tour, Zip Lining in Dawki, Paragliding in Nongjrong…).
- Ways to explore: Tours 87 · Things to do 15 · Attractions 8 · Cabs 10.
- Nohkalikai Falls' page finds 34 tours that visit it.
- Not suggested (correctly, Assam only): the three Kaziranga safaris, Kaziranga Weekend Tour Package, 10 Days Mesmerizing Assam Tour, Amazing Majuli Tour.

### I. Sample data so the client sees a filled-in page

These are **sample values**, for showing the client how the page will look. The client should replace them.

- **Popular (8), shown first in Top tours and on the Tours page:** 6 Days Magical Meghalaya Tour · 5 Days Shillong Cherrapunji Tour Package · Meghalaya Tour Package with Dawki · Majestic Cherrapunji Dawki Mawlynnong Tour · Adorable Meghalaya Honeymoon Tour · Double Decker Root Bridge Trek with David Scott Trail · Camping in Nongriat · 8 Days Meghalaya Holiday Tour.
- **Tour themes**, from words in each tour's name: honeymoon/romantic → Honeymoon; camping → Camping; trek/root bridge → Trekking; adventure, bungee, zip lining, paragliding, scuba, kayaking, cliff jumping, snorkelling → Adventure; Cherrapunji/waterfalls/Krang Suri → Waterfalls; Mawphlang/Mawlynnong/village/rural/offbeat → Culture & food; other trips of 3+ days → Family. Counts: Family 57, Waterfalls 16, Adventure 13, Camping 11, Culture & food 8, Honeymoon 7, Trekking 3.
- **Things to do themes**, the same way: Dawki/Shnongpdeng/water sports → On the water; sightseeing/day trips/Laitlum/paragliding/zip lining/bungee → Sunrise & views; Mawlynnong/village → Village life; Shillong After Dark → After dark + Food & culture.
- **Ratings** on the 87 picked tours (rating box in the Tours section): 4.5 to 4.9 stars, 18 to 240 ratings each. The destination now shows "4.7 from 10,973 reviews".
- The ratings are only in the **test database**: the tour content files don't have a card section, so they won't come with the content import. Popular and themes are also in `meghalaya.json`.

### J. Cab cards read everything from the cab (Cab pages and Cab fares)

**What a card shows now, and where it comes from:**

| On the card | From |
|---|---|
| Title | The cab page's title (Cab pages → Basics) |
| Photo | The cab page's top photo (Cab pages → Top of the page); none → a placeholder |
| Price | **Cab fares**: a route page's cheapest cab one way, an airport page's cheapest transfer in its direction. When Cab fares has no price for the page: the **starting price** typed on the cab page; none → no price |
| Link | `/cars/<name>/` |

**Cab page form → new section "Destination card"** (first named "Cab type and card price"; at the end of the Page content tab). It holds only what the card can't get anywhere else, and changes nothing on the cab page itself:
- If Cab fares has a price: a line "Price on the cards: from ₹2,800, read from Cab fares (cheapest cab, one way, Shillong → Dawki). Change it in Cab fares."
- If not: a box **"Starting price on cards"** (₹).
- **Cab type** (see L).
- A warning when the page has no top photo.

**Data moved once** (files and test database):
- Each Meghalaya card's photo became its cab page's top photo, so the `/cars/` pages no longer all show Seven Sisters Falls.
- Starting price on the cab page: shared cab ₹500, Tempo Traveller in Shillong ₹7,500.

**Meghalaya's prices now (checked in the browser):**

| Card | Before (typed) | Now | From |
|---|---|---|---|
| Guwahati Airport → Shillong | ₹900 | ₹2,700 | Cab fares (airport pickup) |
| Shillong → Cherrapunji | ₹3,000 | ₹2,000 | Cab fares |
| Shillong → Dawki | ₹3,500 | ₹2,800 | Cab fares |
| Guwahati → Cherrapunji | ₹5,200 | ₹4,200 | Cab fares |
| Shillong → Guwahati | ₹600 | ₹2,200 | Cab fares |
| Shillong → Guwahati Airport | ₹900 | ₹2,600 | Cab fares (airport drop) |
| Kaziranga → Shillong, Shillong → Kaziranga | ₹7,000 | ₹7,000 | Cab fares |
| Shillong–Guwahati shared cab | ₹500 | ₹500 | Its cab page |
| Tempo Traveller in Shillong | ₹7,500 | ₹7,500 | Its cab page |

### K. Cab cards fill themselves (phase 1)

- A destination shows **every published cab page whose trip starts or ends at one of its places** (Settings → This destination's places). The trip is read from Cab fares: the route linked to the page, or the page's booking box setting (airport, hourly city).
- A new cab page (for example "Shillong → Mawlynnong") shows on Meghalaya by itself once it is published and linked to a route in Cab fares. A draft doesn't show.
- For Meghalaya this gives **the same 10 cabs** as before. Left out because they don't touch Meghalaya: Guwahati → Kaziranga, Jorhat → Kaziranga, Tempo Traveller in Guwahati, Urbania in Guwahati.
- **In the form (Cabs page tab → Cab cards):** no list to fill in. A read-only box says "Filled in automatically…" and lists each cab with its photo, price, trip, type and an **Edit cab page ↗** link. Warnings: no top photo, no price, no type; "add this destination's places" when it has none; draft cab pages are listed as "not shown yet". The Cabs card on the Main page tab shows the live count.
- **Order:** the old saved order first, new cabs after it A–Z (waiting for a decision, section 7).
- Editing a price in Cab fares now also refreshes the destination pages.

### L. Cab types, set once on the cab (phase 2)

- **One shared list:** Outstation · Airport transfers · Day sightseeing · Hourly rentals · Shared cabs · Group travel.
- **Automatic from Cab fares:** a route page → Outstation; an airport page → Airport transfers; an hourly page → Hourly rentals.
- **Chosen on the cab page** (Cab type box): wins over the automatic one, and is needed when Cab fares can't tell. Set to keep Meghalaya's old filters: Shillong → Cherrapunji and Shillong → Dawki → Day sightseeing; shared cab → Shared cabs; Tempo Traveller in Shillong → Group travel.
- **Filter chips** on a destination's Cabs page = the types of the cabs it shows, in the shared order. Nothing typed per destination. Destination form → Cabs page tab → **Filters** is now a read-only note.
- Expected Meghalaya chips: Outstation 3 · Airport transfers 2 · Day sightseeing 2 · Shared cabs 1 · Group travel 1. (Seen in the browser before the cache refreshed: Outstation 7 · Airport transfers 2 · Hourly rentals 1, which is the automatic result without the four chosen types, so the matching works.)

### M. Where a cab shows, and when it can't (phase 3)

**Cab page form → "Destination card"** now starts with one line saying where the cab shows:
- *"Trip (from Cab fares): Shillong → Dawki. Shows on: Meghalaya."* Draft destinations are marked "(draft)".
- **Not linked** (no route in Cab fares picks this page, and its booking box has no airport or city): a red warning, *"Not linked to a route, airport or city in Cab fares, so it won't show on any destination"*, saying how to link it (pick the page on a route in Cab fares → Routes, or set its booking box below the form).
- **Linked, but no destination has those places:** a red warning, *"No destination has these places yet, so it shows on none"*, pointing to Destination → Settings → places.
- A new cab page (not saved yet) gets a short note instead.
- The line reflects the booking box as saved: after changing the booking box, reload the page to see the new line.

**Cab fares → Routes → a route's form:** the "Cab page for this route" hint now says the page is also the card destinations show for this route. With no cab page picked, a red note says the route still shows in the routes list on destination Cabs pages but gets no card there, because a card needs a page to open (today: Guwahati → Shillong).

### Files changed

| File | Change |
|---|---|
| `src/features/admin-shell/components/content-editor.tsx` | Shared form frame: optional tabs (tab bar with error counts, "View this page", numbered menu, error list opens the right tab), errors counted under the most specific section, scrolling side menu that follows the form, `EditorSubsection`, note-only section cards. Other forms unchanged unless they turn tabs on. |
| `src/features/admin-shell/components/form-kit.tsx` | Lists can have a maximum (`max`) or no Add button (`noAdd`). |
| `src/features/destinations/components/editor/destination-editor.tsx` | Rebuilt into tabs and page order; weather table; note cards; must-visit photos and intro; tour and things-to-do pickers; places in Settings; new names and hints. |
| `src/features/destinations/components/editor/pickers.tsx` | New: the tour / things-to-do picker (list, warnings, Add panel with search, suggested, "Add all suggested") and the places field. |
| `src/features/destinations/components/editor/blanks.ts` | New destinations start with no tours, things to do or places. |
| `src/content/destinations/schema.ts` | Stored data: `tours` and `things` picks replace `listings`; `places` (shared list); `statementImages` (must-visit photos). The website card type (`DestinationListing`) is built, not stored. |
| `src/features/destinations/destination-picks.ts` | New: reads length from a duration, places from a route line, and whether a name mentions a place. |
| `src/features/destinations/server/destinations.service.ts` | Builds the cards from the picked tours and experiences (cached with the tours, experiences and cab pages, so their edits show); the form's pick lists of tours, experiences and cab place names. |
| `src/features/destinations/server/destination-references.ts` | Save check: picked tours and experiences must exist. |
| `src/features/destinations/destinations-admin.types.ts`, `destinations-admin.schema.ts` | Admin types for the stored data and the pick options. |
| `src/content/tours/schema.ts`, `src/features/tours/components/editor/tour-editor.tsx` | The rating box on each tour's card ("Show a star rating on the card": stars, number of ratings). |
| `src/features/cab-booking/cab-places.ts` | New: place names in the cab price list, and the cabs that touch given places. |
| `src/features/cab-booking/components/cabs-overview.tsx` | The four cab blocks can be limited to given places; empty blocks hidden. |
| `src/app/destinations/[slug]/…` (main, tours, experiences, attractions, attraction, cabs pages) | Use the new cards (`listings` for tours, `outings` for things to do), card links, the places filter. |
| `src/features/destinations/components/…` (tour card, hub browser, filter sheet, hub stats, destination hero, hub sections, guide sections, destination tabs) | Card links, unreadable durations, hidden empty theme filters, hidden zero ratings, things-to-do counts. |
| `src/app/desk-7q4m9/(panel)/destinations/new/page.tsx`, `[id]/page.tsx` | Pass the tours, experiences and place names to the form. |
| `scripts/import-content.ts` | The destination check knows the tours; the cab page import keeps `cardFare` and `cabType`. |
| `src/features/cab-booking/server/fare-engine.ts` | `cardFare` (card price from Cab fares), `cabTypeOf` (automatic cab type), `pagePlaces` (the places a cab page's trip touches). |
| `src/features/cab-booking/cab-places.ts` | `cabPageTouches`: does a cab's trip touch the destination's places. |
| `src/content/cabs/schema.ts`, `src/content/cabs/types.ts` (new) | Cab page `cardFare` (starting price on cards) and `cabType`; the shared cab type list. |
| `src/features/cabs/components/editor/cab-page-editor.tsx`, `src/app/desk-7q4m9/(panel)/cab-pages/new/page.tsx`, `[id]/page.tsx` | "Destination card" section with "Shows on" and the warnings (M); the screens pass the Cab fares price, automatic type, trip and destinations. |
| `src/features/cab-booking/components/admin/fare-editor.tsx` | Route form: clearer cab page hint, note when a route has no cab page (M). |
| `src/features/destinations/server/destinations.service.ts` | `destinationsForCabTrip`: the destinations a cab's trip touches (M). Cab cards chosen automatically by places; title, photo, price and type read from the cab; cab filter chips from the types; cab options for the form (photo, price, places, type). |
| `src/content/cabs/*.json` (10 Meghalaya cab pages) | Top photo from the old card, `cardFare` on the shared cab and Tempo Traveller in Shillong, `cabType` on four pages. Same in the test database. |
| `src/content/destinations/data/meghalaya.json` | Must-visit photos, Shillong → Kaziranga card, places, 87 picked tours (8 Popular, with themes), 15 things to do (with themes). Cab cards keep only the cab page and its themes (their photo and fare were removed; phase 4 removes the rest). The same changes are in the test database. |

**Note on the test database:** the website keeps a saved copy of each destination and refreshes it when the destination (or a tour, experience or cab page) is saved in the admin. Changes written straight into the database show only after such a save, or after the copy is rebuilt.

---

## 6. How the automatic parts of the page are filled

Each destination page only reads **its own** record (`/destinations/meghalaya/` loads Meghalaya), so nothing is mixed between destinations.

| Part of the page | Where it comes from |
|---|---|
| **Ways to explore** (4 big links) | Links to this destination's own Tours, Things to do, Attractions and Cabs pages. Numbers: picked tours, picked things to do, attractions, cabs shown. Photos: big photo 1, the first thing to do's photo, the first attraction's cover, the first cab's top photo. A link with nothing in it is hidden (except Tours). |
| **Top tours** | Picked tours ticked **Popular**, in list order. Hidden if none. |
| **Places to visit** | Every attraction, in the form's order. Hidden if none. |
| **Things to do** | The things-to-do picks, in list order, numbered 01, 02… Hidden if none. |
| **Cabs row** and **Cabs page cards** | Every published cab page whose trip touches the destination's places (K). Title and photo from the cab page, price from Cab fares (or the cab page's starting price), filter chips from the cab types (L). Hidden if none. |
| **Cabs page: the four blocks** (routes, sightseeing packages, airport transfers, hourly rentals) | Straight from Cab fares, only the parts that touch the destination's places (G). |
| **Rating at the top and in Reviews** | Added up from the ratings on the picked tours (decision 13, waiting for the client). Hidden when no tour is rated. |

On the main page, Top tours, Places to visit and Things to do show no filter chips; the filters are on the Tours, Things to do and Attractions pages.

---

## 7. Still open

**Destination form**
1. **Phase 4, clean-up:** remove the old stored cab list (`cabs`, now only used for the card order) and the typed cab themes (`cabThemes`) from the destination data, `meghalaya.json`, the test database, the import script and the save check.
2. **Decision, cab card order:** by type, then cheapest first? Or the order of the Cab pages list? Today: the old saved order, new cabs A–Z after it.
3. **Decision, hiding a cab:** should a destination be able to hide one matching cab (e.g. keep Kaziranga → Shillong off Meghalaya), or always show every match?
4. **Ratings (decisions 13 and 27):** waiting for the client. Built for now: one typed rating per tour, on its cards and its page. The other option discussed: stars only from real reviews (only 1 tour has reviews today).
5. **Check the admin forms in the browser** (needs a login): the destination form, the cab page form (tabs, "Top of the page" with the Cabs search form, "Destination card" with "Shows on"), the taxi package form, the experience form, the tour form (both tabs, packages with hotels), the route form's no-cab-page note, the page form (tabs, taxi search form fields, guide note, heading outline), the blog form and the home page form (intro boxes, banner note).
6. **Sample values** (section 5.I) should be replaced by the client: which tours are Popular, their themes, their ratings.
7. **The demo tour** "Custom Meghalaya Package (Demo)" exists only in the test database; it was left out of Meghalaya's picks.

**Noticed, not changed**
- The **shared cab's own page** (`/cars/shillong-to-guwahati-shared-cabs/`) shows the private-cab fare section ("from ₹2,200"), because its booking box opens the Shillong → Guwahati route. Was like this before.
- **Tempo Traveller in Guwahati** and **Urbania in Guwahati** have no price anywhere. They aren't on any destination today (no destination has Guwahati as a place), but would need a starting price on their cab page.
- Changes written straight into the test database (the cab photos, prices and types) show on the website only after a cab page or destination is saved in the admin, or after up to an hour (the website's saved copy).
- **Attractions** live only inside their destination (Destination form → Attractions page tab), each with its own page `/destinations/<destination>/attractions/<name>/`, and in the site search. That is normal, since each attraction belongs to one destination. The old-site pages like `/cherrapunji-tourism/` have their own typed text about the same places and are not connected to them; a later job.

---

## 8. Later: the same fix for other forms

The tabs and scrolling menu are in the shared form frame, so other long forms can use them the same way: the experience form, the tour form, the home page form and the page form. Each would get one look to check its order against its page. Not started.

**Problems already found in the other forms (2026-12-12):**

| Form | Problem |
|---|---|

### Taxi package form: done (2026-12-12)

**Before:** "Basics" mixed the top of the page with settings; Prices came before Photos; "Book online" sat in Basics, away from the prices; the link-preview text sat in Basics; nothing said what the locations do.

**Now, in the order of the page `/taxi-packages/<name>/`:**

| # | Section | What's in it |
|---|---|---|
| 1 | Top of the page | Title, Pickup city, Drop city (the two chips), Days and Nights (the "2N / 3D" badge) |
| 2 | Photos | The photos under the title; the cover photo (cards and link previews; on the page only when there are no photos) |
| 3 | Booking box and prices | Price per cab, **Book online** |
| 4 | About this package | The text, Places covered |
| 5 | Itinerary | One fold-out per day |
| 6 | Included / Not included | The two lists |
| 7 | Please note | The notes |
| 8 | Where it's listed | Locations (now says where: /taxi-packages/, the booking box's Sightseeing search, "More … packages", destination Cabs pages), position in lists |
| 9 | Address and link previews | The address (shown, fixed, once saved), the short description (Google and link previews) |

Hints say where a field also shows (title on cards, places on cards, the drop city at the end of the itinerary, the cheapest price as "Starting from" on cards). No data changed: only the form's order, names and hints. File: `src/features/cab-booking/components/admin/package-editor.tsx`. Type check and lint pass; not checked in the browser (needs a login).

### Cab page form: done (2026-12-12)

**Before:** the top of the page was split three ways: the title in "Basics", the photo in "Top of the page", and the Cabs search form setting (the "booking box") in a separate card under the whole form, with **its own Save**. Nothing in the form marked where the fares sit on the page.

**Now** (two tabs, set up earlier the same day: **Page content** in page order, **Settings**):

| Tab | # | Section | What's in it |
|---|---|---|---|
| Page content | 1 | Top of the page | Title, hero photo, **Cabs search form** (what it opens on: Outstation, Sightseeing, Airport with direction, Hourly with city, and what's filled in). A page that belongs to a route in Cab fares only shows "opens on the route Shillong → Dawki, change it in Cab fares → Routes". |
| | 2 | Fares and cab options | Note only: filled in from Cab fares (the route's distance, time, "from" price and cab fares, then "Other services"; or the cab types overview). |
| | 3 | Article | The blocks under the fares |
| | 4 | Destination card | Shows on…, Cab type, card price (J, L, M) |
| Settings | 5 | Page address | Fixed once added |
| | 6 | Search engines | Page title, description |

- **One Save** now saves the page and its Cabs search form together (decision of 2026-12-12). Mistakes in the search form fields show on those fields. A change to the search form also refreshes the fare catalogue, so the page and the destination cards (which use it to know an airport or hourly cab's places) update at once. It is in the page's history like any other change.
- **The /cars/ page form** gets the same "Cab types and fares" note between the top and the article; its search form always opens on Outstation.
- Files: `src/features/cabs/components/editor/cab-page-editor.tsx`, `src/features/cabs/server/cab-pages.service.ts` (saves `bookingPrefill` with the page), `src/features/cabs/cab-pages-admin.types.ts`, `src/app/desk-7q4m9/(panel)/cab-pages/[id]/page.tsx` (the separate card is gone), `new/page.tsx`.
- **Left in place, now unused:** the old card (`booking-box-card.tsx`), its save address (`/cab-pages/<id>/booking-box/`) and its two functions in `booking-box-admin.service.ts` (`routeOfCabPage` there is still used). They can be deleted.
- Type check and lint pass; not checked in the browser (needs a login).

### Experience form: done (2026-12-12)

**The order** had already been fixed the same day (outside the steps above): two tabs, **Page content** in the order of `/tours/<name>/` and **Settings**.

| Tab | Sections |
|---|---|
| Page content | Top of the page (title, badge, length and duration, place, region, category tags) · Photos · Key facts · Overview · Packages, itinerary & stays · What's included · Good to know (meeting point, important notes, not suitable for, in page order) · Rating & reviews · FAQs · Related & links |
| Settings | Page address (shows `/tours/<name>/`, fixed once added) · Search engines |

Checked against the page: the order matches, and the address now shows `/tours/<name>/`.

**The address clash is fixed:** adding a tour now fails if an experience already uses the same address, and adding an experience fails if a tour does (drafts count, since they publish later). The message says: *"A tour already uses /tours/<name>/. Tours and experiences share these addresses, so choose another."* Today's test database has none (94 tours, 3 experiences). New file `src/server/content/tour-address.ts`, used by `createTour` and `createExperience`. The content import script doesn't check this yet.

Type check and lint pass; not checked in the browser (needs a login).

### Tour form: done (2026-12-12)

**The problems** (found 2026-12-12, on the 94 tours in the test database): since 10 Dec tour pages use the experience page design (`tour-as-experience.ts`), but the form still described the old tour page.
- "Page sections, top to bottom" no longer meant anything: the website split the list up (overview → Overview, itinerary copied into every package, other text and the Policies → Good to know).
- Boxes the page ignored: the "Package Includes" icon section (79 tours), the note under the prices and the button text (93 tours, all the same text), the FAQ / Reviews / Included / Excluded headings.
- Hotels were a separate list joined to the prices only when the names matched exactly; on 6 tours they didn't, so those packages showed no hotels.
- **Two ratings:** cards used the typed rating box (87 tours), the page worked its rating out from reviews (1 tour has reviews), so 86 tour pages showed no stars while their cards did.
- The icon row at the top was fixed ("Planned by local experts").

**The decisions:** 23–27 in section 3.

**Now: two tabs, like the experience form.**

| Tab | # | Section | What's in it |
|---|---|---|---|
| Page content | 1 | Top of the page | Title, duration, **star rating** (also on the cards) |
| | 2 | Photos | The photos under the title |
| | 3 | Icon row | The card's icons (Hotel, Transportation, Breakfast, Sightseeing, Camping, Activities), shown after the duration and before "Book with a 30% advance" (online booking only), and on the cards |
| | 4 | Overview | Intro summary (also on the package list pages' big cards), highlights, text |
| | 5 | Packages, prices & hotels | Per package: name, price (empty = price on request), per, description, **its hotels** (place + hotels); **Book online** |
| | 6 | Itinerary | The day plan, shown in every package |
| | 7 | Included / Not included | The two lists |
| | 8 | Good to know | Headed notes (the old free-text sections and Policies, in that order) |
| | 9 | Reviews | Name, stars, text; their stars still go to Google |
| | 10 | FAQs | Questions and answers |
| | 11 | Suggested tours | Heading and tours |
| | 12 | Enquiry form | Form title, most adults / children |
| Settings | 13 | Page address | `/tours/<name>/`, fixed once added |
| | 14 | Search engines | Page title, description, share photo |
| | 15 | Card | Card photo, route (the card's only own fields) |

**The data, new shape:** `highlights`, `overview`, `itinerary` and `goodToKnow` are fields of their own (the reorderable `main` list and `policies` are gone); each price tier has `stays` (its hotels); `price.note`, `price.enquireLabel` and the heading fields are gone.
- **Old data is converted automatically** (`upgradeTour` in `src/content/tours/schema.ts`), whenever a tour is read, imported or opened in the admin. So the tour files (`src/content/tours/*.json`, the old site's shape) are **unchanged**: a dry run of `npm run content:import -- --only tours` converts and checks all 95.
- **Hotels into packages:** by name; groups left over go to the packages left over in order; a single group goes to every package; hotels with no price become packages to ask about. Some old pages had lost the name "Standard" and used their first stay as the name ("Shillong: Hotel Blue Pine/ Similar"): the stay is put back and the group named Standard.
- **"Package Includes" words** filled the card's icons where a card had none.
- **Test database:** all 94 tours converted in place (keeping the sample ratings); the three tours with the lost "Standard" name were repaired from their files.
- **Two tours have no Premium hotels**, because the old site never had them: *Amazing Meghalaya Tour* and *4 Days Adventure Trip to Meghalaya*. To fill in.

**The page:** the icon row shows the duration, the card's icons, then "Book with a 30% advance" ("Planned by local experts" is gone); the rating at the top is the typed one (e.g. Enthralling Assam Meghalaya Tour: "4.5 · 42 reviews"); each package shows its own hotels. The icon list of experiences gained Breakfast, Camping, Sightseeing, Activities and a tick, so experiences can use them too.

**Kept on purpose:** the star rating sent to Google (structured data) still comes only from real reviews, since typed numbers sent to Google can count as fake reviews.

**Removed (unused since 10 Dec):** `tour-sections.tsx`, and the old page parts in `tour-details.tsx` (only the suggested tours rail is left).

**Files:** `src/content/tours/schema.ts`, `src/features/tours/tour-as-experience.ts`, `src/features/tours/components/editor/tour-editor.tsx`, `blanks.ts`, `src/features/tours/server/tours.service.ts` (converted data for the form), `src/content/experiences/schema.ts`, `src/features/experiences/components/experience-sections.tsx`, `experience-editor.tsx` (new icons).

**Checked:** type check and lint pass; tour pages, /tours/, the home page, Meghalaya's Tours page and /meghalaya-tour-packages/ load in the browser with no errors. Not checked: the admin form (needs a login). Some tour pages show their cached copy from before the change until a tour is saved in the admin or up to an hour (e.g. Amazing Meghalaya Tour's restored Standard hotels; the data itself is right).

**Still to do on tours:** bold, links and tables in the text still show as plain text on the page; reviews have no date or country; the unused old tour page parts `booking-card.tsx` and `tour-hero.tsx` could be deleted (`tour-booking.tsx` stays: the package picker uses it).

### Company & legal, blog and home page forms: done (2026-12-12)

**Checked first:** all three mostly followed their pages; none was as far off as the tour form. The problems:
- **Company & legal** (About Us, Contact Us, Privacy Policy, Terms; they use the general page form): the title and "Last updated" date show at the top of the page but sat in "Basics" with the address; "Top of the page" held only the photo; "Search engines" sat between parts of the page.
- **Blog posts:** "Basics" mixed the top of the post (title, cover photo, author, date) with things not on the post (the address, and the short summary, which only shows on the post's card on /blog/). Nothing said the "X min read" is automatic.
- **Home page:** the Intro was one text box where a paragraph's place decided where it shows (1st under the big heading, 2nd the large statement, the rest after it), so adding a paragraph at the top moved everything. The fixed "Couldn't find what you're looking for?" banner wasn't mentioned in the form.

**Now:**

| Form | Page content tab | Settings tab |
|---|---|---|
| Company & legal and all old-site pages (page form) | Top of the page (title, "Last updated" on legal pages, photo) · Content (Contact Us keeps its note that the business details fill in automatically) | Page address (and kind of page) · Search engines |
| Blog posts | Top of the page (title, cover photo, date, author; says the reading time is worked out from the article) · Article · Suggested tours | Page address · Card on /blog/ (short summary) · Search engines |

**Home page** (no tabs: only Search engines isn't on the page, and it's last):
- **Top of the page** now also has the **paragraph under the heading** (the first intro paragraph shows there, not in the Intro).
- **Intro:** **Large statement** and **More text** (paragraphs after it) in their own boxes, plus the two side photos. Adding paragraphs in More text can't move the other two. Mistakes show on the right box.
- A note card **"Couldn't find" banner** where the banner sits (between Day tours and the guide sections): its text is fixed.

Only the forms changed; no data. Files: `src/features/pages/components/editor/page-editor.tsx`, `src/features/blog/components/editor/blog-editor.tsx`, `src/features/settings/components/home-editor.tsx`.

### Pages form: what it edits, and the easy fixes (2026-12-12)

**What the Pages section edits:** the pages carried over from the old website, 71 of them (the 4 company & legal pages use the same form on their own screen):

| Kind | How many | Examples |
|---|---|---|
| Tour package lists | 27 | `/meghalaya-tour-packages/`, `/meghalaya-honeymoon-packages/`, `/camping-in-meghalaya/` |
| Tourism guides | 13 | `/meghalaya-tourism/`, `/shillong-tourism/` |
| Places to visit | 13 | `/places-to-visit-in-meghalaya/` |
| Things to do | 13 | `/things-to-do-in-meghalaya/` |
| Route guide | 1 | `/guwahati-to-shillong/` |
| Taxi pages | 4 | `/shillong-taxi/`, `/shillong-airport-taxi/`, `/shillong-sightseeing-taxi/`, `/guwahati-to-shillong-cabs/` |

**The order already matched:** each page is its top (title, photo) then a list of blocks (paragraphs, headings, photos, tour cards, FAQs…), drawn in exactly the list's order.

**The problems found:**
1. The block lists are long (median 45 blocks, the biggest 173) with no way to find a section.
2. Taxi pages: the Cabs search form at the top was set in the code (`taxi-pages.ts`), not editable and not mentioned.
3. Taxi pages: the car prices in the vehicle cards are typed by hand and differ from Cab fares (e.g. `/shillong-airport-taxi/` Hatchback ₹1,480 against ₹1,300 in Cab fares).
4. 370 page cards (links to other pages) each have a typed title and photo, although the page they open has both.
5. Guide pages' title and photo also make their card on the home page; the form said so only when adding a page.
6. `/places/` and `/places/nongjrong/` still come from files and aren't in the admin.

**Fixed (the easy ones):**
- **(2) Taxi pages' Cabs search form** is now in **Top of the page**: opens on (Outstation, Sightseeing, Airport, Hourly) and what's filled in (trip or direction, pickup and drop, the sightseeing location from Cab fares, or the city). Saved with the page. Each page starts from today's setting (e.g. `/shillong-airport-taxi/`: Airport, pickup from Shillong Airport (Umroi) to Shillong), and a page not yet saved keeps using it, so nothing changes until someone edits it. Stored as the page's `bookingBox`.
- **(5) Guide pages** (tourism, places to visit, things to do): Top of the page says the title and photo also make the home page card, and that a guide needs a photo.
- **(1) Heading outline:** above a page's blocks, **"Outline: jump to a heading"** lists its headings, indented by level (shown when there are 3 or more); clicking one scrolls to that block and opens it. Heading rows are in bold in the list. Part of the shared block list, so other block lists can turn it on.

**Still to decide:** (3) taxi car prices from Cab fares, (4) page cards reading their title and photo from the page they open, (6) moving the two place pages into the admin.

Files: `src/content/pages/schema.ts` (`bookingBox`), `src/features/pages/components/page-view.tsx`, `src/features/pages/server/pages.service.ts` (the form starts from the fixed setting), `src/features/pages/components/editor/page-edit-screen.tsx`, `page-editor.tsx`, `page-blocks.tsx`, `src/features/admin-shell/components/block-editor.tsx` (outline). Type check and lint pass; the 4 taxi pages, `/meghalaya-tourism/`, `/about-us/` and `/blog/` load with no errors. Not checked: the forms themselves (need a login).

**Overall progress (2026-12-12):** destination form nearly done (phase 4, two decisions, ratings and the browser check left); taxi package, cab page, experience, tour, company & legal, blog, home page and Pages forms done; shared form frame done. Left: the Pages decisions (taxi car prices, page cards, the two place pages), the logged-in browser check of every form, and the client's answer on ratings.
