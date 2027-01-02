# Kajaawa website: client requests from the 31 December 2026 meeting

This document lists every change the client asked for in the video meeting of 31 December 2026 (first 55 minutes and 15 seconds), and where each one stands.

**Status as of 2 January 2027**

| | Requests |
|---|---|
| Built and checked on the local copy, **not live yet** | 19 |
| Still to do | 1 |
| Waiting for the client's samples | 2 |
| **Total** | **22** |

**Important:** the 19 finished changes are not on www.kajaawa.com yet. They still have to be committed and deployed. See [Before and after going live](#before-and-after-going-live).

How to read this document:

- **Video** is the time in the recording where the client talks about it.
- The meeting was in Hindi and was translated by software, so a few details may be slightly off. Places where the meaning was unclear are marked.
- **Admin** means the website's staff panel.
- **Send query** is the button that sends a question to the office. **Book now** is the button that leads to online payment.

---

## Overview

| No. | Request | Video | Status |
|---|---|---|---|
| 1 | Home page icons centred above their names on phones | 3:00 | Done |
| 2 | Upload your own home page icons | 3:25 | Done |
| 3 | A page listing all attractions | 10:32 | Done |
| 4 | A page listing all things to do | 14:42 | Done |
| 5 | Taxi packages page at its own address | 12:49 | To do: staff must publish packages |
| 6 | Tour dates without places open Send query | 15:46 | Done |
| 7 | "Tour not available now" option | 20:10 | Done |
| 8 | Several destinations for one attraction | 21:28 | Done |
| 9 | Attraction place line: typed place with a pin | 24:27 | Done |
| 10 | Show staff what is still missing while saving | 5:55 | Done |
| 11 | Cleaner photo addresses | 25:53 | Done |
| 12 | Breadcrumb on phones shows every step | 5:04 | Done |
| 13 | Taxi package details on one line on phones | 30:54 | Done |
| 14 | Reloading a page keeps your position | 35:14 | Done |
| 15 | Cab calendar: Done button always visible | 51:12 | Done |
| 16 | Pay button stuck after coming back from payment | 41:26 | Done |
| 17 | Shorter hold for unpaid bookings | 44:15 | Done, one setting to change on the live site |
| 18 | New wording for the booking email | 45:39 | Done |
| 19 | Google error on a tour's product data | 8:01 | Done |
| 20 | Old numbered tour list pages in Google | 47:30 | Done |
| 21 | Price breakup with an (i) button | 33:10 | Waiting for the client's sample |
| 22 | Cleaner price bar on phones | 34:41 | Waiting for the client's sample |

---

## Done (not live yet)

### 1. Home page icons on phones
- **The client wanted:** each icon centred above its name, and the row lined up with the search bar.
- **Now:** icons are centred, and the first name starts in line with the search icon inside the bar.

### 2. Upload your own icons
- **The client wanted:** to use their own icons instead of only the 16 built-in ones.
- **Now:** in Admin → Home page → Icon links under the search, each link has "Your own icon (optional)", with Upload and Choose from gallery. Removing the picture brings the built-in icon back.
- **Good to know:** a square PNG or WebP with a transparent background, about 200 × 200, works best. SVG files are not accepted. An uploaded icon keeps its own colours.

### 3. All attractions page
- **The client wanted:** a page at `/attractions/` with place cards on top, each opening that destination's attractions, and a mixed list of all attractions below.
- **Now:** the page is built like `/tours/`. Each attraction is listed once, also when it is in several destinations, and destinations take turns so the first rows are mixed.
- **Admin:** Admin → Home page → all attractions (/attractions/): titles, order of the cards, own sections and the Google texts.
- **Good to know:**
  - The address shows "page not found" until at least one attraction is published. After that the page appears by itself.
  - Google may list it once this is live. See [Found during the work](#found-during-the-work-not-raised-by-the-client).

### 4. All things to do page
- **The client wanted:** the same kind of page for things to do and experiences.
- **Now:** the page is at `/things-to-do/`, with destination cards on top and every thing to do below. It lists the tours and experiences that tick "Things to do page" and a published destination, each once.
- **Admin:** Admin → Home page → all things to do (/things-to-do/), with the same settings as number 3.
- **Good to know:** as with number 3, it shows "page not found" while there is nothing to list. Google may list it once this is live.
- **To confirm with the client:** the address `/things-to-do/`. It is easy to change before going live.

### 6. Tour dates without places
- **The client wanted:** an empty date should still be clickable and let the customer send a query. "No limit" should go.
- **Before:** a package with no dates filled in could be booked without any limit. Once some dates were filled in, all other dates could not be clicked.
- **Now:**
  - Date with places filled in: the customer can book and pay.
  - Empty date, full date or too many people: the form explains why and shows Send query. The customer doesn't have to type their details again.
  - Package with no dates filled in at all: the tour page shows Send query.
- **Also changed:** the separate "Book online" tick on tours was removed, because having two settings was confusing. The filled dates alone decide now. Taxi packages still have their own tick.

### 7. "Tour not available now"
- **The client wanted:** to stop a tour for a while without removing its page, so its place in Google isn't lost.
- **Now:** in Admin → Tours → a tour → Inventory, staff tick "This tour is not available now" and can add a message, such as "Closed for the monsoon". The page stays published, the message shows under the title, and the booking buttons are replaced by "Not available now".
- **Good to know:**
  - The price stays in the data sent to Google, marked as out of stock.
  - Tour cards on list pages do not show that a tour is closed yet.

### 8. Several destinations for one attraction
- **The client wanted:** one attraction, such as Elephant Falls, shown in Shillong, Meghalaya and India, with the choice changeable after saving.
- **Before:** only one destination, locked after the first save.
- **Now:** in Admin → Attractions → an attraction → Settings, staff tick as many destinations as needed and can change them at any time. The attraction is listed in all of them but keeps one page and one address, so Google sees no duplicates.
- **Main destination:** one ticked destination is the main one. It decides the breadcrumb, for example Home › Destinations › Shillong › Places to Visit › Elephant Falls. The closest place is usually the best choice. The same dropdown in the tour and blog forms was made clearer too.

### 9. Attraction place line
- **The client wanted:** only the place typed by staff, with a green location pin.
- **Before:** the destination's name was added automatically, such as "Shillong, Meghalaya".
- **Now:** exactly what staff type is shown, with the pin.

### 10. Show what is still missing
- **The client wanted:** a small, gentle list in the admin forms of what is not filled in yet, such as the Google title, description or tags. Saving must still be allowed.
- **Now:** tours, attractions, destinations, blog posts, cab pages, taxi packages and old-site pages have a "still missing" label near Save. It opens a list with two parts, "Needed before publishing" and "Good to add", each form with its own list. Clicking a line goes to its field.
- **Saving:** a draft can be saved half-filled, with only its title (or name) and address. Publishing still needs the required fields, and so does saving a page that is already published.

### 11. Cleaner photo addresses
- **The client wanted:** the width and height at the end of one clean address, instead of in the file name.
- **Now:** smaller copies are asked for as `photo.jpg?w=768&h=473` instead of `photo-768x473.jpg`. The full photo's address is unchanged, and the old addresses keep working.
- **Server:** the nginx rule was added and tested on kajaawa.com and tripnova.tech on 2 January 2027, before the website code. Steps and how to undo it: `dev/nginx-photo-sizes/README.md`.

### 12. Breadcrumb on phones
- **The client wanted:** all steps visible, scrolling sideways when they don't fit.
- **Now:** the whole breadcrumb shows when it fits. When it does not, only one step hides behind "…" (tap it to see it), and if that is still too long the line scrolls sideways.

### 13. Taxi package page on phones
- **The client wanted:** Days, Pickup and Drop on one line that scrolls sideways, and no black background behind the number of days.
- **Now:** all three are on one line in the same plain style, and the line scrolls sideways when it does not fit.

### 14. Reloading keeps your position
- **The client wanted:** the page to stay where the visitor was after a reload.
- **The cause:** the browser sometimes restored the position while only the loading screen was there, so the page ended at the top. It depended on the page and the speed, so it did not happen every time.
- **Now:** the page returns to the same place. If the visitor scrolls or touches the page meanwhile, it leaves them alone.

### 15. Cab calendar on laptops
- **The problem:** the Done button was hidden below the screen, so the chosen date was not saved.
- **Now:** the calendar is smaller and Done is always visible.

### 16. Pay button stuck on "Opening payment…"
- **The problem:** after going to the payment page and pressing Back, the button could not be used again.
- **Now:** the button works again. If the customer changed something, such as the date, they pay for the new booking and not the old one.

### 17. Hold time for unpaid bookings
- **The client wanted:** 15 minutes instead of 20.
- **Now:** 16 minutes. The payment company, Cashfree, needs more than 15 minutes, so 16 is the lowest possible.
- **Still needed:** the live site keeps its own value, so it must be changed there by hand. See [Before and after going live](#before-and-after-going-live).

### 18. Booking email to the customer
- **The client wanted:** "Payment Received – Your Booking Is Being Processed" instead of "Booking confirmed".
- **Now:** the heading, subject and opening line say this for cabs, taxi packages, tours and experiences.
- **Open question:** the web page shown after payment and My bookings still say the booking is confirmed. The client only mentioned the email.

### 19. Google product data error
- **The problem:** Google Search Console reported an error for the Krang Suri camping tour, because its page was marked as a product but had no price, review or rating. Seven other tours had the same gap.
- **Now:** a tour without a price, review or rating is marked as a trip only, not a product. It becomes a product again by itself once staff add a price or a review.
- **After going live:** in Search Console, open the error and press "Validate fix".
- **Still useful:** add real prices or reviews to these 8 tours, so Google can show them: Camping in Krang Suri, Camping in Nongriat, Paragliding in Nongjrong, Snorkeling in Dawki, Kaziranga weekend tour, Assam Meghalaya tour with Kaziranga, Meghalaya tour with Cherrapunji, Mesmerizing Assam and Meghalaya tour.

### 20. Old tour list pages in Google
- **The problem:** `/tours/page/2/` to `/tours/page/10/` came from the old site and showed the same list as `/tours/`. Search Console listed page 2 as "Duplicate, Google chose different canonical than user".
- **Now:** they send visitors and Google to `/tours/` permanently, and they are no longer in the sitemap.
- **After going live:** Search Console will move them to "Page with redirect". That is normal, not an error.

---

## Still to do

Size is an estimate: **small** is a change in one or two places, **medium** touches several parts, **large** affects the whole site.

### 5. Taxi packages page (no coding needed)
- **The client wants:** taxi packages at their own address, `/taxi-packages/`, not under cabs.
- **Today:** the page exists, but the live site says "No taxi packages yet".
- **Needed:** staff publish taxi packages in Admin → Taxi packages.

---

## Waiting for the client

| No. | Request | What is needed |
|---|---|---|
| 21 | **Price breakup:** an (i) button beside the price, showing base price, platform fee and GST | A sample from the client, and the exact fees and GST to show |
| 22 | **Price bar on phones:** a cleaner design for the bar at the bottom of tour pages | A sample design from the client |

---

## Discussed, no change needed

| Video | Topic | Answer |
|---|---|---|
| 0:16 | robots.txt blocks "API" addresses | This is correct. It only covers the site's own internal addresses |
| 4:23 | Home icons scroll sideways when there are many | Already worked |
| 8:20 | Google says cab search result pages are blocked | Intended. Search result pages should not be in Google |
| 27:30 | Extra numbers after a photo's address | Only in the admin gallery, not on public pages |
| 32:20 | The same photo in every itinerary day | Only a sample in the admin preview, not on the website |
| 36:31 | Cancel request in My bookings | Already built. It shows for upcoming confirmed bookings only |
| 38:46 | ₹1.01 charged instead of ₹1 | The extra is Cashfree's own fee. The email showing it comes from Cashfree |

---

## Found during the work, not raised by the client

**New pages were hidden from Google: fixed on 2 January 2027, not live yet.** The destination, attraction, theme and taxi package pages told Google not to list them. This was added while they held sample content, and was never removed.

- **Now:** Google may list all of them, and the new `/attractions/` and `/things-to-do/` pages. `/taxi-packages/` stays hidden only while no package is published.
- **Also fixed:** `/taxi-packages/` told Google that its main address was the home page. It now names its own address.
- **Checked:** the live Meghalaya pages hold real text, no sample content.
- **From now on:** every page published on the live site can appear in Google, so don't publish test pages there.

---

## Before and after going live

These changes need no database migration.

**Before deploying**

1. Commit the changes. Just before deploying, run `node scripts/check-photo-sizes.mjs`; it must say READY.
2. Run `node scripts/list-tours-tick-change.mjs` in the project folder. It only reads the live site and lists the tours whose button will change.
   - On 1 January, no tour would start taking payments by surprise.
   - "Camping in Sohbar" would change from Book now to Send query, because it has no dates filled in. To keep Book now, fill its dates first.

**On the live site**

3. In Admin → Cab fares → Settings → Payment, set "Hold an unpaid booking (minutes)" to **16** and save. This can be done at any time.

**After deploying**

Restart the worker together with the site. It sends the booking emails, so the old wording stays until it restarts. Then check once:

4. On a phone, start a booking, go to the payment page and press Back. The Pay button should work again.
5. Send one query for a tour date without places. It should arrive in Admin → Enquiries and by email.
6. Make sure the next real booking sends the new email wording.
7. Open a tour page: its photos must show, with `?w=…&h=…` in the addresses of the smaller ones.
8. In Search Console, inspect the Meghalaya destination page and press "Request indexing".

---

## Suggested order for the remaining work

1. Put the finished changes live.
2. Start numbers 21 and 22 when the client sends the samples.
