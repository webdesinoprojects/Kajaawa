import "server-only";

/**
 * Admin → Cab inventory (stock by city and date, client decisions 21 Dec 2026): each stock city's
 * normal number of every cab type, and dates with their own number (one date or a range). Every
 * trip whose start place has the city's name in it takes its cabs from these (stock-pools.ts); a
 * round trip or taxi package takes one on every day of the trip.
 *
 * Needs cab_inventory:view to read, cab_inventory:edit to save. Who booked: cab_enquiries:view.
 * The cities themselves are added, renamed and removed here too (client request, 25 Dec 2026; there
 * is no Service areas screen any more). Changes are filed in Activity under the city.
 */
import { z } from "zod";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { recordAudit } from "@/features/audit/server/audit.service";
import { holdingAt } from "@/features/bookings/server/holds";
import { hasPermission } from "@/server/auth/permissions";
import { getDb } from "@/server/db/prisma";
import { ApiError } from "@/server/utils/api-error";
import { businessToday, isRealIsoDate, shiftIsoDate } from "@/ui/business-date";
import { CHARGE_KEYS, INVENTORY_DAYS, MAX_CABS, MAX_CHARGE, MAX_RANGE_DAYS, NO_CHARGES, type Charges, type CityBooking, type CityStock, type InventoryCity } from "../cab-inventory.types";
import { norm } from "../rules";
import { placesWithoutCity } from "../stock-pools";
import { pickupsInUse, refreshFares } from "./cab-fares-admin.shared";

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
  const city = z.string().uuid().safeParse(id).success ? await getDb().cabStockCity.findUnique({ where: { id } }) : null;
  if (!city) throw ApiError.notFound("This city no longer exists. Reload the page.");
  return city;
}

/** Start places in use with no stock city's name in them (trips from them only show Send query). */
async function pickupsWithoutCity(cities: { name: string }[]): Promise<string[]> {
  return placesWithoutCity((await pickupsInUse()).map((p) => p.place), cities);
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
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  const cities: InventoryCity[] = rows.map((c) => ({ id: c.id, name: c.name }));
  const [noCity, charges] = await Promise.all([pickupsWithoutCity(rows), hasPermission(user, "cab_fares:view") ? allCharges() : null]);
  const canEditCharges = hasPermission(user, "cab_fares:edit");
  const chosen = rows.find((c) => c.id === input.city) ?? rows[0];
  if (!chosen) return { cities, city: null, from, today, days, cabs: [], charges, canEditCharges, bookings: canSeeBookings ? [] : null, noCity, canEdit };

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
    city: { id: chosen.id, name: chosen.name },
    from,
    today,
    days,
    cabs,
    charges,
    canEditCharges,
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
    target: { type: "cab_fare", id: city.id, label: `cab stock of ${city.name}` },
    changes: changes.map(({ v, before: was, next }) => ({ field: `${v.name} normal number`, before: String(was), after: String(next) })),
  });
  return { saved: changes.length };
}

/** Every city's extra charges: city id → cab type key → its four charges. */
async function allCharges(): Promise<Record<string, Record<string, Charges>>> {
  const out: Record<string, Record<string, Charges>> = {};
  for (const { cityId, vehicle, ...c } of await getDb().cabCityCharge.findMany({ select: { cityId: true, extraKm: true, extraHour: true, waiting: true, perExtraDay: true, vehicle: { select: { key: true } } } })) {
    (out[cityId] ??= {})[vehicle.key] = c;
  }
  return out;
}

const amount = z.number({ error: "Enter a number." }).int("Whole rupees only.").min(0, "At least 0.").max(MAX_CHARGE, `At most ${MAX_CHARGE}.`);
const chargesSchema = z.object({ extraKm: amount, extraHour: amount, waiting: amount, perExtraDay: amount });
export const saveChargesSchema = z.object({
  city: z.string().min(1),
  /** cab type key → its charges. */
  charges: z.record(z.string(), chargesSchema),
  /** The charges the screen showed, to refuse a save over someone else's. */
  before: z.record(z.string(), chargesSchema),
});
const CHARGE_WORDS = { extraKm: "per extra km", extraHour: "per extra hour", waiting: "waiting per hour", perExtraDay: "per extra day" } as const;

/**
 * Saves a city's extra charges (client request, 25 Dec 2026: they differ by city, so they are not
 * on the cab type). A cab with all four at 0 keeps no row. Prices, so it needs cab_fares:edit.
 */
export async function saveCityCharges(user: SessionUser, body: unknown): Promise<{ saved: number }> {
  allow(user, "view");
  if (!hasPermission(user, "cab_fares:edit")) throw ApiError.forbidden();
  const parsed = saveChargesSchema.safeParse(body);
  if (!parsed.success) invalid(parsed.error);
  const { charges, before } = parsed.data;
  const city = await findCity(parsed.data.city);
  const db = getDb();
  const vehicles = await db.cabVehicle.findMany({ where: { key: { in: Object.keys(charges) } }, select: { id: true, key: true, name: true } });
  if (vehicles.length !== Object.keys(charges).length) throw ApiError.conflict("The cab types changed. Reload the page.");
  const current = (await allCharges())[city.id] ?? {};
  const same = (a: Charges, b: Charges) => CHARGE_KEYS.every((k) => a[k] === b[k]);
  if (vehicles.some((v) => !same(before[v.key] ?? NO_CHARGES, current[v.key] ?? NO_CHARGES))) {
    throw ApiError.conflict(`Someone changed ${city.name}'s charges while you were editing. Reload the page to see them, then try again.`);
  }
  const changed = vehicles.filter((v) => !same(charges[v.key]!, current[v.key] ?? NO_CHARGES));
  if (!changed.length) return { saved: 0 };
  const stamp = stampOf(user);
  await db.$transaction(
    changed.map((v) => {
      const next = charges[v.key]!;
      const where = { cityId: city.id, vehicleId: v.id };
      return same(next, NO_CHARGES)
        ? db.cabCityCharge.deleteMany({ where })
        : db.cabCityCharge.upsert({ where: { cityId_vehicleId: where }, create: { ...where, ...next, ...stamp }, update: { ...next, ...stamp } });
    }),
  );
  await recordAudit(user, {
    action: "cab_fare.update",
    target: { type: "cab_fare", id: city.id, label: `cab charges of ${city.name}` },
    changes: changed.flatMap((v) => {
      const was = current[v.key] ?? NO_CHARGES;
      return CHARGE_KEYS.filter((k) => was[k] !== charges[v.key]![k]).map((k) => ({ field: `${v.name} ${CHARGE_WORDS[k]}`, before: `₹${was[k]}`, after: `₹${charges[v.key]![k]}` }));
    }),
  });
  refreshFares();
  return { saved: changed.length };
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
    target: { type: "cab_fare", id: city.id, label: `cab stock of ${city.name}` },
    changes: [{ field: `${cab.name} on ${when}`, before: was.length === 1 ? String(was[0]) : "different numbers", after: next === null ? `${normal} (back to the normal number)` : String(next) }],
  });
  return { dates: dates.length };
}

// ─── The cities ──────────────────────────────────────────────────────────────

const cityNameSchema = z.object({ name: z.string({ error: "Type the city's name." }).trim().min(1, "Type the city's name.").max(100, "At most 100 characters.") });

/** The name typed, tidied; 422 when another city has it. */
async function newName(body: unknown, id: string | null): Promise<string> {
  const parsed = cityNameSchema.safeParse(body);
  if (!parsed.success) invalid(parsed.error);
  const name = parsed.data.name.replace(/\s+/g, " ");
  const same = (await getDb().cabStockCity.findMany({ select: { id: true, name: true } })).find((c) => c.id !== id && norm(c.name) === norm(name));
  if (same) throw ApiError.validation({ name: `${same.name} is already in the list.` });
  return name;
}

/** The fares whose start place only this city covers, given the cities that would be left. */
async function faresLeftOut(before: { name: string }[], after: { name: string }[], skip?: string): Promise<string[]> {
  const used = (await pickupsInUse()).filter((p) => norm(p.place) !== skip);
  const already = new Set(placesWithoutCity(used.map((p) => p.place), before).map(norm));
  const lost = new Set(placesWithoutCity(used.map((p) => p.place), after).map(norm).filter((p) => !already.has(p)));
  return [...new Set(used.filter((p) => lost.has(norm(p.place))).map((p) => `${p.place} (${p.usedBy})`))];
}
const someOf = (list: string[]) => `${list.slice(0, 5).join(", ")}${list.length > 5 ? ` and ${list.length - 5} more` : ""}`;

/**
 * Adds a city, with no cabs yet. The database still files every city and its bookings under a
 * "service area" row; nobody sees those any more, so a new city gets one of its own name.
 */
export async function addCity(user: SessionUser, body: unknown): Promise<InventoryCity> {
  allow(user, "edit");
  const name = await newName(body, null);
  const stamp = stampOf(user);
  const city = await getDb().$transaction(async (tx) => {
    const area = await tx.cabServiceArea.upsert({ where: { name }, create: { name, cities: [name], ...stamp }, update: {} });
    return tx.cabStockCity.create({ data: { areaId: area.id, name, ...stamp } });
  });
  await recordAudit(user, { action: "cab_fare.create", target: { type: "cab_fare", id: city.id, label: `cab city ${name}` }, changes: [{ field: "name", before: null, after: name }] });
  refreshFares();
  return { id: city.id, name };
}

/**
 * Renames a city: its cab numbers and bookings stay with it, and its hourly packages follow.
 * Refused when a fare starts at a place the new name no longer covers.
 */
export async function renameCity(user: SessionUser, id: string, body: unknown): Promise<InventoryCity> {
  allow(user, "edit");
  const city = await findCity(id);
  const name = await newName(body, id);
  if (name === city.name) return { id, name };
  const db = getDb();
  const all = await db.cabStockCity.findMany({ select: { id: true, name: true } });
  const lost = await faresLeftOut(all, all.map((c) => (c.id === id ? { ...c, name } : c)), norm(city.name) === norm(name) ? undefined : await onlyHourly(city.name));
  if (lost.length) throw ApiError.validation({ name: `“${name}” would no longer cover: ${someOf(lost)}. Change those fares first.` });
  const slabs = (await db.cabHourlySlab.findMany({ select: { id: true, city: true } })).filter((h) => norm(h.city) === norm(city.name)).map((h) => h.id);
  await db.$transaction([
    db.cabStockCity.update({ where: { id }, data: { name, ...stampOf(user) } }),
    db.cabHourlySlab.updateMany({ where: { id: { in: slabs } }, data: { city: name } }),
  ]);
  await recordAudit(user, { action: "cab_fare.update", target: { type: "cab_fare", id, label: `cab city ${name}` }, changes: [{ field: "name", before: city.name, after: name }] });
  refreshFares();
  return { id, name };
}

/** The city's name when only its hourly packages use it as a place (they are renamed with it). */
async function onlyHourly(name: string): Promise<string | undefined> {
  const others = (await pickupsInUse()).some((p) => norm(p.place) === norm(name) && p.usedBy !== "hourly rentals");
  return others ? undefined : norm(name);
}

/** Removes a city with its cab numbers. Refused while a fare starts there or a booking used its cabs. */
export async function removeCity(user: SessionUser, id: string): Promise<void> {
  allow(user, "edit");
  const city = await findCity(id);
  const db = getDb();
  if (await db.cabHold.count({ where: { cityId: id } })) throw ApiError.conflict(`${city.name} has bookings, so it can't be removed. Set its cabs to 0 instead.`);
  const all = await db.cabStockCity.findMany({ select: { id: true, name: true } });
  const lost = await faresLeftOut(all, all.filter((c) => c.id !== id));
  if (lost.length) throw ApiError.conflict(`${city.name} is still used by: ${someOf(lost)}. Change or remove those fares first.`);
  await db.$transaction([
    db.cabStockCity.delete({ where: { id } }),
    // Its hidden "service area" row goes too, once no other city or booking is filed under it.
    db.cabServiceArea.deleteMany({ where: { id: city.areaId, stockCities: { none: {} }, holds: { none: {} } } }),
  ]);
  await recordAudit(user, { action: "cab_fare.delete", target: { type: "cab_fare", id, label: `cab city ${city.name}` }, changes: [{ field: "name", before: city.name, after: null }] });
  refreshFares();
}
