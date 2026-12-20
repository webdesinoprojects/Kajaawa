/**
 * Cab inventory (20 Dec 2026): stock is kept per trip, not per area. A "pool" names one trip's
 * stock: a route one way or round trip, one direction of an airport transfer, a taxi package or
 * an hourly-rental city. Every booking takes one cab from its trip's pool for each day of the
 * trip. Stored as text in CabStock.pool and CabHold.pool. Safe for the browser.
 *
 * Decided with the client: route stock only (no area limit on top); hourly is per city, shared
 * by every package length; the starting numbers were copied from the old area counts.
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

/** pool → cab type key → how many cabs. A cab missing from a pool has none. */
export type StockCounts = ReadonlyMap<string, Readonly<Record<string, number>>>;

/** How many cabs of a type a pool has taken on a day (booked, or held while unpaid). */
export type TakenInPools = (pool: string, vehicle: string, date: string) => number;

/** The stock and its bookings, for pages that show "Sold out" / "Only N left" on a date. */
export type LiveStock = { counts: StockCounts; taken: TakenInPools };

/** Cabs of a type free on every one of these days: the pool's count minus its busiest day. */
export function freeCabs(live: LiveStock, pool: string, vehicle: string, days: readonly string[]): number {
  const total = live.counts.get(pool)?.[vehicle] ?? 0;
  return total - Math.max(0, ...days.map((d) => live.taken(pool, vehicle, d)));
}

/** "Only N left" shows at this many free cabs or fewer (decision 6, 20 Dec 2026). */
export const FEW_LEFT = 3;

/**
 * What the browser may learn about free cabs: 0…FEW_LEFT exactly, and FEW_LEFT + 1 for "plenty"
 * (never the real number, so the page can't be read for the fleet size).
 */
export const capLeft = (free: number) => Math.min(Math.max(0, free), FEW_LEFT + 1);
