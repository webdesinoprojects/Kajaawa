/**
 * Cab stock. Since 21 Dec 2026 (client decisions) stock is kept per CITY and cab type, by
 * date (dates only since 26 Dec 2026). A trip uses the city whose name is in its start
 * place (Guwahati covers Guwahati Airport, Guwahati City and Guwahati hotel too), and every booking takes one cab
 * from its pickup city for each day of the trip: a one-way trip only its pickup day, a round trip
 * or taxi package every day. Safe for the browser.
 *
 * The per-trip "pools" below (20 Dec 2026) were never deployed; the Cab inventory screens still
 * use them until they move to cities (steps 4–5), then they are removed.
 */
import { norm } from "./rules";

export type RouteTrip = "oneway" | "round";
export type AirportDir = "from" | "to";

export type StockPool =
  | { kind: "route"; key: string; trip: RouteTrip }
  | { kind: "transfer"; key: string; dir: AirportDir }
  | { kind: "package"; slug: string }
  | { kind: "hourly"; city: string };

export type PoolKind = StockPool["kind"];

/** The pool's stored name: "route:guwahati-to-shillong:oneway", "hourly:shillong"… */
export function poolKey(p: StockPool): string {
  switch (p.kind) {
    case "route":
      return `route:${p.key}:${p.trip}`;
    case "transfer":
      return `transfer:${p.key}:${p.dir}`;
    case "package":
      return `package:${p.slug}`;
    case "hourly":
      return `hourly:${norm(p.city)}`;
  }
}

/** Reads a stored name back; null when it isn't one. */
export function parsePool(key: string): StockPool | null {
  const [kind, id, part, ...rest] = key.split(":");
  if (!id || rest.length) return null;
  if (kind === "route" && (part === "oneway" || part === "round")) return { kind, key: id, trip: part };
  if (kind === "transfer" && (part === "from" || part === "to")) return { kind, key: id, dir: part };
  if (kind === "package" && part === undefined) return { kind, slug: id };
  if (kind === "hourly" && part === undefined) return { kind, city: id };
  return null;
}

/** What a booking says about its trip (the stored booking details). */
export type TripOfBooking = {
  service: string;
  from: string;
  to: string;
  return: unknown;
  package?: { slug: string } | null;
};

/** The routes and transfers to match a booking against (the fare catalog: `id` is the key). */
export type PoolCatalog = {
  routes: readonly { id: string; from: string; to: string }[];
  transfers: readonly { id: string; airport: string; area: string }[];
};

/**
 * The pool a booking takes its cab from, worked out from what it sold. Null for bookings with no
 * cab (experiences, tours) and for a route or transfer that no longer exists.
 */
export function poolOfBooking(trip: TripOfBooking, catalog: PoolCatalog): StockPool | null {
  const same = (a: string, b: string) => norm(a) === norm(b);
  switch (trip.service) {
    case "outstation": {
      const route = catalog.routes.find((r) => same(r.from, trip.from) && same(r.to, trip.to));
      return route ? { kind: "route", key: route.id, trip: trip.return ? "round" : "oneway" } : null;
    }
    case "airport": {
      const from = catalog.transfers.find((t) => same(t.airport, trip.from) && same(t.area, trip.to));
      if (from) return { kind: "transfer", key: from.id, dir: "from" };
      const to = catalog.transfers.find((t) => same(t.area, trip.from) && same(t.airport, trip.to));
      return to ? { kind: "transfer", key: to.id, dir: "to" } : null;
    }
    case "hourly":
      return trip.from ? { kind: "hourly", city: trip.from } : null;
    case "package":
      return trip.package?.slug ? { kind: "package", slug: trip.package.slug } : null;
    default:
      return null;
  }
}

/** pool → cab type key → how many cabs. A cab missing from a pool has none. (Per-trip stock, going.) */
export type StockCounts = ReadonlyMap<string, Readonly<Record<string, number>>>;

/* ------------------------------------------------------------ City stock */

/** Words only, padded: "Shillong Airport (Umroi)" → " shillong airport umroi ". */
const words = (s: string) => ` ${norm(s).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

/** A stock city with the names of its locations. */
export type CityNames = { name: string; locations?: readonly { name: string }[] };

/**
 * The city whose cabs a trip starting at `place` uses: the one whose name is in the place's name
 * (client decision, 21 Dec 2026: no pickup-point lists). "Guwahati Airport" and "Guwahati hotel"
 * use Guwahati's cabs. Whole words only, case and spaces ignored; when two names fit, the longer
 * one wins ("Shillong Peak" over "Shillong"). A location listed under a city in Cab inventory is
 * always that city's, whatever its name (26 Dec 2026: "Umroi Airport" under Shillong).
 */
export function cityOfPlace<C extends CityNames>(cities: readonly C[], place: string): C | undefined {
  const exact = norm(place);
  const listed = cities.find((c) => norm(c.name) === exact) ?? cities.find((c) => c.locations?.some((l) => norm(l.name) === exact));
  if (listed) return listed;
  const p = words(place);
  let best: C | undefined;
  for (const c of cities) {
    const n = words(c.name);
    if (n.trim() && p.includes(n) && (!best || n.length > words(best.name).length)) best = c;
  }
  return best;
}

/** Start places (each once, A–Z) with no city's name in them: trips from them show Sold out. */
export function placesWithoutCity(places: readonly string[], cities: readonly CityNames[]): string[] {
  const out = new Map<string, string>();
  for (const p of places) if (!cityOfPlace(cities, p) && !out.has(norm(p))) out.set(norm(p), p.trim());
  return [...out.values()].sort((a, b) => a.localeCompare(b));
}

/**
 * The stock and its bookings, for pages that show "Sold out" / "Only N left" on a date.
 * Cities by id, cab types by key, dates YYYY-MM-DD.
 */
export type LiveStock = {
  /** The city a pickup place takes its cabs from; null when no city covers it (no cabs). */
  cityOf: (place: string) => string | null;
  /** The city's cabs of a type on a date: the number filled in for it, else none. */
  stock: (city: string, vehicle: string, date: string) => number;
  /** How many of them bookings take on that date (booked, or held while unpaid). */
  taken: (city: string, vehicle: string, date: string) => number;
};

/** Cabs of a type free on every one of these days, for a trip starting at `place`. */
export function freeCabs(live: LiveStock, place: string, vehicle: string, days: readonly string[]): number {
  const city = live.cityOf(place);
  if (!city || !days.length) return 0;
  return Math.min(...days.map((d) => live.stock(city, vehicle, d) - live.taken(city, vehicle, d)));
}

/** "Only N left" shows at this many free cabs or fewer (decision 6, 20 Dec 2026). */
export const FEW_LEFT = 3;

/**
 * What the browser may learn about free cabs: 0…FEW_LEFT exactly, and FEW_LEFT + 1 for "plenty"
 * (never the real number, so the page can't be read for the fleet size).
 */
export const capLeft = (free: number) => Math.min(Math.max(0, free), FEW_LEFT + 1);
