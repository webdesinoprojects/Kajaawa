import "server-only";

/**
 * Reads cab stock (by city since 21 Dec 2026): each city's normal numbers and date changes, and
 * how many cabs bookings take on given days. A cab is taken by a confirmed booking, and by one
 * waiting for payment until its hold ends (holds.ts). The booking rules and the website's
 * "Sold out" / "Only N left" use these. `getStockCounts` (per-trip stock) stays for the Cab
 * inventory screens until they move to cities.
 */
import { getDb } from "@/server/db/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { holdingAt } from "@/features/bookings/server/holds";
import { addDays, instant } from "../rules";
import { capLeft, cityOfPlace, freeCabs, type LiveStock, type StockCounts } from "../stock-pools";
import { getCabFares } from "./cab-fares.service";

/** Every per-trip pool's counts (the older Cab inventory screens; removed with them). */
export async function getStockCounts(): Promise<StockCounts> {
  const rows = await getDb().cabStock.findMany({ select: { pool: true, count: true, vehicle: { select: { key: true } } } });
  const counts = new Map<string, Record<string, number>>();
  for (const r of rows) counts.set(r.pool, { ...counts.get(r.pool), [r.vehicle.key]: r.count });
  return counts;
}

/** The stock cities and the pickup places each covers, read fresh. */
export async function getStockCities() {
  return getDb().cabStockCity.findMany({ select: { id: true, name: true, areaId: true, places: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
}

/**
 * The stock, date changes and bookings for these days, read fresh (never cached: staff change
 * them while customers book), for "Sold out" and "Only N left".
 */
export async function liveStock(days: readonly string[], now = new Date()): Promise<LiveStock> {
  const db = getDb();
  const list = [...new Set(days)];
  const [cities, normal, changes, holds] = await Promise.all([
    getStockCities(),
    db.cabCityStock.findMany({ select: { cityId: true, count: true, vehicle: { select: { key: true } } } }),
    list.length ? db.cabCityStockChange.findMany({ where: { date: { in: list } }, select: { cityId: true, date: true, count: true, vehicle: { select: { key: true } } } }) : [],
    list.length
      ? db.cabHold.findMany({ where: { date: { in: list }, cityId: { not: null }, booking: holdingAt(now) }, select: { cityId: true, date: true, vehicle: { select: { key: true } } } })
      : [],
  ]);
  const normalOf = new Map(normal.map((r) => [`${r.cityId}|${r.vehicle.key}`, r.count]));
  const changeOf = new Map(changes.map((r) => [`${r.cityId}|${r.vehicle.key}|${r.date}`, r.count]));
  const takenOf = new Map<string, number>();
  for (const h of holds) {
    const k = `${h.cityId}|${h.vehicle.key}|${h.date}`;
    takenOf.set(k, (takenOf.get(k) ?? 0) + 1);
  }
  return {
    cityOf: (place) => cityOfPlace(cities, place)?.id ?? null,
    stock: (city, vehicle, date) => changeOf.get(`${city}|${vehicle}|${date}`) ?? normalOf.get(`${city}|${vehicle}`) ?? 0,
    taken: (city, vehicle, date) => takenOf.get(`${city}|${vehicle}|${date}`) ?? 0,
  };
}

/**
 * A city's cabs of one type (by ids) on one date, inside a booking or payment transaction:
 * that date's change, else the normal number, else none.
 */
export async function cityStockOn(tx: Prisma.TransactionClient, cityId: string, vehicleId: string, date: string): Promise<number> {
  const change = await tx.cabCityStockChange.findUnique({ where: { cityId_vehicleId_date: { cityId, vehicleId, date } }, select: { count: true } });
  if (change) return change.count;
  return (await tx.cabCityStock.findUnique({ where: { cityId_vehicleId: { cityId, vehicleId } }, select: { count: true } }))?.count ?? 0;
}

/**
 * Free cabs of each type for a taxi package starting on `date` (every day of the trip counts),
 * for its booking window (from the city it starts in). Capped at FEW_LEFT + 1, so the page never learns the real fleet size
 * (decision 6: only "Only N left" and "Sold out" are shown). Null for an unknown package or date.
 */
export async function packageStockOn(slug: string, date: string): Promise<Record<string, number> | null> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !instant({ date, time: "12:00" })) return null;
  const pkg = (await getCabFares()).packageBySlug(slug);
  if (!pkg) return null;
  const days = Array.from({ length: pkg.days }, (_, i) => addDays(date, i));
  const live = await liveStock(days);
  return Object.fromEntries(pkg.prices.map((p) => [p.vehicle, capLeft(freeCabs(live, pkg.start, p.vehicle, days))]));
}
