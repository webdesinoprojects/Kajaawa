import "server-only";

/**
 * Admin → Cab inventory (stock by city and date, client decisions 21 Dec 2026): each stock city's
 * normal number of every cab type, and dates with their own number (one date or a range). Every
 * trip starting at one of a city's pickup points takes its cabs from these (stock-pools.ts); a
 * round trip or taxi package takes one on every day of the trip.
 *
 * Needs cab_inventory:view to read, cab_inventory:edit to save. Who booked: cab_enquiries:view.
 * Changes are filed in Activity under the city's state (Cab fares → Service areas).
 */
import { z } from "zod";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { recordAudit } from "@/features/audit/server/audit.service";
import { holdingAt } from "@/features/bookings/server/holds";
import { hasPermission } from "@/server/auth/permissions";
import { getDb } from "@/server/db/prisma";
import { ApiError } from "@/server/utils/api-error";
import { businessToday, isRealIsoDate, shiftIsoDate } from "@/ui/business-date";
import { INVENTORY_DAYS, MAX_CABS, MAX_RANGE_DAYS, type CityBooking, type CityStock, type InventoryCity } from "../cab-inventory.types";
import { norm } from "../rules";
import { pickupsInUse } from "./cab-fares-admin.shared";

function allow(user: SessionUser, access: "view" | "edit"): void {
  if (!hasPermission(user, `cab_inventory:${access}`)) throw ApiError.forbidden();
}

const stampOf = (user: SessionUser) => ({ updatedById: user.id, updatedByName: user.name.slice(0, 80) });
const daysFrom = (from: string, n: number) => Array.from({ length: n }, (_, i) => shiftIsoDate(from, { days: i }));
const shortDate = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));

function invalid(error: z.ZodError): never {
  throw ApiError.validation(Object.fromEntries(error.issues.map((i) => [i.path.join("."), i.message])));
}

async function findCity(id: string) {
  const city = z.string().uuid().safeParse(id).success ? await getDb().cabStockCity.findUnique({ where: { id }, include: { area: { select: { name: true } } } }) : null;
  if (!city) throw ApiError.notFound("This city no longer exists. Reload the page.");
  return city;
}

/** Pickup points in use that no stock city ticks (trips from them show Sold out). */
async function pickupsWithoutCity(cities: { places: string[] }[]): Promise<string[]> {
  const ticked = new Set(cities.flatMap((c) => c.places.map(norm)));
  const out = new Map<string, string>();
  for (const p of await pickupsInUse()) if (!ticked.has(norm(p.place)) && !out.has(norm(p.place))) out.set(norm(p.place), p.place.trim());
  return [...out.values()].sort((a, b) => a.localeCompare(b));
}

/**
 * One city's 14 days from `from` (default today): every cab type shown on the website (and any
 * hidden one that has cabs or bookings here), its normal number, and each day's number, booked
 * (confirmed, or waiting for payment inside its hold: the website's own rule) and free.
 */
export async function getCityStock(user: SessionUser, input: { city?: string; from?: string } = {}): Promise<CityStock> {
  allow(user, "view");
  const db = getDb();
  const today = businessToday();
  const from = input.from && isRealIsoDate(input.from) ? input.from : today;
  const days = daysFrom(from, INVENTORY_DAYS);
  const canSeeBookings = hasPermission(user, "cab_enquiries:view");
  const canEdit = hasPermission(user, "cab_inventory:edit");

  const rows = await db.cabStockCity.findMany({
    select: { id: true, name: true, places: true, area: { select: { name: true, sortOrder: true } }, sortOrder: true },
    orderBy: [{ area: { sortOrder: "asc" } }, { sortOrder: "asc" }, { name: "asc" }],
  });
  const cities: InventoryCity[] = rows.map((c) => ({ id: c.id, name: c.name, state: c.area.name }));
  const noCity = await pickupsWithoutCity(rows);
  const chosen = rows.find((c) => c.id === input.city) ?? rows[0];
  if (!chosen) return { cities, city: null, from, today, days, cabs: [], bookings: canSeeBookings ? [] : null, noCity, canEdit };

  const [vehicles, normal, changes, holds] = await Promise.all([
    db.cabVehicle.findMany({ select: { id: true, key: true, name: true, active: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    db.cabCityStock.findMany({ where: { cityId: chosen.id }, select: { vehicleId: true, count: true } }),
    db.cabCityStockChange.findMany({ where: { cityId: chosen.id, date: { in: days } }, select: { vehicleId: true, date: true, count: true } }),
    db.cabHold.findMany({
      where: { cityId: chosen.id, date: { in: days }, booking: holdingAt(new Date()) },
      select: {
        date: true,
        vehicleId: true,
        booking: { select: { ref: true, name: true, status: true, pickupDate: true, pickupTime: true, fromPlace: true, toPlace: true } },
      },
      orderBy: [{ date: "asc" }, { booking: { pickupTime: "asc" } }, { booking: { ref: "asc" } }],
    }),
  ]);
  const normalOf = new Map(normal.map((n) => [n.vehicleId, n.count]));
  const changeOf = new Map(changes.map((c) => [`${c.vehicleId}|${c.date}`, c.count]));
  const used = new Set([...normal.map((n) => n.vehicleId), ...changes.map((c) => c.vehicleId), ...holds.map((h) => h.vehicleId)]);

  const cabs = vehicles
    .filter((v) => v.active || used.has(v.id))
    .map((v) => ({
      key: v.key,
      name: v.name,
      hidden: !v.active,
      normal: normalOf.get(v.id) ?? 0,
      days: days.map((date) => {
        const changed = changeOf.has(`${v.id}|${date}`);
        const count = changed ? changeOf.get(`${v.id}|${date}`)! : (normalOf.get(v.id) ?? 0);
        const mine = holds.filter((h) => h.vehicleId === v.id && h.date === date);
        const waiting = mine.filter((h) => h.booking.status === "pending_payment").length;
        return { count, changed, booked: mine.length, waiting, free: count - mine.length };
      }),
    }));

  const keyOf = new Map(vehicles.map((v) => [v.id, v.key]));
  const bookings: CityBooking[] | null = canSeeBookings
    ? holds.map((h) => ({
        ref: h.booking.ref,
        name: h.booking.name,
        cab: keyOf.get(h.vehicleId) ?? "",
        date: h.date,
        trip: `${h.booking.fromPlace} → ${h.booking.toPlace}`,
        pickupDate: h.booking.pickupDate,
        pickupTime: h.booking.pickupTime,
        waiting: h.booking.status === "pending_payment",
      }))
    : null;

  return {
    cities,
    city: { id: chosen.id, name: chosen.name, state: chosen.area.name, places: chosen.places },
    from,
    today,
    days,
    cabs,
    bookings,
    noCity,
    canEdit,
  };
}

const count = z.number({ error: "Enter a number." }).int("Whole numbers only.").min(0, "At least 0.").max(MAX_CABS, `At most ${MAX_CABS}.`);

export const saveNormalSchema = z.object({
  city: z.string().min(1),
  /** cab type key → cabs. */
  normal: z.record(z.string(), count),
  /** The normal numbers the screen showed, to refuse a save over someone else's. */
  before: z.record(z.string(), z.number().int()),
});

/**
 * Saves a city's normal numbers (used on every date without its own number). 0 removes the row
 * (none). 409 when someone changed them since the screen read them.
 */
export async function saveCityNormal(user: SessionUser, body: unknown): Promise<{ saved: number }> {
  allow(user, "edit");
  const parsed = saveNormalSchema.safeParse(body);
  if (!parsed.success) invalid(parsed.error);
  const { normal, before } = parsed.data;
  const city = await findCity(parsed.data.city);
  const db = getDb();
  const vehicles = await db.cabVehicle.findMany({ where: { key: { in: Object.keys(normal) } }, select: { id: true, key: true, name: true } });
  const unknown = Object.keys(normal).filter((k) => !vehicles.some((v) => v.key === k));
  if (unknown.length) throw ApiError.validation({ normal: `No cab type ${unknown.join(", ")}.` }, "Reload the page: the cab types changed.");
  const current = new Map((await db.cabCityStock.findMany({ where: { cityId: city.id }, select: { vehicleId: true, count: true } })).map((r) => [r.vehicleId, r.count]));
  if (vehicles.some((v) => (before[v.key] ?? 0) !== (current.get(v.id) ?? 0))) {
    throw ApiError.conflict(`Someone changed ${city.name}'s numbers while you were editing. Reload the page to see them, then try again.`);
  }
  const changes = vehicles.flatMap((v) => (normal[v.key]! === (current.get(v.id) ?? 0) ? [] : [{ v, before: current.get(v.id) ?? 0, next: normal[v.key]! }]));
  if (!changes.length) return { saved: 0 };
  const stamp = stampOf(user);
  await db.$transaction(
    changes.map(({ v, next }) =>
      next > 0
        ? db.cabCityStock.upsert({ where: { cityId_vehicleId: { cityId: city.id, vehicleId: v.id } }, create: { cityId: city.id, vehicleId: v.id, count: next, ...stamp }, update: { count: next, ...stamp } })
        : db.cabCityStock.deleteMany({ where: { cityId: city.id, vehicleId: v.id } }),
    ),
  );
  await recordAudit(user, {
    action: "cab_fare.update",
    target: { type: "cab_fare", id: city.areaId, label: `cab stock of ${city.name}` },
    changes: changes.map(({ v, before: was, next }) => ({ field: `${v.name} normal number`, before: String(was), after: String(next) })),
  });
  return { saved: changes.length };
}

export const saveDatesSchema = z
  .object({
    city: z.string().min(1),
    vehicle: z.string().min(1).max(60),
    from: z.string().refine(isRealIsoDate, "Choose a date."),
    to: z.string().refine(isRealIsoDate, "Choose a date."),
    /** The number on these dates; null = back to the normal number. */
    count: count.nullable(),
  })
  .superRefine((v, ctx) => {
    if (v.to < v.from) ctx.addIssue({ code: "custom", path: ["to"], message: "The last date can't be before the first." });
  });

/**
 * One cab's number on one date or a range (e.g. 25–31 Dec: 3 Dzires), saved as one row per date;
 * `count: null` puts those dates back to the normal number. Dates before today can't be changed.
 */
export async function saveCityDates(user: SessionUser, body: unknown): Promise<{ dates: number }> {
  allow(user, "edit");
  const parsed = saveDatesSchema.safeParse(body);
  if (!parsed.success) invalid(parsed.error);
  const { vehicle, from, to, count: next } = parsed.data;
  const today = businessToday();
  if (from < today) throw ApiError.validation({ from: "Dates before today can't be changed." });
  const dates: string[] = [];
  for (let d = from; d <= to; d = shiftIsoDate(d, { days: 1 })) {
    dates.push(d);
    if (dates.length > MAX_RANGE_DAYS) throw ApiError.validation({ to: `At most ${MAX_RANGE_DAYS} days at once.` });
  }
  const city = await findCity(parsed.data.city);
  const db = getDb();
  const cab = await db.cabVehicle.findUnique({ where: { key: vehicle }, select: { id: true, name: true } });
  if (!cab) throw ApiError.notFound("This cab type no longer exists. Reload the page.");
  // What these dates had before, for the history ("2 → 3"; "different numbers" when they differed).
  const [prior, normalRow] = await Promise.all([
    db.cabCityStockChange.findMany({ where: { cityId: city.id, vehicleId: cab.id, date: { in: dates } }, select: { date: true, count: true } }),
    db.cabCityStock.findUnique({ where: { cityId_vehicleId: { cityId: city.id, vehicleId: cab.id } }, select: { count: true } }),
  ]);
  const normal = normalRow?.count ?? 0;
  const priorOf = new Map(prior.map((p) => [p.date, p.count]));
  const was = [...new Set(dates.map((d) => priorOf.get(d) ?? normal))];
  const stamp = stampOf(user);
  if (next === null) {
    await db.cabCityStockChange.deleteMany({ where: { cityId: city.id, vehicleId: cab.id, date: { in: dates } } });
  } else {
    await db.$transaction([
      db.cabCityStockChange.deleteMany({ where: { cityId: city.id, vehicleId: cab.id, date: { in: dates } } }),
      db.cabCityStockChange.createMany({ data: dates.map((date) => ({ cityId: city.id, vehicleId: cab.id, date, count: next, ...stamp })) }),
    ]);
  }
  const when = from === to ? shortDate(from) : `${shortDate(from)} – ${shortDate(to)}`;
  await recordAudit(user, {
    action: "cab_fare.update",
    target: { type: "cab_fare", id: city.areaId, label: `cab stock of ${city.name}` },
    changes: [{ field: `${cab.name} on ${when}`, before: was.length === 1 ? String(was[0]) : "different numbers", after: next === null ? `${normal} (back to the normal number)` : String(next) }],
  });
  return { dates: dates.length };
}
