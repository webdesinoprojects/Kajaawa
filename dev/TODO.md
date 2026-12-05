# Client notes — 2026-12-01

Source: handwritten notes (4 photos, WhatsApp 2026-12-01). `(?)` = unclear, ask the client.
Work through one page at a time; tick items as they ship.

## Page 1 — SEO / go-live checklist

- [x] 1. `.htaccess` redirects — old file has only 2 redirects (both already in proxy.ts). Copy its 5 `deny from` IP lines into the new app's .htaccess at the switch
- [x] 2. `robots.txt` — now also blocks /wp-admin/ (like the old one); sitemap_index.xml redirects to /sitemap.xml
- [ ] 3. Admin route — LATER (with the admin panel): not /admin or any obvious name; use a non-guessable path
- [ ] 4. non-www → www, http → https (at the switch: Cloudways HTTPS toggle + host rule in .htaccess)
- [ ] 5. Sitemap + internal linking between pages — sitemap done; interlinking = ongoing content work
- [x] 6. Lazy load images — all images lazy except the first/hero one; deprecated `priority` → `preload`
- [x] 7. Breadcrumbs — every page has breadcrumb markup (added to /tours/)
- [x] 8. Spam filter — honeypot + rate limit already existed; added a time trap (< 2.5 s = bot, silently dropped)
- [x] 9. Schema — tours: Product+TouristTrip with price range; stars only from reviews printed on that page. Google's 4.9/563 NOT in markup (against Google rules) — can be shown visibly instead
- [x] 10. Old URLs kept — dev/old-urls-check.csv: 188 same URL, 2 redirects (as on the old site), 0 broken

## Page 2 — SEO + site-wide UI

- [x] 11. GMB → business markup (name/address/phone exactly as the Google listing) on home + the 3 Shillong taxi pages. TODO: add the Google Maps link as `sameAs` once we have it
- [ ] 12. Image URLs changed — old image URLs must work exactly (copy wp-content/uploads to the server)
- [x] Home — desktop panorama is now the client's mountain video (rotated to landscape, ~0.5 MB WebM / 0.6 MB MP4, poster image; phones never download it)
- [x] Site search (header magnifier → drawer from top). Searches destinations, attractions, tours, cabs, taxi packages, guides, blog. A destination or a place in it (Shillong, Cherrapunji…) puts the destination first; Enter opens it. Static list for now → search server later (with the backend)
- [x] Header — "Destinations" added (opens Meghalaya while it's the only one; becomes a list when more are published). Phones: "Home" hidden (logo = home) so it fits down to 320 px
- [x] Hover effects — subtler everywhere (photo zoom 1.02, lifts 1px, arrow nudge halved). Phones never show hover
- [x] Tour pages — "Send Enquiry" now in the floating bar on tablet/desktop too (was phones only), so it's one click away while scrolling
- [x] Tour page photos — tap opens the full-screen viewer (was not clickable). Phone Back closes the viewer in one press (also fixes page 4 "2 steps back"); stacked popups close one at a time
- [x] Cab pages — "Send Enquiry" removed from the bottom bar (cabs, cab search, taxi packages, taxi pages, destination cabs); WhatsApp + Call stay
- [x] Home hero photos — redesigned as a sharp landscape grid (Laitlum, Dawki, Wei Sawdong), no labels

## Page 3 — Cabs

- [x] Modify search button not working — fixed (Back-button handling raced the new search); now "Edit" on the results bar
- [ ] "Pay 550 → 2 top not animating" (?) — get a screenshot
- [x] Sightseeing taxi results — grid, two per row on phones (3–4 on desktop)
- [x] Taxi packages — one place's packages shown; other places as buttons, tap to see theirs
- [ ] Make the cab UI comfortable/better, like MakeMyTrip / Savaari — started: One Way / Round Trip cards, swap button, full-screen city picker on phones, slim results bar with Edit, compact cab rows (price right, category band)
- [x] Edit button not working — fixed (Review → Edit opens the search and stays open)
- [ ] "Please Note" section — change it (?) what exactly
- [x] Cab pages — removed the features strip (Clean & Maintained Cars …)

## Page 4 — Tour + attraction pages

- [x] Tour page phone — opened gallery image needs 2 Back presses; should be 1 (fixed on page 2)
- [x] Book Now → select package → Book Now flow — bottom bar + price box always say "Book now": takes you to pick a package, the package's "Book now" opens the form
- [x] Package pricing on the right side — package cards: tick + name left, price right
- [x] Reviews — "Show more" now lands on the first new review, not the first review
- [x] Rating (4.8) — already below the title (phone + desktop); ask for a screenshot if they see it elsewhere
- [x] Travel itinerary section — smaller: tighter spacing, smaller text, stop photos are small thumbnails
- [x] Attraction pages — images smaller: row of small tiles on desktop, smaller cards on phones
