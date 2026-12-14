# Admin forms: problems and fixes

This file explains why the destination edit form in the admin panel confused the client, the decisions we made, everything that has been changed, and what is still open.

Started 2026-12-12. Last updated 2026-12-15. Branch: `feature/admin-and-experiences`.

**Read this first (2026-12-14):** a lot changed on 14 Dec. Tours and experiences now say for themselves which destinations they belong to, the destination's extra pages (Tours, Things to do) got their own editable content, and the star rating is one typed number everywhere. The new work is in **section 9**, and **section 10** is what's next. Older parts that no longer match are marked *"Replaced on 2026-12-14"*.

**Then (2026-12-15):** the destination's **Attractions page** got the same treatment, in five phases: its own content, one theme list per attraction, rows chosen by label, attraction pages following the Attractions page, and editable row titles. That work is in **section 11**; parts it replaced are marked *"Replaced on 2026-12-15"*.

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

**Decisions of 2026-12-14** (what was built is in section 9):

| # | Question | Decision |
|---|---|---|
| 31 | Where the star number comes from | **The typed rating, everywhere**: tour and experience pages, cards, destination numbers, and what Google gets. Review lists are testimonials only; their stars never change the number. (Replaces decisions 13 and 27, and the "kept on purpose" Google rule in the tour form section.) |
| 32 | A destination's big rating number | Count-weighted average of the typed ratings of its **tours and experiences** |
| 33 | Destination Tours and Things to do pages | Each gets **its own version** of title, line under the title, intro, reviews, travel info, guides, FAQs, nearby, Why choose us, links, section titles and Google text. **Empty = the main page's.** |
| 34 | Nearby destination card on a sub-page | A card for `/destinations/<other>/` opens that destination's **same page** (Tours → its Tours page, Things to do → its Things to do page) |
| 35 | Travel guide cards | Stay typed by hand, **not linked to blog posts**; shown in the main page's one-at-a-time box on every page |
| 36 | Tour and experience themes | **One shared list** (Admin → Themes), used by tours and experiences; themes can be added from inside a tour's or experience's editor |
| 37 | Who decides where a tour shows | **The tour (or experience) itself** ticks its destinations; the destination only **arranges the order** |
| 38 | Order of a destination's lists | Arranged per destination; an item not arranged yet goes to the **top** |
| 39 | A theme in use is deleted | Allowed: it comes off every tour and experience |
| 40 | A ticked destination is deleted | Its tick comes off **quietly** on the next save (unpublished destinations keep their ticks) |
| 41 | "Recommended … tours" row | Follows a **label** chosen per destination (Recommended); **hidden** when nothing carries it |
| 42 | Things to do page cover photo | **Removed** (the page never showed it) |
| 43 | "Top … experiences" and "Recommended things to do" rows | Follow labels (**Top rated** and **Recommended**); hidden when empty. "Top … experiences" works the same on the Tours, Things to do and Attractions pages. |
| 44 | Which page an item shows on | A **Show on** choice on every tour and experience: **Tours page / Things to do page / Both**. A new tour starts on Tours page, a new experience on Things to do page. |
| 45 | "Popular … tours" / "Top tours" row | Every **tour and experience** of the destination with the chosen label (Popular), **whatever Show on says** |
| 46 | Numbers under the photos on the Things to do page | Worked out from **its things to do**, not the tours |
| 47 | Admin edits that existed only in the test database | **Copied into the JSON files** (destination, experiences, tours incl. the 87 typed ratings) |

**Decisions of 2026-12-15** (what was built is in section 11):

| # | Question | Decision |
|---|---|---|
| 48 | The Attractions page tab | **Same treatment as the Tours and Things to do pages**: its own title, line under the title, intro, reviews, info, guides, FAQs, callback, nearby, Why choose us, links, section titles and Google text. **Empty = the main page's.** The old cover photo (never shown) is removed. |
| 49 | Attraction filter chips | Stay the **destination's own list** (place types: Waterfalls, Living root bridges…), not Admin → Themes. The unused shared **"Themes" box on each attraction is removed.** |
| 50 | "Top attractions" row on the Tours and Things to do pages | Follows a **label**, with **its own dropdown on each of the two tabs** (both start as Popular); hidden when none. Separate from the main page's "Places to visit". |
| 51 | "More … tours" row on the Attractions page | Follows a **label** (starts as Recommended): the Tours page's tours with it, in that page's order; hidden when none. (Was every longer tour not in Popular: 66 for Meghalaya.) |
| 52 | Each attraction's own page | Its FAQs, callback box, nearby cards and Why choose us come from the **Attractions page's** content (else the main page's). |
| 53 | Row titles on the Attractions page and attraction pages | **Editable**, the standard title shown greyed. "Tours and experiences that visit …" stays automatic (it names each attraction). |
| 54 | Itinerary cards | Each itinerary can **link to a blog post** ("Read full itinerary →"); none picked, or a post that isn't published: no button. |
| 55 | Adults and children in the experience booking form | **The same boxes as the tour form**; per-person prices are marked Adult or Child in the experience form. |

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
| O | One typed rating everywhere, incl. Google; "ratings" wording; commas in counts (9.A) | Done 2026-12-14 |
| P | Tours page: its own title, intro, reviews, info, guides, FAQs, nearby, reasons, links, Google text (9.B) | Done 2026-12-14 |
| Q | Admin → Themes, one shared list (9.C) | Done 2026-12-14 |
| R | Tours and experiences tick their destinations; destinations only arrange, by drag and drop (9.D) | Done 2026-12-14 |
| S | Rows chosen by label: Recommended tours, Top experiences, Recommended things to do (9.E) | Done 2026-12-14 |
| T | Things to do page: its own content like the Tours page; numbers from its things to do (9.F) | Done 2026-12-14 |
| U | Show on: Tours page / Things to do page / Both; Popular row includes experiences (9.G) | Done 2026-12-14 |
| V | Test-database-only edits copied into the JSON files (9.H) | Done 2026-12-14 |
| W | Attractions page: the same treatment, five phases (11.A–E) | Done 2026-12-15 |
| X | Itinerary cards link to a blog post (11.F) | Done 2026-12-15 |
| Y | Experience price options: "Price for" Adult / Child, for the booking form (11.F) | Done 2026-12-15 |

Everything passes the type check and lint. The **website pages** have been checked in the browser. Since 2026-12-14 there is a **test admin login**, and the Show on / label rows were tested with it (9.I); most of the other admin forms still need a look while logged in (section 10).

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

*Replaced on 2026-12-14: the Tours page and Things to do page tabs now have many more sections, see 9.B and 9.F.*

**Tours page:** 1 Filters (tour themes) · 2 Tours on this page (picker, see H) · 3 Box between the tours

**Things to do page:** 1 Intro, cover and FAQs · 2 Filters (things to do themes) · 3 Things to do on this page (picker, see H)

**Attractions page:** 1 Intro, cover and FAQs · 2 Filters (attraction themes) · 3 Attractions · 4 Itineraries *(Replaced on 2026-12-15: see 11.A.)*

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

*Replaced on 2026-12-14 by 9.D: the destination no longer picks anything. Each tour and experience ticks its destinations, themes come from Admin → Themes, and the destination only arranges the order. Kept below as history.*

**What the destination stored then:** for each picked tour only its address, **Popular** and its **tour themes**; for each thing to do only what it is (experience or tour), its address and its **things to do themes**. The list order is the card order. The 13 made-up tour cards (and their typed titles, prices, photos and ratings) are gone.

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
- *Updated 2026-12-14:* the ratings are now in the tour files too (each file carries its own card, 9.H), and themes live on each tour (9.C, 9.D).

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

*Rewritten 2026-12-14 to match today.* "Ticks the destination" means the tour or experience has the destination ticked in its own editor (Settings → Where this shows). Drafts never show.

| Part of the page | Where it comes from |
|---|---|
| **Ways to explore** (4 big links) | Links to this destination's own Tours, Things to do, Attractions and Cabs pages. Numbers: items on the Tours page, items on the Things to do page, attractions, cabs shown. A link with nothing in it is hidden (except Tours). |
| **Top tours** (main page) and **Popular … tours** (Tours, Things to do and Attractions pages) | Every tour **and experience** that ticks the destination and carries the label chosen in Main page tab → Top tours (Popular), **whatever its Show on**. Tours page order first, then the Things to do order. Hidden if none. |
| **Tours page list** ("… tour packages") | Every tour and experience that ticks the destination with **Show on = Tours page or Both**, in the order arranged in the destination admin; new ones first. Filter chips: the themes (Admin → Themes) those items use. |
| **Things to do page list** and the main page's **Things to do** numbered rows | Every tour and experience with **Show on = Things to do page or Both**, in the Things to do order. On the main page only those with the label chosen there (Recommended). |
| **Top … experiences** (Tours, Things to do and Attractions pages) | The items on the Things to do page with the label chosen in Things to do page tab → Top experiences (**Top rated**). Hidden if none. |
| **Recommended … tours** (Tours page) | The items on the **Tours page** with the label chosen in Tours page tab → Recommended tours (**Recommended**). Hidden if none. |
| **Recommended things to do** (Things to do page) | The items on the **Things to do page** with the label chosen in Things to do page tab → Recommended things to do (**Recommended**). Hidden if none. |
| **Places to visit** (main page) | The attractions with the label chosen there (Popular). |
| **Top attractions** (Tours and Things to do pages) | The attractions with the label chosen **on that page's tab** (Tours page tab / Things to do page tab → Top attractions; both start as Popular), in the Attractions tab's order. Hidden if none (11.C). |
| **More … tours** (Attractions page) | The items on the **Tours page** with the label chosen in Attractions page tab → More tours (**Recommended**). Hidden if none (11.C). |
| **Cabs row** and **Cabs page cards** | Every published cab page whose trip touches the destination's places (K). Title and photo from the cab page, price from Cab fares (or the cab page's starting price), filter chips from the cab types (L). Hidden if none. |
| **Cabs page: the four blocks** (routes, sightseeing packages, airport transfers, hourly rentals) | Straight from Cab fares, only the parts that touch the destination's places (G). |
| **Numbers under the photos** | Main, Tours, Attractions and Cabs pages: the destination's tours (count, length, lowest price) and the rating of its tours and experiences. Things to do page: all four from its own things to do (9.F). |
| **Big rating in the Reviews band** | The count-weighted average of the typed ratings of the destination's tours and experiences, on every page. Hidden when nothing is rated. |

On the main page, Top tours, Places to visit and Things to do show no filter chips; the filters are on the Tours, Things to do and Attractions pages. The row titles on the Tours and Things to do pages ("Popular Meghalaya tours", "Top attractions in Meghalaya"…) are fixed in the code for now; the Attractions page's can be typed (11.E).

---

## 7. Still open

*The full, current list of what's next is in **section 10**. The items below are from 2026-12-12; the ones still open are repeated there.*

**Destination form**
1. **Phase 4, clean-up:** remove the old stored cab list (`cabs`, now only used for the card order) and the typed cab themes (`cabThemes`) from the destination data, `meghalaya.json`, the test database, the import script and the save check.
2. **Decision, cab card order:** by type, then cheapest first? Or the order of the Cab pages list? Today: the old saved order, new cabs A–Z after it.
3. **Decision, hiding a cab:** should a destination be able to hide one matching cab (e.g. keep Kaziranga → Shillong off Meghalaya), or always show every match?
4. **Ratings (decisions 13 and 27):** waiting for the client. Built for now: one typed rating per tour, on its cards and its page. The other option discussed: stars only from real reviews (only 1 tour has reviews today). *Since 2026-12-14 (decision 31) the typed rating also goes to Google; the client should still confirm.*
5. **Check the admin forms in the browser** (needed a login; a test login exists since 2026-12-14, see section 10): the destination form, the cab page form (tabs, "Top of the page" with the Cabs search form, "Destination card" with "Shows on"), the taxi package form, the experience form, the tour form (both tabs, packages with hotels), the route form's no-cab-page note, the page form (tabs, taxi search form fields, guide note, heading outline), the blog form and the home page form (intro boxes, banner note).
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
*Replaced on 2026-12-14 (decision 31): Google now gets the typed rating too, so every place shows the same number; the reviews on the page still go to Google as reviews.*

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

---

## 9. What changed on 2026-12-14

The decisions behind each part are 31–47 in section 3. Every part was built in small phases; after each one the type check and lint passed, the content import's dry run accepted the files, and Meghalaya's pages were compared before and after.

### A. One star rating everywhere

- **The typed rating is the only star number** (decision 31): tours have it on their card (Top of the page → star rating), experiences in Rating & reviews. It shows on the page, on the cards, in the destination's numbers, and **Google now gets it too** (it used to get an average worked out from the reviews list, e.g. a page showing "4.8 · 89" while Google got a different number).
- **Review lists are testimonials:** their stars never change the number. The 5★/4★/3★ bars on experience pages were removed (they counted only the few reviews in the list, e.g. "4 reviews" next to "126").
- **"126 reviews" → "126 ratings"** on cards, heroes and review sections, so 5 review cards under "126 ratings" don't look wrong.
- **Destination big number** (decision 32): the count-weighted average of the typed ratings of its tours **and** experiences, e.g. Meghalaya "4.7 · 11,479 ratings across our Meghalaya tours and experiences".
- **Counts have commas**, Indian style: "11,479", "1,23,456".

### B. The destination's Tours page has its own content

Destination form → **Tours page** tab, top to bottom (decision 33). Every part left empty shows the main page's version, so nothing changed until someone fills something in.

| # | Section | What's in it |
|---|---|---|
| 1 | Top of the page | Big title (empty = the destination's name), line under the title (empty = the main tagline), text under the photos |
| 2 | Filters | Note only: the chips are the themes the tours on the page use (9.C) |
| 3 | Tours on this page | Arrange only, by drag and drop (9.D) |
| 4 | Box between the tours | As before |
| 5 | Reviews | Section title, review cards |
| 6 | Important information | Section title, its own Best time / How to reach / Weather |
| 7 | Travel guides | Section title, guide cards |
| 8 | Recommended tours | Label dropdown (9.E) |
| 9 | Questions (FAQs) | Section title, questions, callback box |
| 10 | Explore tours nearby | Section title, destination cards |
| 11 | Why choose us | Section title ("Planned by people who live here"), reasons |
| 12 | Explore links | Section title ("More from Meghalaya"), link blocks |
| 13 | Search engines | Google title (empty = "Meghalaya Tour Packages") and description |

- **Travel guide design:** the Tours page now uses the main page's dark one-at-a-time box instead of a row of small cards. The guide cards are **not linked to blog posts** (decision 35).
- **Nearby cards** use the main page's design. A card for `/destinations/kaziranga/` opens Kaziranga's **Tours page** (decision 34); any other link opens as typed.
- **Meghalaya's Tours page nearby cards** were filled with the old tour-package pages: Kaziranga → `/kaziranga-tour-packages/`, Assam → `/assam-tour-packages/`, Guwahati → `/guwahati-tour-packages/`, Arunachal Pradesh → `/arunachal-pradesh-tour-packages/`, Tawang → `/tawang-tour-packages/` (the main page's cards all pointed to `/tours/`).

### C. Admin → Themes: one shared list

- New page **Admin → Themes** (admins only, in the menu under Labels), built like Labels: add, rename, remove, reorder, with a history (decision 36).
- **Starting list:** Meghalaya's 13 old themes with the same ids: Waterfalls, Trekking, Honeymoon, Family, Adventure, Camping, Culture & food, Walks & treks, On the water, Sunrise & views, Village life, Food & culture, After dark. Two pairs are near-duplicates, left for the client to merge (section 10).
- **Add a theme from a tour or experience:** the theme box in "Where this shows" has **New theme + Add theme**; it is saved to the list at once and ticked. Anyone who can edit tours or experiences can do this. A name that already exists (any capitals) is ticked instead of added twice.
- **Renaming** a theme changes it everywhere. **Deleting** one takes it off every tour and experience and its chip from every destination (decision 39).
- **Attractions** keep their own themes inside each destination; their old "Tour themes" box now uses the shared list (not shown on the website yet). *Replaced on 2026-12-15: that box is removed (11.B).*

### D. Tours and experiences choose their destinations

The biggest change (decisions 37, 38, 40): instead of each destination picking tours by hand, **each tour and experience says where it belongs**, once.

**Tour form and experience form → Settings → "Where this tour shows" / "Where this experience shows":**
- **Destinations:** tick boxes (draft destinations marked).
- **Show on the destination's:** Tours page / Things to do page / Both (9.G).
- **Themes:** tick boxes from Admin → Themes, plus Add theme.
- **Labels:** Popular, Recommended, New, Top rated… (moved here; in the experience form they used to be in Top of the page).

**Destination form → Tours page tab → "Tours on this page", and Things to do page tab → "Things to do on this page":**
- **Arrange only.** Adding or removing happens in the tour or experience (tick or untick the destination). Each row has an **Edit ↗** link.
- **Drag and drop:** hold the **⠿** handle and drop the row anywhere; the page scrolls when dragging near the top or bottom edge; Esc cancels. The ⤒ ↑ ↓ ⤓ buttons stay (also the keyboard way). Save keeps the order.
- **New items go to the top** (newest first), marked **"New, not arranged yet"**, until the list is arranged and saved. A **Keep this order** button arranges them where they are.
- Rows are marked "experience" / "tour", "also on the other page" (Show on = Both) and "draft, not shown until published".
- With nothing ticked: a note says where to tick the destination.
- **Filters** cards are notes now: the chips are the shared themes the listed items use, in Admin → Themes order; a theme shows once an item uses it.

**Saving a tour or experience:** a ticked destination that no longer exists, or a deleted theme, comes off quietly (unpublished destinations keep their ticks).

**Admin → Destinations list:** the tour count is the published tours that tick each destination.

**Removed:** the destination's own hand-picked lists (`tours`, `things`), its own tour and things-to-do theme lists (`categories`, `experienceThemes`), the old picker with "Add tours / Add all suggested", and the save check on picked tours. Meghalaya's 87 picked tours and 15 things to do were moved first: each tour and experience got "Meghalaya" and its themes, and Meghalaya keeps its order (`tourOrder`, `thingOrder`).

### E. Rows chosen by label

| Row | Where | Label (dropdown in the destination form) | Starts as |
|---|---|---|---|
| Top tours / Popular … tours | Main, Tours, Things to do, Attractions pages | Main page tab → Top tours | Popular |
| Recommended … tours | Tours page | Tours page tab → Recommended tours | Recommended |
| Top … experiences | Tours, Things to do, Attractions pages | Things to do page tab → Top experiences | Top rated |
| Recommended things to do | Things to do page | Things to do page tab → Recommended things to do | Recommended |

- A row with nothing carrying its label is **hidden**. A deleted label falls back to Popular.
- Each card shows how many items carry the label now ("12 of 87 now").
- A label is shared: a tour labelled Recommended is recommended on every destination it ticks. For a different choice on one destination, make a label of its own on Admin → Labels.
- Before: Recommended tours were the 6 highest rated; Top experiences were the 6 highest rated (or, on the Tours page, every thing to do); Recommended things to do were the whole list in reverse. The tick-box list for Recommended tours (built first that day) was replaced by the label.
- "See all" on the Tours page's Top experiences row now opens the Things to do page.

### F. The Things to do page has its own content

Destination form → **Things to do page** tab, built from the same shared cards as the Tours page tab:

Top of the page (title, empty = "Things to do in Meghalaya"; line under it; intro) · Filters (note) · Things to do on this page (drag and drop) · Top experiences (label) · Reviews · Important information · Travel guides · Recommended things to do (label) · Questions (FAQs) · Explore nearby things to do · Why choose us · Explore links · Search engines.

- Meghalaya's own intro (3 paragraphs), 5 FAQs and callback box were moved into it (from the old `thingsToDo`), checked equal before the old field was removed.
- **Cover photo removed** (decision 42): the page never showed it.
- **Nearby cards** for `/destinations/<other>/` open that destination's **Things to do page**.
- **Travel guides** in the main page's box, like the Tours page.
- Google: empty title = "Things to Do in Meghalaya"; empty description = its first intro paragraph, else the main page's.
- **Numbers under the photos** (decision 46) now describe its things to do: Meghalaya **15 things to do**, **4.7 from 2,533 ratings**, **1–3 days** ("from a few hours to a few days"), **₹400 per person** (was 87 tours, 11,479 ratings, 1–13 days). The Reviews band further down keeps the destination's number (11,479).

### G. Show on: Tours page, Things to do page, or Both

- Every tour and experience has **Show on the destination's: Tours page / Things to do page / Both** (decision 44). It applies to every destination it ticks.
- A **new tour** starts on Tours page, a **new experience** on Things to do page. The old automatic rule (one-day tours also on Things to do) is gone.
- **Popular … tours / Top tours** take every tour and experience with the label, **whatever Show on says** (decision 45). So labelling an experience Popular puts it in that row.
- **Today's data:** the 12 one-day Meghalaya tours that were on Things to do are set to **Both** (Bungee Jumping, Cliff Jumping, Enchanting Shillong Day Trip, Kayaking, Paragliding, Scuba Diving, Lum Er Pyngngad, Shillong One Day Tour, Shillong Sightseeing, Snorkeling, Splendid Meghalaya Day Trip, Zip Lining); other tours on Tours page; the 3 experiences on Things to do page. Meghalaya's pages looked exactly the same afterwards.

### H. The content files and the test database

- **The JSON files are what the client's database gets at launch** (`npm run content:import`). Admin edits that existed only in the test database were copied into them (decision 47): Meghalaya's arranged tour order, attractions and section headings; the 3 experiences' packages and notes; "Camping at Dawki Shnongpdeng"'s Google text and prices; and **every tour's card, including the 87 typed star ratings**, which a full import would otherwise have wiped.
- **Tour files may now carry their own `card`**, and the import keeps it instead of building it from `tour-archive.json`.
- **The import writes the themes list** (`--only settings`). Labels still come only from the code (section 10).
- **Checked:** after the same check the website uses, the files and the test database hold the same content for Meghalaya, all 3 experiences and all 93 tours. The dry run still says "updated" for some, only because the database leaves out empty lists that the import writes as `[]`.
- Changes written straight into the test database show on the website only after a save in the admin, or after up to an hour.

### I. Tested in the admin (test login)

With the test admin, on "Shillong After Dark" (Show on → Both, ticked Popular and Top rated, saved), and compared with "Dawki Crystal River & Mawlynnong Day Trip" (Things to do only, Recommended):

| Label / setting | Where it showed |
|---|---|
| Show on = Both | Tours page list **and** Things to do page list |
| Popular | Popular Meghalaya tours on the Tours, Things to do and Attractions pages, and Top Meghalaya tours on the main page |
| Top rated | Top Meghalaya experiences on the Things to do page (Tours and Attractions pages fixed afterwards to follow it too, then checked: only the Top rated item shows) |
| Recommended | Recommended Meghalaya tours (Tours page) only when on the Tours page; Recommended things to do only when on the Things to do page; Top things to do on the main page |

The experience was put back exactly as before (its change history keeps the two test saves).

### Checks done

Type check clean; lint has no errors (one old warning in the date picker); the full content import dry run passes; all **114** public pages load (home, `/tours/`, `/destinations/`, sitemap, Meghalaya's 5 pages and attraction pages, every tour and experience); logged out, admin pages go to the login and admin saves are refused (401).

### Files changed (2026-12-14)

| Area | Files |
|---|---|
| Ratings | `src/app/tours/[slug]/page.tsx` (Google rating), `src/features/experiences/components/experience-reviews.tsx`, `experience-hero.tsx`, `src/features/experiences/format.ts`, `src/features/destinations/components/hub-stats.ts`, `hub-sections.tsx`, `destination-hero.tsx`, `tour-card.tsx`, `guide-sections.tsx`, `src/features/experiences/components/experience-card.tsx` |
| Sub-pages | `src/features/destinations/sub-page.ts` (new: own-or-main rules for both pages), `src/app/destinations/[slug]/tours/page.tsx`, `experiences/page.tsx`, `attractions/page.tsx`, `page.tsx`, `src/features/destinations/components/handbook.tsx` (used on sub-pages) |
| Themes | `src/content/themes/schema.ts` (new), `src/features/settings/components/themes-editor.tsx` (new), `theme-picker.tsx` (new), `src/app/desk-7q4m9/(panel)/themes/page.tsx` (new), `src/app/api/desk-7q4m9/settings/themes/route.ts` and `add/route.ts` (new), `src/features/settings/server/settings.service.ts`, `settings-admin.service.ts`, `src/content/settings/schema.ts`, `src/config/admin.ts`, `src/features/admin-shell/admin-nav.ts`, `server/nav.ts`, `components/admin-shell.tsx` |
| Where this shows | `src/content/tours/schema.ts`, `src/content/experiences/schema.ts` (`destinations`, `themes`, `showOn`), `src/features/tours/components/editor/tour-editor.tsx`, `src/features/experiences/components/editor/experience-editor.tsx`, both `blanks.ts`, both admin pages, `src/features/destinations/server/where-it-shows.ts` (new: choices and save check), `src/features/tours/server/tours.service.ts`, `src/features/experiences/server/experiences.service.ts`, `src/features/tours/tour-as-experience.ts` |
| Destination | `src/content/destinations/schema.ts` (`toursPage`, `thingsPage`, `tourOrder`, `thingOrder`, new section labels; old picks and theme lists removed), `src/features/destinations/server/destinations.service.ts` (lists from ticks and Show on, Popular list, tour counts), `destination-references.ts`, `src/features/destinations/arrange.ts` (new), `components/editor/arrange-list.tsx` (new: drag and drop), `destination-editor.tsx` (shared sub-page cards), `pickers.tsx` (only the places field left), `blanks.ts`, `destinations-admin.types.ts`, `src/content/labels/schema.ts` (`TOP_RATED`) |
| Import and data | `scripts/import-content.ts` (themes, tour files' own card, simpler destination check), `src/content/destinations/data/meghalaya.json`, 93 tour files, 3 experience files |

---

## 10. What's next

**To decide or build**
1. ~~**Attractions page tab, same treatment** as Tours and Things to do.~~ **Done 2026-12-15 (11.A).**
2. ~~**"Top attractions" row** on the Tours and Things to do pages shows every attraction.~~ **Done 2026-12-15:** each page has its own label dropdown (11.C).
3. **Row titles on the sub-pages are fixed in the code** ("Popular Meghalaya tours", "Top attractions in Meghalaya", "Meghalaya tour packages"…): make them editable like the main page's section titles? *Done for the Attractions page and attraction pages on 2026-12-15 (11.E); the Tours and Things to do pages' rows are still fixed.*
4. **Cabs page tab:** its two intro paragraphs and Google description are fixed in the code, and its FAQs are always the main page's; it could get its own content like the other two sub-pages.
5. **Reviews band on the Things to do page** shows the destination's rating (11,479) while the numbers at the top show its things to do (2,533): keep, or make the band count only its things to do?
6. **Before launch, turn on Google indexing**: every destination page (main, Tours, Things to do, Attractions, attraction pages, Cabs) is still set to "don't show in Google".
7. **Labels aren't in the content import**: labels created in the test admin won't reach the client's database at launch (themes now do).
8. **Merge the near-duplicate themes** on Admin → Themes: "Culture & food" / "Food & culture", "Trekking" / "Walks & treks". Because tours and experiences now share one theme list, some chips appeared on the other page (Tours page: On the water, Sunrise & views, Village life; Things to do page: Family, Adventure, Culture & food); untick or merge to tidy them.
9. **Still only in the test database:** 1 cab page, 6 taxi packages, 1 old-site page (copy into the files?), and the demo tour "custom-meghalaya-package-demo" (keep or delete?).
10. **Cabs clean-up (old phase 4, section 7):** remove the destination's stored cab list and cab themes; decide the cab card order and whether a destination can hide a cab.
11. **Ratings:** the client should confirm the one typed rating, now also sent to Google (decision 31). Google asks that rating markup reflect real reviews, so a typed number backed by only a few review cards may not get stars in Google results.

**To check in the admin (test login)**
12. The destination form's **drag and drop** in both lists, the label dropdowns, and the Tours / Things to do page cards (fill one and look at the page).
13. **Admin → Themes**, and **Add theme** from a tour or experience.
14. The other forms listed in section 7 item 5 (cab page, taxi package, tour, experience, page, blog, home page forms).

**Small things noticed**
15. ~~Meghalaya's main page has a new **"Meghalaya travel itineraries"** section; check that it's wanted.~~ *Kept: on 2026-12-15 its cards got a link to a blog post (11.F).*
16. Tour reviews show no date; `src/features/tours/components/tour-review-list.tsx` is no longer used and can be deleted.
17. The sample Popular ticks, themes and ratings (5.I) are still sample values for the client to replace.

---

## 11. What changed on 2026-12-15: the Attractions page

The decisions are 48–55 in section 3. Built in five phases; after each one the type check and lint passed, the content import's dry run accepted Meghalaya's file, and Meghalaya's Attractions page and an attraction page (Double Decker Root Bridge) were compared before and after. **Not yet checked while logged in to the admin**: the new cards were checked by the type check only.

### A. The Attractions page has its own content (phase 1)

Destination form → **Attractions page** tab, top to bottom, built from the same shared cards as the Tours and Things to do tabs:

| # | Section | What's in it |
|---|---|---|
| 1 | Top of the page | Big title (empty = "The 8 must-visit attractions in Meghalaya", counting the attractions), line under the title, intro |
| 2 | Top experiences & Popular tours | Titles only (E); the rows follow their labels |
| 3 | Filters | The destination's attraction themes (B) |
| 4 | Attractions | The attractions, plus the "tourist places" title and two titles for each attraction's own page (E) |
| 5 | Itineraries | The itineraries (with their blog link, F) and this page's row title |
| 6 | Reviews | Section title, review cards |
| 7 | Important information | Section title, its own Best time / How to reach / Weather |
| 8 | Travel guides | Section title, guide cards |
| 9 | More tours | Label dropdown and row title (C) |
| 10 | Questions (FAQs) | Section title, questions, callback box |
| 11 | Explore nearby places to visit | Section title, destination cards |
| 12 | Why choose us | Section title, reasons |
| 13 | Explore links | Section title, link blocks |
| 14 | Search engines | Google title (empty = "Places to Visit in Meghalaya") and description (empty = this page's first intro paragraph, else the main page's) |

- **Empty = the main page's**, as on the other two pages. Meghalaya's own attractions intro (3 paragraphs), 4 FAQs and callback box carried over unchanged.
- **Cover photo removed:** the page never showed it. It was dropped from `meghalaya.json`; the test database's copy is ignored and goes on the next save.
- **Nearby cards:** a card for `/destinations/kaziranga/` opens Kaziranga's **Attractions page**.
- **Travel guides** use the main page's dark one-at-a-time box instead of a row of small cards, like the other sub-pages. This was the only visible change on Meghalaya's page.

### B. One theme box per attraction (phase 2)

- Each attraction keeps only **"Attraction themes"**, chosen from the destination's own list on the Attractions tab (Meghalaya: Waterfalls, Living root bridges, Rivers & lakes, Viewpoints, Sacred forests). These are the filter chips.
- The **"Themes" box** (from Admin → Themes, never shown on the website) is removed, with its ticks: e.g. Double Decker Root Bridge's "Trekking, Adventure". Removed from Meghalaya's 8 attractions in `meghalaya.json`; the test database drops them on the next save.
- The destination editor no longer loads the shared theme list (nothing in it uses it now).

### C. Rows chosen by label (phase 3)

| Row | Where | Label (dropdown) | Starts as |
|---|---|---|---|
| Top attractions in … | Tours page | Tours page tab → Top attractions | Popular |
| Top attractions in … | Things to do page | Things to do page tab → Top attractions | Popular |
| More … tours | Attractions page | Attractions page tab → More tours | Recommended |

- Each card shows how many items carry the label now, and a row with none is **hidden**.
- Old saved destinations need no change: the new choices start at the values above.
- **Meghalaya today:** Top attractions still shows all 8 (all carry Popular). More Meghalaya tours went from **66 tours to 12**, the same 12 as the Tours page's "Recommended Meghalaya tours" row. All 12 are one-day activities and day trips (Scuba Diving, Zip Lining…), because Recommended is still a sample label (5.I).

### D. Attraction pages follow the Attractions page (phases 1 and 4)

Each attraction's page (`/destinations/<destination>/attractions/<name>/`) takes its **FAQs, callback box, nearby cards and Why choose us** from the Attractions page tab, each falling back to the main page's. Meghalaya's nearby cards all point to `/tours/`, so nothing on its attraction pages changed.

### E. Editable row titles (phase 5)

Each box shows today's title greyed; empty keeps it.

| Title | Page | Edited in (Attractions page tab) |
|---|---|---|
| Top Meghalaya experiences | Attractions page | Top experiences & Popular tours |
| Popular Meghalaya tours | Attractions page | Top experiences & Popular tours |
| Meghalaya tourist places | Attractions page | Attractions |
| Best Meghalaya travel itineraries | Attractions page | Itineraries |
| More Meghalaya tours | Attractions page | More tours |
| More places to visit in Meghalaya | Each attraction's page | Attractions → On each attraction's own page |
| Questions about places to visit in Meghalaya | Each attraction's page | Attractions → On each attraction's own page |

"Tours and experiences that visit …" stays automatic: it names each attraction.

### F. Also changed in the forms

- **Itinerary blog link** (destination form → Attractions page tab → Itineraries): each itinerary has a **Blog post** dropdown (drafts marked). With a post picked, the card shows **"Read full itinerary →"** on every page the itineraries show; with none, or a post that is a draft or deleted, no button.
- **Experience form → Packages → Prices:** per-person packages have **"Price for: Adult / Child"** on each price. The experience booking form now asks **Adults** and **Children** like the tour form and prices them with these; left empty, the price's name decides ("Adult…", "Child…"), and with no child price children pay the adult price. Experience bookings now save adults and children separately.

### Files changed (2026-12-15)

| Area | Files |
|---|---|
| Attractions page content | `src/content/destinations/schema.ts` (`attractionsPage` in the shared sub-page shape, plus `rows`; new section labels `toursAttractions`, `thingsAttractions`, `attractionsTours`; attraction `categories` removed), `src/features/destinations/sub-page.ts` (third page kind, `attractionRowTitles`), `src/app/destinations/[slug]/attractions/page.tsx`, `attractions/[place]/page.tsx`, `tours/page.tsx`, `experiences/page.tsx`, `src/features/destinations/server/destinations.service.ts` |
| Destination form | `src/features/destinations/components/editor/destination-editor.tsx` (Attractions tab cards, label cards, title boxes, blog dropdown), `blanks.ts`, `src/app/desk-7q4m9/(panel)/destinations/[id]/page.tsx` and `new/page.tsx` |
| Itinerary blog link | `src/features/destinations/components/hub-sections.tsx` (card button), `destinations.service.ts` (published posts only, post list for the dropdown) |
| Booking forms | `src/features/bookings/components/guest-fields.tsx` (new, shared Adults / Children boxes), `src/features/tours/components/tour-booking.tsx`, `src/features/experiences/components/experience-booking.tsx`, `package-picker.tsx`, `src/features/experiences/pricing.ts`, `src/content/experiences/schema.ts` (`who`), `src/features/experiences/components/editor/experience-editor.tsx`, `src/features/bookings/bookings.schema.ts`, `src/features/bookings/server/bookings.service.ts` |
| Data | `src/content/destinations/data/meghalaya.json` (cover photo and attraction `categories` removed) |
