import "server-only";

/**
 * Admin → Cab inventory → Set stock (client decisions, 20 Dec 2026): how many cabs of each type
 * every trip has. A trip is a route one way or round trip, one direction of an airport transfer,
 * a taxi package or an hourly-rental city; its cabs are the ones it has a price for. The numbers
 * are the same every day; bookings take from them (stock-pools.ts).
 *
 * Needs cab_inventory:view to read, cab_inventory:edit to save.
 */
import { z } from "zod";
import { CAB_FARE_SETTING_KEYS } from "@/content/cab-booking/schema";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { AuditTargetType } from "@/features/audit/audit.types";
import { hasPermission } from "@/server/auth/permissions";
import { getDb } from "@/server/db/prisma";
import { ApiError } from "@/server/utils/api-error";
import { holdingAt } from "@/features/bookings/server/holds";
import { businessToday, isRealIsoDate } from "@/ui/business-date";
import type { DayTrip, InventoryList, InventoryTrip, StockDay } from "../cab-inventory.types";
import { poolKey } from "../stock-pools";
import { getStockCounts } from "./cab-stock.service";

/** The most cabs one trip may have of a type. */
const MAX_CABS = 999;

/** Where a trip's stock change is filed in Activity (its own record: route, transfer, package, or the hourly settings). */
type AuditTarget = { type: AuditTargetType; id: string };

function allow(user: SessionUser, access: "view" | "edit"): void {
  if (!hasPermission(user, `cab_inventory:${access}`)) throw ApiError.forbidden();
}

/** Every trip with its cabs and counts, plus where each one's changes are filed. */
async function loadTrips(): Promise<{ trips: InventoryTrip[]; targets: Map<string, AuditTarget> }> {
  const db = getDb();
  const cab = { select: { key: true, name: true, active: true, sortOrder: true } };
  const [routes, transfers, packages, hourly, settings, counts] = await Promise.all([
    db.cabRoute.findMany({ select: { id: true, key: true, fromCity: true, toCity: true, destinations: true, fares: { select: { round: true, vehicle: cab } } }, orderBy: [{ sortOrder: "asc" }, { key: "asc" }] }),
    db.cabTransfer.findMany({ select: { id: true, key: true, airport: true, area: true, destinations: true, fares: { select: { pickup: true, drop: true, vehicle: cab } } }, orderBy: [{ sortOrder: "asc" }, { key: "asc" }] }),
    db.taxiPackage.findMany({ select: { id: true, slug: true, title: true, status: true, content: true, prices: { select: { vehicle: cab } } }, orderBy: [{ sortOrder: "asc" }, { slug: "asc" }] }),
    db.cabHourlyFare.findMany({ select: { vehicle: cab }, distinct: ["vehicleId"] }),
    db.contentSetting.findUnique({ where: { key: CAB_FARE_SETTING_KEYS.booking }, select: { id: true, content: true } }),
    getStockCounts(),
  ]);

  type Cab = { key: string; name: string; active: boolean; sortOrder: number };
  const trips: InventoryTrip[] = [];
  const targets = new Map<string, AuditTarget>();
  const add = (trip: Omit<InventoryTrip, "cabs">, cabs: Cab[], target: AuditTarget | null) => {
    const have = counts.get(trip.pool) ?? {};
    trips.push({
      ...trip,
      cabs: [...cabs].sort((a, b) => a.sortOrder - b.sortOrder).map((c) => ({ key: c.key, name: c.name, hidden: !c.active, count: have[c.key] ?? 0 })),
    });
    if (target) targets.set(trip.pool, target);
  };

  for (const r of routes) {
    const title = `${r.fromCity} → ${r.toCity}`;
    const target = { type: "cab_fare" as const, id: r.id };
    const destinations = r.destinations;
    add({ pool: poolKey({ kind: "route", key: r.key, trip: "oneway" }), kind: "oneway", title, detail: "One way", draft: false, destinations }, r.fares.map((f) => f.vehicle), target);
    const round = r.fares.filter((f) => f.round).map((f) => f.vehicle);
    if (round.length) add({ pool: poolKey({ kind: "route", key: r.key, trip: "round" }), kind: "round", title, detail: "Round trip", draft: false, destinations }, round, target);
  }
  for (const t of transfers) {
    const target = { type: "cab_fare" as const, id: t.id };
    const from = t.fares.filter((f) => f.pickup).map((f) => f.vehicle);
    const to = t.fares.filter((f) => f.drop).map((f) => f.vehicle);
    if (from.length) add({ pool: poolKey({ kind: "transfer", key: t.key, dir: "from" }), kind: "from", title: `${t.airport} → ${t.area}`, detail: "From the airport", draft: false, destinations: t.destinations }, from, target);
    if (to.length) add({ pool: poolKey({ kind: "transfer", key: t.key, dir: "to" }), kind: "to", title: `${t.area} → ${t.airport}`, detail: "To the airport", draft: false, destinations: t.destinations }, to, target);
  }
  for (const p of packages) {
    if (!p.prices.length) continue; // "Price on request": nothing to book online
    const content = p.content as { start?: unknown; destinations?: unknown };
    const start = content.start;
    const destinations = Array.isArray(content.destinations) ? content.destinations.filter((d): d is string => typeof d === "string") : [];
    const detail = typeof start === "string" && start ? `Taxi package · starts in ${start}` : "Taxi package";
    add({ pool: poolKey({ kind: "package", slug: p.slug }), kind: "package", title: p.title, detail, draft: p.status !== "published", destinations }, p.prices.map((x) => x.vehicle), { type: "taxi_package", id: p.id });
  }
  const stored = settings?.content as { hourlyCities?: unknown; hourlyDestinations?: Record<string, unknown> } | undefined;
  const cities = stored?.hourlyCities;
  const hourlyTicks = (city: string) => {
    const ticks = Object.entries(stored?.hourlyDestinations ?? {}).find(([c]) => c.trim().toLowerCase() === city.trim().toLowerCase())?.[1];
    return Array.isArray(ticks) ? ticks.filter((d): d is string => typeof d === "string") : [];
  };
  for (const city of Array.isArray(cities) ? cities.filter((c): c is string => typeof c === "string" && !!c.trim()) : []) {
    add(
      { pool: poolKey({ kind: "hourly", city }), kind: "hourly", title: city, detail: "Hourly rental (every package length)", draft: false, destinations: hourlyTicks(city) },
      hourly.map((h) => h.vehicle),
      settings ? { type: "content_setting", id: settings.id } : null,
    );
  }
  return { trips, targets };
}

/** Every trip and its counts, read fresh. */
export async function listInventory(user: SessionUser): Promise<InventoryList> {
  allow(user, "view");
  return { trips: (await loadTrips()).trips, canEdit: hasPermission(user, "cab_inventory:edit") };
}

const count = z.number({ error: "Enter a number." }).int("Whole numbers only.").min(0, "At least 0.").max(MAX_CABS, `At most ${MAX_CABS}.`);
export const saveStockSchema = z.object({
  pool: z.string().min(1).max(200),
  /** cab type key → cabs. */
  counts: z.record(z.string(), count),
  /** The counts the screen showed, to refuse a save over someone else's. */
  before: z.record(z.string(), z.number().int()),
});

/**
 * Saves one trip's counts. Only its own cabs are taken; a count of 0 removes the row (none = sold
 * out). 409 when someone changed them since the screen read them. Returns the trip as saved.
 */
export async function saveStock(user: SessionUser, body: unknown): Promise<InventoryTrip> {
  allow(user, "edit");
  const parsed = saveStockSchema.safeParse(body);
  if (!parsed.success) {
    const fields = Object.fromEntries(parsed.error.issues.map((i) => [i.path.join("."), i.message]));
    throw ApiError.validation(fields);
  }
  const { pool, counts, before } = parsed.data;
  const { trips, targets } = await loadTrips();
  const trip = trips.find((t) => t.pool === pool);
  if (!trip) throw ApiError.notFound("This trip no longer exists or has no prices. Reload the page.");
  const unknown = Object.keys(counts).filter((k) => !trip.cabs.some((c) => c.key === k));
  if (unknown.length) throw ApiError.validation({ counts: `Not offered on this trip: ${unknown.join(", ")}.` }, "Reload the page: this trip's cabs changed.");
  const changedMeanwhile = trip.cabs.some((c) => (before[c.key] ?? 0) !== c.count);
  if (changedMeanwhile) throw ApiError.conflict("Someone changed this trip's stock while you were editing. Reload the page to see the new numbers, then try again.");

  const db = getDb();
  const vehicles = new Map((await db.cabVehicle.findMany({ where: { key: { in: trip.cabs.map((c) => c.key) } }, select: { id: true, key: true } })).map((v) => [v.key, v.id]));
  const changes = trip.cabs.flatMap((c) => {
    const next = counts[c.key] ?? c.count;
    return next === c.count ? [] : [{ cab: c, next }];
  });
  if (changes.length) {
    const stamp = { updatedById: user.id, updatedByName: user.name.slice(0, 80) };
    await db.$transaction(
      changes.map(({ cab, next }) => {
        const vehicleId = vehicles.get(cab.key)!;
        return next > 0
          ? db.cabStock.upsert({ where: { pool_vehicleId: { pool, vehicleId } }, create: { pool, vehicleId, count: next, ...stamp }, update: { count: next, ...stamp } })
          : db.cabStock.deleteMany({ where: { pool, vehicleId } });
      }),
    );
    const target = targets.get(pool);
    if (target) {
      await recordAudit(user, {
        action: target.type === "taxi_package" ? "taxi_package.update" : target.type === "content_setting" ? "content_setting.update" : "cab_fare.update",
        target: { ...target, label: `cab stock of ${trip.title} · ${trip.detail}` },
        changes: changes.map(({ cab, next }) => ({ field: `${cab.name} cabs`, before: String(cab.count), after: String(next) })),
      });
    }
  }
  return { ...trip, cabs: trip.cabs.map((c) => ({ ...c, count: counts[c.key] ?? c.count })) };
}

export const bulkStockSchema = z.object({
  /** The trips shown on the screen (search and filter); those without a price for the cab are skipped. */
  pools: z.array(z.string().min(1).max(200)).min(1).max(500),
  vehicle: z.string().min(1).max(60),
  count,
  /** pool → that cab's count as the screen showed it, to refuse a save over someone else's. */
  before: z.record(z.string(), z.number().int()),
});

/**
 * Bulk edit (client request, 20 Dec 2026): one cab's count on many trips at once, e.g. 6 Dzires on
 * every Guwahati trip. All or nothing: 409 when any of them changed meanwhile. Each trip's change
 * is filed in Activity on its own. Returns the trips as saved.
 */
export async function saveStockBulk(user: SessionUser, body: unknown): Promise<InventoryTrip[]> {
  allow(user, "edit");
  const parsed = bulkStockSchema.safeParse(body);
  if (!parsed.success) {
    const fields = Object.fromEntries(parsed.error.issues.map((i) => [i.path.join("."), i.message]));
    throw ApiError.validation(fields);
  }
  const { pools, vehicle, count: next, before } = parsed.data;
  const { trips, targets } = await loadTrips();
  const wanted = new Set(pools);
  const chosen = trips.filter((t) => wanted.has(t.pool));
  if (chosen.length !== wanted.size) throw ApiError.notFound("Some of these trips no longer exist or have no prices. Reload the page.");
  const offering = chosen.filter((t) => t.cabs.some((c) => c.key === vehicle));
  if (!offering.length) throw ApiError.validation({ vehicle: "None of these trips has a price for this cab." });
  const stale = offering.filter((t) => (before[t.pool] ?? 0) !== t.cabs.find((c) => c.key === vehicle)!.count);
  if (stale.length) throw ApiError.conflict(`Someone changed the stock of ${stale[0]!.title} · ${stale[0]!.detail} while you were editing. Reload the page, then try again.`);

  const db = getDb();
  const row = await db.cabVehicle.findUnique({ where: { key: vehicle }, select: { id: true, name: true } });
  if (!row) throw ApiError.notFound("This cab type no longer exists. Reload the page.");
  const changing = offering.filter((t) => t.cabs.find((c) => c.key === vehicle)!.count !== next);
  const stamp = { updatedById: user.id, updatedByName: user.name.slice(0, 80) };
  if (changing.length) {
    await db.$transaction(
      changing.map((t) =>
        next > 0
          ? db.cabStock.upsert({ where: { pool_vehicleId: { pool: t.pool, vehicleId: row.id } }, create: { pool: t.pool, vehicleId: row.id, count: next, ...stamp }, update: { count: next, ...stamp } })
          : db.cabStock.deleteMany({ where: { pool: t.pool, vehicleId: row.id } }),
      ),
    );
    for (const t of changing) {
      const target = targets.get(t.pool);
      if (!target) continue;
      await recordAudit(user, {
        action: target.type === "taxi_package" ? "taxi_package.update" : target.type === "content_setting" ? "content_setting.update" : "cab_fare.update",
        target: { ...target, label: `cab stock of ${t.title} · ${t.detail}` },
        changes: [{ field: `${row.name} cabs`, before: String(t.cabs.find((c) => c.key === vehicle)!.count), after: String(next) }],
      });
    }
  }
  return offering.map((t) => ({ ...t, cabs: t.cabs.map((c) => (c.key === vehicle ? { ...c, count: next } : c)) }));
}

/**
 * Admin → Cab inventory → All stock (decision 3, 20 Dec 2026): every trip on one day, each cab
 * with its count, booked (confirmed, or waiting for payment inside its hold: the website's own
 * rule) and free. A trip of several days counts on each of them. Customer names and references
 * only with cab_enquiries:view. Read fresh every time.
 */
export async function getStockDay(user: SessionUser, input: { date?: string } = {}): Promise<StockDay> {
  allow(user, "view");
  const db = getDb();
  const today = businessToday();
  const date = input.date && isRealIsoDate(input.date) ? input.date : today;
  const canSeeBookings = hasPermission(user, "cab_enquiries:view");
  const [{ trips }, holds] = await Promise.all([
    loadTrips(),
    db.cabHold.findMany({
      where: { date, pool: { not: null }, booking: holdingAt(new Date()) },
      select: {
        pool: true,
        vehicle: { select: { key: true, name: true } },
        booking: { select: { ref: true, name: true, status: true, pickupDate: true, pickupTime: true } },
      },
      orderBy: [{ booking: { pickupDate: "asc" } }, { booking: { pickupTime: "asc" } }, { booking: { ref: "asc" } }],
    }),
  ]);

  const dayTrips: DayTrip[] = trips.map((t) => {
    const own = holds.filter((h) => h.pool === t.pool);
    const cabs = t.cabs.map((c) => {
      const mine = own.filter((h) => h.vehicle.key === c.key);
      const waiting = mine.filter((h) => h.booking.status === "pending_payment").length;
      return { ...c, booked: mine.length, waiting, free: c.count - mine.length };
    });
    const bookings = canSeeBookings
      ? own.map((h) => ({ ref: h.booking.ref, name: h.booking.name, cab: h.vehicle.name, pickupDate: h.booking.pickupDate, pickupTime: h.booking.pickupTime, waiting: h.booking.status === "pending_payment" }))
      : null;
    return { ...t, cabs, booked: own.length, bookings };
  });

  const slugs = [...new Set(trips.flatMap((t) => t.destinations))];
  const names = slugs.length ? await db.destination.findMany({ where: { slug: { in: slugs } }, select: { slug: true, name: true } }) : [];
  const destinations = slugs.map((slug) => ({ slug, name: names.find((n) => n.slug === slug)?.name || slug })).sort((a, b) => a.name.localeCompare(b.name));

  return { date, today, trips: dayTrips, destinations, canSeeBookings, canEdit: hasPermission(user, "cab_inventory:edit") };
}
