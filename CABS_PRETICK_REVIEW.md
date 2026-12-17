# Cab pre-tick: review list

Made 17 Dec 2026 by `scripts/switch-cab-destinations.ts` (already run on the test database and the repo files). It ticked what the old "Places" matching gave, so the website looks the same as before. Delete this file when you have checked it.

**What was ticked.** Meghalaya was ticked on a cab page, route, airport transfer, package or hourly city when its trip starts or ends at one of Meghalaya's 15 places (Shillong, Shillong Airport (Umroi), Cherrapunji, Dawki, Mawlynnong, Laitlum, Nongriat, Nongjrong, Mawsynram, Shnongpdeng, Krang Suri, Sohbar, Mawphlang, Umiam, Root Bridge). Cab pages also got their one trip type: their own "Cab type", else the one Cab fares gave them.

**Totals:** 32 records changed: 14 cab pages (10 ticked on Meghalaya, 4 only given a trip type), 7 routes, 5 airport transfers, 5 packages and 1 hourly city. 10 records are left with no destination (section 2).

## Worth a look first

- **Kaziranga ⇄ Shillong cabs on Meghalaya.** *Kaziranga → Shillong* and *Shillong → Kaziranga* (cab pages and routes) are on Meghalaya only because one end is Shillong. If they belong on an Assam page instead, untick Meghalaya on them (Cab pages → Where this cab shows; Cab fares → Routes).
- **Guwahati cabs also count.** *Guwahati → Shillong*, *Guwahati → Cherrapunji*, the Guwahati Airport transfers and the two packages starting at Guwahati Airport are on Meghalaya because the other end is in Meghalaya.
- **Types.** Two cabs have "Day sightseeing" (Shillong → Cherrapunji, Shillong → Dawki), one "Shared cabs", one "Group travel" (Tempo Traveller in Shillong). The rest are Outstation or Airport transfers. Change any on its cab page → Where this cab shows → Trip types.

## 1. Ticked

### Cab pages

| Record | Trip | Ticked | Trip type |
|---|---|---|---|
| guwahati-airport-to-shillong-cabs | Guwahati Airport → Shillong | meghalaya | airport |
| guwahati-to-cherrapunji-cabs | Guwahati → Cherrapunji | meghalaya | outstation |
| guwahati-to-kaziranga-cabs | Guwahati → Kaziranga | — | outstation |
| jorhat-to-kaziranga-cabs | Jorhat → Kaziranga | — | outstation |
| kaziranga-to-shillong-cabs | Kaziranga → Shillong | meghalaya | outstation |
| shillong-to-cherrapunji-cabs | Shillong → Cherrapunji | meghalaya | sightseeing |
| shillong-to-dawki-cabs | Shillong → Dawki | meghalaya | sightseeing |
| shillong-to-guwahati-airport-cabs | Shillong → Guwahati Airport | meghalaya | airport |
| shillong-to-guwahati-cabs | Shillong → Guwahati | meghalaya | outstation |
| shillong-to-guwahati-shared-cabs | Shillong → Guwahati | meghalaya | shared |
| shillong-to-kaziranga-cabs | Shillong → Kaziranga | meghalaya | outstation |
| tempo-traveller-in-guwahati | Guwahati | — | hourly |
| tempo-traveller-in-shillong | Shillong | meghalaya | groups |
| urbania-in-guwahati | Guwahati | — | hourly |

### Routes (Cab fares)

| Record | Trip | Ticked | Trip type |
|---|---|---|---|
| guwahati-to-cherrapunji | Guwahati → Cherrapunji | meghalaya |  |
| guwahati-to-shillong | Guwahati → Shillong | meghalaya |  |
| kaziranga-to-shillong | Kaziranga → Shillong | meghalaya |  |
| shillong-to-cherrapunji | Shillong → Cherrapunji | meghalaya |  |
| shillong-to-dawki | Shillong → Dawki | meghalaya |  |
| shillong-to-guwahati | Shillong → Guwahati | meghalaya |  |
| shillong-to-kaziranga | Shillong → Kaziranga | meghalaya |  |

### Airport transfers (Cab fares)

| Record | Trip | Ticked | Trip type |
|---|---|---|---|
| guwahati-airport-cherrapunji | Guwahati Airport ⇄ Cherrapunji | meghalaya |  |
| guwahati-airport-dawki | Guwahati Airport ⇄ Dawki | meghalaya |  |
| guwahati-airport-shillong | Guwahati Airport ⇄ Shillong | meghalaya |  |
| shillong-airport-cherrapunji | Shillong Airport (Umroi) ⇄ Cherrapunji | meghalaya |  |
| shillong-airport-shillong | Shillong Airport (Umroi) ⇄ Shillong | meghalaya |  |

### Taxi packages

| Record | Trip | Ticked | Trip type |
|---|---|---|---|
| cherrapunji-day-trip-from-shillong | Shillong, Cherrapunji | meghalaya |  |
| dawki-mawlynnong-day-trip | Shillong, Dawki | meghalaya |  |
| meghalaya-explorer-4n-5d | Guwahati, Shillong, Cherrapunji, Dawki | meghalaya |  |
| shillong-cherrapunji-2n-3d | Guwahati, Shillong, Cherrapunji | meghalaya |  |
| shillong-local-sightseeing-1-day | Shillong | meghalaya |  |

### Hourly-rental cities (Cab fares → Settings)

| Record | Trip | Ticked | Trip type |
|---|---|---|---|
| Shillong | Shillong | meghalaya |  |

## 2. Left with no destination

None of these touches any of Meghalaya's places, and no other destination exists yet, so they show on no destination page (as before). They still work everywhere else (the cab pages, the booking box, search). When an Assam destination is added, tick it on them.

- Cab pages: guwahati-to-kaziranga-cabs (Guwahati → Kaziranga)
- Cab pages: jorhat-to-kaziranga-cabs (Jorhat → Kaziranga)
- Cab pages: tempo-traveller-in-guwahati (Guwahati)
- Cab pages: urbania-in-guwahati (Guwahati)
- Routes: guwahati-to-kaziranga (Guwahati → Kaziranga)
- Routes: jorhat-to-kaziranga (Jorhat → Kaziranga)
- Airport transfers: guwahati-airport-guwahati-city (Guwahati Airport ⇄ Guwahati City)
- Airport transfers: guwahati-airport-kaziranga (Guwahati Airport ⇄ Kaziranga)
- Taxi packages: guwahati-city-tour-1-day (Guwahati)
- Hourly-rental cities: Guwahati (Guwahati)
