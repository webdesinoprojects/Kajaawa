# Hotels: admin and data

Written 16 Dec 2026. The hotels tour and experience packages stay at are one shared list on
**Admin → Hotels**. Each hotel is entered once, with its photos, and every package that stays
there shows them. Not deployed yet; nothing is committed.

## What was built (16 Dec 2026)

1. **Admin → Hotels** (menu, under Attractions): the list (A–Z, search, All / Published / Draft,
   a "Photos" column) and an editor for each hotel.
2. **The list was made from the tours' typed hotel lines**: 98 hotels, each published with no
   photos yet. The unclear names were checked first (HOTELS_REVIEW.md).
3. **Tours and experiences pick hotels** from the list at each stop of a package, instead of
   typing them. All 63 tours with stays and the one experience with stays were linked.
4. **Tour and experience pages**: in Stays, a hotel with photos is a card that opens a pop-up
   (photos, description, facilities). A hotel without photos shows as its name, as before.

## A hotel (Admin → Hotels)

| Field | What it is | Where it shows |
|---|---|---|
| Name | e.g. "Hotel Blue Pine" (without "or similar") | Card, pop-up, the stay line |
| Place | The town, e.g. "Shillong" | Pop-up; the tour editor offers a stop's own place's hotels first |
| Type | Hotel, Resort, Guest house, Homestay or Camp | A small tag on the card and pop-up |
| Stars | 1–5, optional (most homestays and camps have none) | Card and pop-up |
| Cover photo | The photo on its card; first in the pop-up | Card, pop-up |
| More photos | Up to 20 more | Pop-up gallery and full-screen viewer |
| Description | 2–3 lines, up to 600 characters | Pop-up |
| Facilities | Ticks: Wi-Fi, Parking, Restaurant, Hot water, Room heater, Valley view, Bonfire, Attached bathroom | Pop-up |
| Status | Published or Draft | Draft = shown as its plain name only |

- **New hotels start as Draft.** The 98 made from the tours are Published.
- **Each hotel has a fixed address** made from its name when added (e.g. `hotel-blue-pine`).
  Packages store that, so renaming a hotel changes it on every tour and never breaks a link.
- **"Used in N tours"** on each hotel's screen lists the tours and experiences that stay there,
  with the package and place, each linking to its editor.
- **Permissions:** the tours ones (tours:view to see, tours:edit to change).
- **The facilities list is fixed** in `src/content/hotels/schema.ts` (`HOTEL_FACILITIES`); ask to add one.
- There is no delete button yet. A hotel nobody uses can stay as a Draft.

## Linking a hotel to a tour or experience

- **Tours:** Admin → Tours → (tour) → **Packages, prices & hotels** → a package → a stop:
  - **Place**: the town of the stop.
  - **Hotels**: type a few letters; that place's hotels come first. Picked hotels show as chips,
    in the order picked (the order on the page); ✕ removes one. A chip says "(no photos yet)" or
    "(draft)" when it will show as a plain name. "Add a hotel to the list ↗" opens Admin → Hotels.
  - **"or similar"**: on by default; the page adds "or similar" after the hotels.
- **Experiences:** Admin → Experiences → (experience) → a package → **Stays**: the same, plus
  **Nights** (e.g. "Shillong · 2 nights").
- **On save**, every picked hotel must still be on the list ("No hotel … on Admin → Hotels.
  Remove it and pick another."), and repeats are dropped.
- A stop saved before the hotel list, with no hotel picked, shows its old typed line in the
  editor ("Typed before the hotel list: …") and on the page, until hotels are picked.

## What a visitor sees (tour and experience pages → Stays)

For the selected package, one block per stop ("SHILLONG · 2 NIGHTS"):

- a **card** for each picked hotel that is Published and has a cover photo: the photo (with
  "N photos" when there are more), the name, the type tag and stars. A click opens the **pop-up**:
  - computers: a panel from the right; phones: a sheet from the bottom (the booking box's drawer);
  - a swipeable row of its photos (a tap opens them full screen), type, stars and place, the
    description, and the Facilities list. Phone Back or ✕ closes it;
- the **other picked hotels as plain names**, then "or similar" when ticked;
- a stop with no hotel picked: its typed line, as before.

On phones the cards of a stop scroll sideways.

## Where the data is

- **Database:** the `hotels` table (migration `20261216180000_hotels`): `slug`, `status`, `name`
  and `place` as columns, the rest as `content`. A tour's stop (`price.tiers[].stays[]`) stores
  `hotels` (hotel addresses, in order) and `similar`; an experience's stay
  (`packages[].hotels[]`) the same, beside `nights`.
- **Repo files:** `src/content/hotels/data/<address>.json` (98), and the links in
  `src/content/tours/*.json` and `src/content/experiences/data/*.json`.
- **Import:** `npm run content:import -- --only hotels` (it runs before tours in a full import).

### Code

| What | File |
|---|---|
| The hotel's fields, types, facilities | `src/content/hotels/schema.ts` |
| Admin list, editor screens | `src/app/desk-7q4m9/(panel)/hotels/`, `src/features/hotels/components/hotel-editor.tsx` |
| Admin save, publish, "Used in" | `src/features/hotels/server/hotels.service.ts`, `src/app/api/desk-7q4m9/hotels/` |
| The picker | `src/features/hotels/components/hotel-picker.tsx` (used in the tour and experience editors) |
| Checking picks on save | `src/features/hotels/server/hotel-links.ts` (`linkStops`), called by the tour and experience saves |
| What pages read | `src/features/hotels/server/hotels.read.ts` (`stayHotels`, cached, tag `hotels`) |
| Stays cards and pop-up | `src/features/hotels/components/stay-list.tsx` |
| The switches (already run) | `scripts/switch-hotels.ts`, `scripts/switch-experience-hotels.ts` |

## How the list was made (already done, 16 Dec 2026)

`scripts/switch-hotels.ts` read every tour's typed lines ("Hotel Blue Pine/ Sky View Guest
House/ Similar") and, with the answers in HOTELS_REVIEW.md:

- names differing only in capitals, spaces, dots or dashes became one hotel; lines naming
  several hotels were split; "Similar" / "Simila" became the stop's "or similar";
- the spelling variants in the review (e.g. "Abobe of clouds" → Abode of Clouds) were merged, and
  two more found while switching (IORA The Retreat, Resort Borgos);
- each hotel's place is where it is listed most, with the review's answers (the two Kajaawa
  camps at Shnongpdeng, Betelnut Resort at Dawki, Hotel Centre Point as two hotels: Tezpur and
  Shillong); the stop place "Shnongpdend" became "Shnongpdeng";
- the type was guessed from the name (camp, homestay, guest house / lodge, resort / retreat /
  cottage, else hotel). Correct any on the hotel's screen;
- three old tour files had a package's first stop stuck in the package's name; it was written
  back as a normal stop (the site already read it that way).

Result: 98 hotels; 534 of 535 stops linked (the last one only says "Similar").

`scripts/switch-experience-hotels.ts` then pointed the 3-Day Shillong, Cherrapunji & Dawki
Private Escape's four stays at Hotel Polo Tower, Polo Orchid Resort, Hotel Rainbow and Cordial
Lodge, dropped the stays' sample photos (they showed lakes and falls, not the hotels), and gave
those four hotels the stars the experience had (4, 4, 3, 3).

Still open from the review: "Breiancy Holiday Inn" / "Briency Homestay" and the two "Smoky …"
resorts in Cherrapunji were kept as separate hotels; say if either pair is one place.

## Until deploy

The live site on Hostinger runs older code on the same database. It doesn't read the `hotels`
table, so it shows each stop's **typed line**. That line is kept in step:

- the switch left every typed line as it was (only the "Shnongpdend" place was corrected);
- every tour save rewrites a stop's line from its picked hotels ("Hotel Blue Pine / Sky View
  Guest House / Similar");
- every experience save rewrites a stay's `name` ("Hotel Polo Tower or similar") and `stars`
  (its first hotel's), and drops its own photos.

**Don't edit tours or experiences in the live admin before deploying:** its older code would
drop the hotel picks on save. See TODO.md for the deploy steps and the clean-up after.
