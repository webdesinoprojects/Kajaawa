import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { connection } from "next/server";
import { Suspense } from "react";
import { getCabFares } from "@/features/cab-booking/server/cab-fares.service";
import { kmIncluded, slabLabel, type CabFares, type CabQuote } from "@/features/cab-booking/server/fare-engine";
import { liveStock } from "@/features/cab-booking/server/cab-stock.service";
import type { BoxInitial } from "@/features/cab-booking/components/booking-box";
import { OtherServices } from "@/features/cab-booking/components/other-services";
import { ResultsView } from "@/features/cab-booking/components/results-view";
import { CabBlocks } from "@/features/cabs/components/cab-blocks";
import { getCabPage } from "@/features/cabs/server/cab-pages.service";
import type { ReviewTrip, TravellerKind } from "@/features/cab-booking/cab-booking.types";
import type { CabTrip } from "@/features/bookings/bookings.schema";
import { clock, defaultPickup, instant, pickupProblem, returnProblem, toWhen, tripDates, tripDays, whenLabel, type When } from "@/features/cab-booking/rules";
import { cityOfPlace } from "@/features/cab-booking/stock-pools";
import { termsOfCity } from "@/features/cab-booking/cab-terms";
import { parseSearch, type CabSearch } from "@/features/cab-booking/search";
import { SiteShell } from "@/features/site-chrome/components/site-shell";
import { PhotoTextScope } from "@/features/media/components/photo-text-scope";

export const metadata: Metadata = {
  title: "Search Cabs",
  // Search results are never indexed (as on the old site).
  robots: { index: false, follow: true },
};

/**
 * Cab search results for Outstation, Airport and Hourly.
 *
 * It opens at once (client request, 25 Dec 2026): the links to a search load it before the click
 * (`<Link prefetch>`), with the trip, the cabs and their prices, all from cached reads. Only the
 * free-cab check, which decides "Book now" or "Send query", waits for the visit itself.
 */
export default function CabSearchPage({ searchParams }: PageProps<"/cab-search">) {
  return (
    <SiteShell section="" dockAction={null}>
      <div className="wrap pt-[calc(var(--header-h)+1.5rem)] pb-14 md:pt-[calc(var(--header-h)+3rem)] md:pb-18">
        <h1 className="sr-only">Search cabs</h1>
        <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-cloud" />}>
          <Results searchParams={searchParams} />
        </Suspense>
      </div>
    </SiteShell>
  );
}

/**
 * A clock a few minutes old at most, for the part made before the click (Next.js forbids reading
 * the real one there). The visit works everything out again with the real time.
 */
async function recentClock(): Promise<number> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 60, expire: 3600 });
  return clock();
}

async function Results({ searchParams }: { searchParams: PageProps<"/cab-search">["searchParams"] }) {
  const parsed = parseSearch(await searchParams);
  const fares = await getCabFares();
  const early = searchResults(parsed, fares, await recentClock());
  const route = parsed.service === "outstation" && parsed.from && parsed.to ? fares.findRoute(parsed.from, parsed.to) : null;

  return (
    <PhotoTextScope data={fares.catalog}>
      <Suspense fallback={<ResultsView {...early} trip={null} preselect={undefined} checking />}>
        <LiveResults parsed={parsed} />
      </Suspense>
      {/* On its own, so the cabs never wait for it. */}
      {route?.page ? (
        <Suspense fallback={null}>
          <RouteDetail page={route.page} from={route.from} id={route.id} />
        </Suspense>
      ) : null}
    </PhotoTextScope>
  );
}

/** The route's own page (its write-up, fare tables, FAQs) without its title, shown under the cabs. */
async function RouteDetail({ page, from, id }: { page: string; from: string; id: string }) {
  const detail = await getCabPage(page);
  if (!detail) return null;
  return (
    <PhotoTextScope data={detail}>
      <div className="flex flex-col gap-10 pt-16 md:pt-14">
        <article>
          <CabBlocks blocks={detail.blocks} />
        </article>
        <div className="-mx-(--gutter-x)">
          <OtherServices city={from} exclude={id} />
        </div>
      </div>
    </PhotoTextScope>
  );
}

/** The same results at the real time, with the cabs free on the trip's days. Runs on every visit, never ahead of it. */
async function LiveResults({ parsed }: { parsed: CabSearch }) {
  await connection();
  const now = clock();
  const { settings } = await getCabFares();
  const q = withPickup(parsed, settings, now);
  // This trip's own stock and its days' bookings, so a fully booked cab shows "Send query"
  // instead of "Book now" and a nearly full one "Only N left" (read fresh: bookings change every minute).
  const live = await getCabFares(await liveStock(tripDates(q.pickup, q.service === "outstation" && q.trip === "round" ? q.ret : null)));
  return <ResultsView {...searchResults(parsed, live, now)} />;
}

/** Links from route cards carry no date: start from the default pickup (tomorrow, 9 AM). */
const withPickup = (parsed: CabSearch, s: CabFares["settings"], now: number): CabSearch =>
  parsed.pickup.date ? parsed : { ...parsed, pickup: defaultPickup(s, now) };

/** Everything the results show for a search at `now`. `fares` with live stock marks the cabs that are booked out. */
function searchResults(parsed: CabSearch, fares: CabFares, now: number): React.ComponentProps<typeof ResultsView> {
  const s = fares.settings;
  const config = fares.boxConfig();
  const q = withPickup(parsed, s, now);

  const errors: string[] = [];
  const pickupOk = !!instant(q.pickup);
  const problem = pickupProblem(q.pickup, q.service, s, now);
  if (problem) errors.push(problem);
  if (q.service === "outstation" && q.trip === "round") {
    const r = q.ret ? returnProblem(q.pickup, q.ret, s, now) : "Please choose a return date and time.";
    if (r && !problem) errors.push(r);
  }

  const when = pickupOk ? whenLabel(q.pickup) : "";
  let initial: BoxInitial;
  let summary: { title: string; chip: string; when: string };
  let missing: string | null = null;
  let banner: string | null = null;
  let daysNote: string | null = null;
  let quotes: CabQuote[] = [];
  let tripBase: { kind: TravellerKind; label: string; from: string; to: string; places: string[] } | null = null;
  // What the Review sheet sends to the booking API: the search itself (the server prices it again).
  const booking: CabTrip =
    q.service === "outstation"
      ? { service: "outstation", trip: q.trip, from: q.from, to: q.to, pickup: q.pickup, ...(q.trip === "round" && q.ret ? { return: q.ret } : {}) }
      : q.service === "airport"
        ? { service: "airport", dir: q.dir, from: q.from, to: q.to, pickup: q.pickup }
        : { service: "hourly", city: q.city, slab: q.slab, pickup: q.pickup };

  if (q.service === "outstation") {
    initial = { tab: "outstation", trip: q.trip, from: q.from, to: q.to, ...(pickupOk ? { pickup: q.pickup } : {}), ret: q.ret };
    const route = q.from && q.to ? fares.findRoute(q.from, q.to) : null;
    summary = {
      title: `${route?.from ?? q.from} → ${route?.to ?? q.to}`,
      chip: q.trip === "round" ? "Round Trip" : "One Way",
      when: q.trip === "round" && q.ret && instant(q.ret) ? `${when} – ${whenLabel(q.ret)}` : when,
    };
    if (!q.from || !q.to) errors.push("Please enter the pickup and drop locations.");
    else if (!route) missing = `We do not have an online fare for ${q.from} to ${q.to} yet, but we can still arrange your cab.`;
    else {
      const days = q.trip === "round" && q.ret && instant(q.ret) ? tripDays(q.pickup, q.ret) : 1;
      if (days > 1) {
        // No distance over several days: the cab goes around, not just there and back (client request, 30 Dec 2026).
        const km = kmIncluded(route, "round", days);
        daysNote = `Round trip over ${days} days${km ? `, ${km.toLocaleString("en-IN")} km included` : ""}. The cab stays with you until your return.`;
      } else banner = [route.distanceKm ? `Distance ${route.distanceKm.toLocaleString("en-IN")} km` : "", route.duration].filter(Boolean).join(" | ") + (q.trip === "round" ? " (each way)" : "");
      quotes = fares.outstationQuotes(route, { trip: q.trip, pickup: q.pickup, ret: q.ret });
      tripBase = { kind: "outstation", label: q.trip === "round" ? "Outstation Round Trip" : "Outstation One Way Trip", from: route.from, to: route.to, places: [route.from, route.to] };
    }
  } else if (q.service === "airport") {
    initial = { tab: "airport", dir: q.dir, from: q.from, to: q.to, ...(pickupOk ? { pickup: q.pickup } : {}) };
    summary = { title: `${q.from} → ${q.to}`, chip: "Airport", when: `${q.dir === "from" ? "Pickup from Airport" : "Drop to Airport"}${when ? ` · ${when}` : ""}` };
    const found = q.from && q.to ? fares.airportQuotes(q.dir, q.from, q.to, q.pickup) : null;
    if (!q.from || !q.to) errors.push("Please enter where the trip starts and ends.");
    else if (!found) missing = `We do not have an online fare for ${q.from} to ${q.to} yet, but we can still arrange your cab.`;
    else {
      const t = found.transfer;
      banner = [t.distanceKm ? `Distance ${t.distanceKm.toLocaleString("en-IN")} km` : "", t.duration].filter(Boolean).join(" | ");
      quotes = found.quotes;
      tripBase = { kind: q.dir === "from" ? "airport-pickup" : "airport-drop", label: q.dir === "from" ? "Airport Pickup" : "Airport Drop", from: q.from, to: q.to, places: [q.from, q.to] };
    }
  } else {
    initial = { tab: "hourly", city: q.city, slab: q.slab, ...(pickupOk ? { pickup: q.pickup } : {}) };
    const found = q.slab ? fares.hourlyQuotes(q.slab, q.city, q.pickup) : null;
    summary = { title: found ? slabLabel(found.slab) : "Hourly Rental", chip: "Hourly", when: [q.city, when].filter(Boolean).join(" · ") };
    if (!q.city) errors.push("Please enter the city for your pickup.");
    else if (!fares.hourlyOf(q.city).length) missing = `We do not have an online fare for an hourly rental in ${q.city} yet, but we can still arrange your cab.`;
    else if (!found) missing = "Please choose an hourly package.";
    else {
      banner = `Hourly rental · ${found.slab.hours} hrs / ${found.slab.km} km included`;
      quotes = found.quotes;
      tripBase = { kind: "hourly", label: `Hourly Rental · ${slabLabel(found.slab)}`, from: q.city, to: "Back to pickup point", places: [q.city] };
    }
  }

  const trip: ReviewTrip | null = tripBase && pickupOk ? reviewTrip(fares, { ...tripBase, booking }, q.pickup, when, now) : null;

  return {
    summary,
    box: { config, initial },
    errors,
    missing,
    banner,
    daysNote,
    quotes,
    trip,
    preselect: q.service === "outstation" ? q.vehicle : undefined,
  };
}

const POLICY_LABEL = { inclusions: "Inclusions", exclusions: "Exclusions", cab: "Cab details", cancellation: "Cancellation policy", luggage: "Luggage", other: "Other" } as const;

/** Terms and notices for the Review booking screen: the pickup city's own text where it has some, else the common terms (28 Dec 2026). */
function reviewTrip(fares: CabFares, base: { kind: TravellerKind; booking: CabTrip; label: string; from: string; to: string }, pickup: When, when: string, now: number): ReviewTrip {
  const { settings: s, cityCharges: cities } = fares.catalog;
  const terms = termsOfCity(fares.catalog.terms, s.dropNote, cityOfPlace(cities, base.from)?.id);
  const at = instant(pickup);
  // Free cancellation only while its deadline is still ahead: a pickup sooner than
  // `freeCancelHours` away has none (21 Dec 2026: a ride tomorrow 9 AM, searched at 9 PM, promised
  // "Free cancellation until today, 9:00 AM"). Then the cards, Review sheet and policies leave it out.
  const deadline = s.freeCancelHours && at ? at.getTime() - s.freeCancelHours * 3_600_000 : null;
  const freeCancelHours = deadline !== null && deadline > now ? s.freeCancelHours : 0;
  const cancel = freeCancelHours && deadline !== null ? toWhen(new Date(deadline)) : null;
  const cancelLabel = cancel ? whenLabel(cancel, false) : "";
  const policies = (Object.keys(POLICY_LABEL) as (keyof typeof POLICY_LABEL)[])
    .map((id) => {
      const items: [string, string][] = [...terms.sections[id]];
      if (id === "cancellation" && cancel) items.unshift([`Free cancellation till ${s.freeCancelHours} hrs before departure (${cancelLabel})`, "Full refund if you cancel before this time."]);
      return { id, label: POLICY_LABEL[id], items };
    })
    .filter((p) => p.items.length);
  return {
    kind: base.kind,
    booking: base.booking,
    label: base.label,
    from: base.from,
    to: base.to,
    when,
    cancelUntil: cancel ? `Free cancellation until ${cancelLabel}` : null,
    freeCancelHours,
    notices: terms.notices,
    inclusions: terms.sections.inclusions,
    policies,
    partPercent: s.partPercent,
    phone: s.phone,
    ...(s.whatsapp ? { whatsapp: s.whatsapp } : {}),
    // Only hourly rentals have no drop place of their own to price.
    ...(base.kind === "hourly" && terms.dropNote ? { dropNote: terms.dropNote } : {}),
  };
}
