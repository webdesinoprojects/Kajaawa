import "server-only";

/**
 * Reads Cab inventory (20 Dec 2026): each trip's cab counts, and how many of them bookings take
 * on given days. A cab is taken by a confirmed booking, and by one waiting for payment until its
 * hold ends (the same rule as before, holds.ts). The booking rules and the website's "Only N left"
 * use these (phase 2); the Cab inventory screens use them too.
 */
import { getDb } from "@/server/db/prisma";
import { holdingAt } from "@/features/bookings/server/holds";
import { addDays, instant } from "../rules";
import { capLeft, freeCabs, poolKey, type LiveStock, type StockCounts, type TakenInPools } from "../stock-pools";
import { getCabFares } from "./cab-fares.service";

/** Every pool's counts, read fresh (never cached: staff change them while customers book). */
export async function getStockCounts(): Promise<StockCounts> {
  const rows = await getDb().cabStock.findMany({ select: { pool: true, count: true, vehicle: { select: { key: true } } } });
  const counts = new Map<string, Record<string, number>>();
  for (const r of rows) counts.set(r.pool, { ...counts.get(r.pool), [r.vehicle.key]: r.count });
  return counts;
}

/** The cabs bookings take on these days, by pool and cab type. */
export async function takenInPools(days: readonly string[], now = new Date()): Promise<TakenInPools> {
  if (!days.length) return () => 0;
  const holds = await getDb().cabHold.findMany({
    where: { date: { in: [...days] }, pool: { not: null }, booking: holdingAt(now) },
    select: { pool: true, date: true, vehicle: { select: { key: true } } },
  });
  const counts = new Map<string, number>();
  for (const h of holds) {
    const k = `${h.pool}|${h.vehicle.key}|${h.date}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return (pool, vehicle, date) => counts.get(`${pool}|${vehicle}|${date}`) ?? 0;
}

/** The counts and these days' bookings, read fresh, for "Sold out" and "Only N left". */
export async function liveStock(days: readonly string[]): Promise<LiveStock> {
  const [counts, taken] = await Promise.all([getStockCounts(), takenInPools(days)]);
  return { counts, taken };
}

/**
 * Free cabs of each type for a taxi package starting on `date` (every day of the trip counts),
 * for its booking window. Capped at FEW_LEFT + 1, so the page never learns the real fleet size
 * (decision 6: only "Only N left" and "Sold out" are shown). Null for an unknown package or date.
 */
export async function packageStockOn(slug: string, date: string): Promise<Record<string, number> | null> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !instant({ date, time: "12:00" })) return null;
  const pkg = (await getCabFares()).packageBySlug(slug);
  if (!pkg) return null;
  const days = Array.from({ length: pkg.days }, (_, i) => addDays(date, i));
  const live = await liveStock(days);
  const pool = poolKey({ kind: "package", slug: pkg.slug });
  return Object.fromEntries(pkg.prices.map((p) => [p.vehicle, capLeft(freeCabs(live, pool, p.vehicle, days))]));
}
