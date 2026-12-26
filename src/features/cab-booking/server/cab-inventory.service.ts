import "server-only";

/**
 * Admin → Cab inventory (stock by city and date, client decisions 21 Dec 2026): each stock city's
 * number of every cab type on each date, filled in for one date or a range (dates only since 26 Dec
 * 2026, client decision: no everyday number; staff are warned before dates run out, cab-dates.service.ts). Every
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
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import type { Prisma } from "@/generated/prisma/client";
import { ApiError } from "@/server/utils/api-error";
import { businessToday, isRealIsoDate, shiftIsoDate } from "@/ui/business-date";
import { CHARGE_KEYS, INVENTORY_DAYS, MAX_CABS, MAX_CHARGE, MAX_RANGE_DAYS, NO_CHARGES, type Charges, type CityBooking, type CityStock, type DatesReply, type InventoryCity } from "../cab-inventory.types";
import { norm } from "../rules";
import { placesWithoutCity, type CityNames } from "../stock-pools";
import { pickupsInUse, refreshFares } from "./cab-fares-admin.shared";
import { filledUntil } from "./cab-dates.service";
import { placesInUse, refreshPlaces, renameWrites, type PlaceUse } from "./place-names.service";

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
async function pickupsWithoutCity(cities: CityNames[]): Promise<string[]> {
  return placesWithoutCity((await pickupsInUse()).map((p) => p.place), cities);
}

/**
 * One city's 14 days from `from` (default today): every cab type shown on the website (and any
 * hidden one that has cabs or bookings here), and each day's number, booked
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
    select: { id: true, name: true, locations: { select: { id: true, name: true, airport: true }, orderBy: { name: "asc" } } },
    orderBy: { name: "asc" },
  });
  const cities: InventoryCity[] = rows.map((c) => ({ id: c.id, name: c.name }));
  const [noCity, charges, used] = await Promise.all([pickupsWithoutCity(rows), hasPermission(user, "cab_fares:view") ? allCharges() : null, placesInUse()]);
  const canEditCharges = hasPermission(user, "cab_fares:edit");
  const chosen = rows.find((c) => c.id === input.city) ?? rows[0];
  if (!chosen) return { cities, city: null, places: [], from, today, days, cabs: [], charges, canEditCharges, bookings: canSeeBookings ? [] : null, noCity, canEdit };

  const [vehicles, runs, numbers, holds] = await Promise.all([
    db.cabVehicle.findMany({ select: { id: true, key: true, name: true, active: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    filledUntil(today),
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
  const untilOf = new Map(runs.filter((r) => r.cityId === chosen.id).map((r) => [r.vehicleId, r.last]));
  const numberOf = new Map(numbers.map((c) => [`${c.vehicleId}|${c.date}`, c.count]));
  const usedCabs = new Set([...untilOf.keys(), ...numbers.map((c) => c.vehicleId), ...holds.map((h) => h.vehicleId)]);

  const cabs = vehicles
    .filter((v) => v.active || usedCabs.has(v.id))
    .map((v) => ({
      key: v.key,
      name: v.name,
      hidden: !v.active,
      until: untilOf.get(v.id) ?? null,
      days: days.map((date) => {
        const filled = numberOf.has(`${v.id}|${date}`);
        const count = numberOf.get(`${v.id}|${date}`) ?? 0;
        const mine = holds.filter((h) => h.vehicleId === v.id && h.date === date);
        const waiting = mine.filter((h) => h.booking.status === "pending_payment").length;
        return { count, filled, booked: mine.length, waiting, free: count - mine.length };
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
    places: chosen.locations.map((l) => ({ ...l, uses: new Set(used.filter((u) => norm(u.place) === norm(l.name)).map((u) => u.usedBy)).size })),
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

/** Every city's extra charges: city id → cab type key → its four charges. */
async function allCharges(): Promise<Record<string, Record<string, Charges>>> {
  const out: Record<string, Record<string, Charges>> = {};
  for (const { cityId, vehicle, ...c } of await getDb().cabCityCharge.findMany({ select: { cityId: true, extraKm: true, extraHour: true, waiting: true, vehicle: { select: { key: true } } } })) {
    (out[cityId] ??= {})[vehicle.key] = c;
  }
  return out;
}

const amount = z.number({ error: "Enter a number." }).int("Whole rupees only.").min(0, "At least 0.").max(MAX_CHARGE, `At most ${MAX_CHARGE}.`);
const chargesSchema = z.object({ extraKm: amount, extraHour: amount, waiting: amount });
export const saveChargesSchema = z.object({
  city: z.string().min(1),
  /** cab type key → its charges. */
  charges: z.record(z.string(), chargesSchema),
  /** The charges the screen showed, to refuse a save over someone else's. */
  before: z.record(z.string(), chargesSchema),
});
const CHARGE_WORDS = { extraKm: "per extra km", extraHour: "per extra hour", waiting: "waiting per hour" } as const;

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
    from: z.string().refine(isRealIsoDate, "Choose a date."),
    to: z.string().refine(isRealIsoDate, "Choose a date."),
    /** cab type key → cabs on each of these dates. A cab left out isn't changed. */
    counts: z.record(z.string(), count).refine((c) => Object.keys(c).length, "Type the number of cabs."),
    /** What to do with dates that already have another number; unset = ask when only some of them do. */
    existing: z.enum(["replace", "keep"]).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.to < v.from) ctx.addIssue({ code: "custom", path: ["to"], message: "The last date can't be before the first." });
  });

const span = (from: string, to: string) => (from === to ? shortDate(from) : `${shortDate(from)} – ${shortDate(to)}`);

/** Dates with their numbers as spans: "25 Dec 2026 – 31 Dec 2026: 5". `rows` in date order. */
function spans(rows: { date: string; count: number }[]): string[] {
  const out: { from: string; to: string; count: number }[] = [];
  for (const r of rows) {
    const last = out.at(-1);
    if (last && last.count === r.count && shiftIsoDate(last.to, { days: 1 }) === r.date) last.to = r.date;
    else out.push({ from: r.date, to: r.date, count: r.count });
  }
  return out.map((s) => `${span(s.from, s.to)}: ${s.count}`);
}

/**
 * Fills cabs in for one date or a range (e.g. 25–31 Dec: 3 Dzires, 2 Altos), saved as one row per
 * date; 0 = none those days. Dates before today can't be changed. When some of the dates already
 * have another number (a festival week inside the year being filled), nothing is saved and `ask` lists
 * them, until `existing` says to replace or keep them.
 */
export async function saveCityDates(user: SessionUser, body: unknown): Promise<DatesReply> {
  allow(user, "edit");
  const parsed = saveDatesSchema.safeParse(body);
  if (!parsed.success) invalid(parsed.error);
  const { counts, from, to, existing } = parsed.data;
  if (from < businessToday()) throw ApiError.validation({ from: "Dates before today can't be changed." });
  const dates: string[] = [];
  for (let d = from; d <= to; d = shiftIsoDate(d, { days: 1 })) {
    dates.push(d);
    if (dates.length > MAX_RANGE_DAYS) throw ApiError.validation({ to: `At most ${MAX_RANGE_DAYS} days (a year) at once.` });
  }
  const city = await findCity(parsed.data.city);
  const db = getDb();
  const cabs = await db.cabVehicle.findMany({ where: { key: { in: Object.keys(counts) } }, select: { id: true, key: true, name: true }, orderBy: { sortOrder: "asc" } });
  if (cabs.length !== Object.keys(counts).length) throw ApiError.conflict("The cab types changed. Reload the page.");
  const where = { cityId: city.id, vehicleId: { in: cabs.map((c) => c.id) }, date: { gte: from, lte: to } };
  const saved = await db.cabCityStockChange.findMany({ where, select: { vehicleId: true, date: true, count: true }, orderBy: { date: "asc" } });
  const plan = cabs.map((cab) => {
    const next = counts[cab.key]!;
    const mine = saved.filter((r) => r.vehicleId === cab.id);
    const other = mine.filter((r) => r.count !== next);
    // The same other number on every date is a plain change ("2 → 3"), not a surprise.
    const surprise = other.length > 0 && !(mine.length === dates.length && new Set(mine.map((r) => r.count)).size === 1);
    return { cab, next, mine, other, surprise };
  });
  if (!existing) {
    const ask = plan.filter((p) => p.surprise).map((p) => {
      const list = spans(p.other);
      return `${p.cab.name}: ${list.slice(0, 4).join("; ")}${list.length > 4 ? ` and ${list.length - 4} more` : ""}`;
    });
    if (ask.length) return { saved: 0, ask };
  }

  const stamp = stampOf(user);
  const writes = plan.map((p) => {
    const kept = new Set((existing === "keep" ? p.mine : p.mine.filter((r) => r.count === p.next)).map((r) => r.date));
    return { ...p, dates: dates.filter((d) => !kept.has(d)) };
  }).filter((p) => p.dates.length);
  if (!writes.length) return { saved: 0, ask: [] };
  await db.$transaction([
    ...writes.map((p) => db.cabCityStockChange.deleteMany({ where: { cityId: city.id, vehicleId: p.cab.id, date: { in: p.dates } } })),
    db.cabCityStockChange.createMany({ data: writes.flatMap((p) => p.dates.map((date) => ({ cityId: city.id, vehicleId: p.cab.id, date, count: p.next, ...stamp }))) }),
  ]);
  await recordAudit(user, {
    action: "cab_fare.update",
    target: { type: "cab_fare", id: city.id, label: `cab stock of ${city.name}` },
    changes: writes.map((p) => {
      const was = new Set(p.dates.map((d) => p.mine.find((r) => r.date === d)?.count ?? null));
      const before = was.size > 1 ? "different numbers" : [...was][0];
      return { field: `${p.cab.name} on ${span(from, to)}${existing === "keep" && p.other.length ? " (dates already filled kept)" : ""}`, before: before === null || before === undefined ? null : String(before), after: String(p.next) };
    }),
  });
  return { saved: writes.reduce((n, p) => n + p.dates.length, 0), ask: [] };
}

// ─── The cities ──────────────────────────────────────────────────────────────

const nameSchema = z.object({ name: z.string({ error: "Type a name." }).trim().min(1, "Type a name.").max(100, "At most 100 characters.") });

/** The name typed, tidied; 422 when another city or location has it (a name means one place). */
async function newName(body: unknown, id: string | null): Promise<string> {
  const parsed = nameSchema.safeParse(body);
  if (!parsed.success) invalid(parsed.error);
  const name = parsed.data.name.replace(/\s+/g, " ");
  const db = getDb();
  const [cities, places] = await Promise.all([db.cabStockCity.findMany({ select: { id: true, name: true } }), db.cabPlace.findMany({ select: { id: true, name: true, city: { select: { name: true } } } })]);
  const taken = (p: { id: string; name: string }) => p.id !== id && norm(p.name) === norm(name);
  const city = cities.find(taken);
  if (city) throw ApiError.validation({ name: `${city.name} is already a city in the list.` });
  const place = places.find(taken);
  if (place) throw ApiError.validation({ name: `${place.name} is already a location of ${place.city.name}.` });
  return name;
}

/** Runs a rename with everything it changes, all or nothing. */
async function runRename(writes: Prisma.PrismaPromise<unknown>[]): Promise<void> {
  try {
    await getDb().$transaction(writes);
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) throw ApiError.conflict("Someone saved a fare or page with this name just now. Nothing was changed. Try again.");
    if (isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) throw ApiError.validation({ name: "A fare with the new name already exists, so there would be two. Remove one of them first." });
    throw error;
  }
}
const usersOf = (uses: PlaceUse[], names: readonly string[]) => {
  const wanted = new Set(names.map(norm));
  return [...new Set(uses.filter((u) => wanted.has(norm(u.place))).map((u) => u.usedBy))];
};

/** The fares whose start place only this city covers, given the cities that would be left. */
async function faresLeftOut(before: CityNames[], after: CityNames[], skip?: string): Promise<string[]> {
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
 * Renames a city: its cab numbers, locations and bookings stay with it, and every fare, package
 * and page that has the name gets the new one (26 Dec 2026). Refused when a fare starts at a place
 * that isn't in the list and only the old name covered ("Guwahati hotel").
 */
export async function renameCity(user: SessionUser, id: string, body: unknown): Promise<InventoryCity> {
  allow(user, "edit");
  const city = await findCity(id);
  const name = await newName(body, id);
  if (name === city.name) return { id, name };
  const db = getDb();
  const all = await db.cabStockCity.findMany({ select: { id: true, name: true, locations: { select: { name: true } } } });
  const lost = await faresLeftOut(all, all.map((c) => (c.id === id ? { ...c, name } : c)), norm(city.name));
  if (lost.length) throw ApiError.validation({ name: `“${name}” would no longer cover: ${someOf(lost)}. Add those as locations of ${city.name} first.` });
  const { writes, touched } = await renameWrites(city.name, name, stampOf(user));
  await runRename([db.cabStockCity.update({ where: { id }, data: { name, ...stampOf(user) } }), ...writes]);
  await recordAudit(user, { action: "cab_fare.update", target: { type: "cab_fare", id, label: `cab city ${name}` }, changes: renameChanges(city.name, name, touched) });
  refreshPlaces();
  return { id, name };
}

const renameChanges = (before: string, after: string, touched: string) => [{ field: "name", before, after }, ...(touched ? [{ field: "also renamed in", before: null, after: touched }] : [])];

/** Removes a city with its cab numbers and locations. Refused while a fare, package or page has one of its places, or a booking used its cabs. */
export async function removeCity(user: SessionUser, id: string): Promise<void> {
  allow(user, "edit");
  const city = await findCity(id);
  const db = getDb();
  if (await db.cabHold.count({ where: { cityId: id } })) throw ApiError.conflict(`${city.name} has bookings, so it can't be removed. Set its cabs to 0 instead.`);
  const all = await db.cabStockCity.findMany({ select: { id: true, name: true, locations: { select: { name: true } } } });
  const own = [city.name, ...(all.find((c) => c.id === id)?.locations ?? []).map((l) => l.name)];
  const using = [...new Set([...usersOf(await placesInUse(), own), ...(await faresLeftOut(all, all.filter((c) => c.id !== id), norm(city.name)))])];
  if (using.length) throw ApiError.conflict(`${city.name} or one of its locations is still used by: ${someOf(using)}. Change or remove those first.`);
  await db.$transaction([
    db.cabStockCity.delete({ where: { id } }),
    // Its hidden "service area" row goes too, once no other city or booking is filed under it.
    db.cabServiceArea.deleteMany({ where: { id: city.areaId, stockCities: { none: {} }, holds: { none: {} } } }),
  ]);
  await recordAudit(user, { action: "cab_fare.delete", target: { type: "cab_fare", id, label: `cab city ${city.name}` }, changes: [{ field: "name", before: city.name, after: null }] });
  refreshFares();
}

// ─── A city's locations (client request, 26 Dec 2026) ────────────────────────

const airportSchema = z.object({ airport: z.boolean().default(false) });
const airportOf = (body: unknown) => {
  const parsed = airportSchema.safeParse(body);
  if (!parsed.success) invalid(parsed.error);
  return parsed.data.airport;
};

async function findPlace(id: string) {
  const place = z.string().uuid().safeParse(id).success ? await getDb().cabPlace.findUnique({ where: { id }, include: { city: { select: { name: true } } } }) : null;
  if (!place) throw ApiError.notFound("This location no longer exists. Reload the page.");
  return place;
}

/** History lines are filed under the city, like its other changes. */
const placeTarget = (cityId: string, name: string, city: string) => ({ type: "cab_fare" as const, id: cityId, label: `cab location ${name} (${city})` });
const yesNo = (v: boolean) => (v ? "yes" : "no");

/** Adds a location ("Shillong Airport") to a city; fares and pages can pick it at once. */
export async function addPlace(user: SessionUser, body: unknown): Promise<{ id: string }> {
  allow(user, "edit");
  const city = await findCity(String((body as { city?: unknown } | null)?.city ?? ""));
  const airport = airportOf(body);
  const name = await newName(body, null);
  const place = await getDb().cabPlace.create({ data: { cityId: city.id, name, airport, ...stampOf(user) } });
  await recordAudit(user, { action: "cab_fare.create", target: placeTarget(city.id, name, city.name), changes: [{ field: "name", before: null, after: name }, ...(airport ? [{ field: "airport", before: null, after: "yes" }] : [])] });
  refreshPlaces();
  return { id: place.id };
}

/** Changes a location's name (in every fare, package and page that has it) or whether it is an airport. */
export async function savePlace(user: SessionUser, id: string, body: unknown): Promise<{ id: string; touched: string }> {
  allow(user, "edit");
  const place = await findPlace(id);
  const airport = airportOf(body);
  const name = await newName(body, id);
  if (place.airport && !airport) {
    const flown = usersOf((await placesInUse()).filter((u) => u.asAirport), [place.name]);
    if (flown.length) throw ApiError.validation({ airport: `${place.name} is the airport of: ${someOf(flown)}. Change or remove those first.` });
  }
  const renamed = name !== place.name;
  const { writes, touched } = renamed ? await renameWrites(place.name, name, stampOf(user)) : { writes: [], touched: "" };
  if (!renamed && airport === place.airport) return { id, touched };
  await runRename([getDb().cabPlace.update({ where: { id }, data: { name, airport, ...stampOf(user) } }), ...writes]);
  await recordAudit(user, {
    action: "cab_fare.update",
    target: placeTarget(place.cityId, name, place.city.name),
    changes: [...(renamed ? renameChanges(place.name, name, touched) : []), ...(airport !== place.airport ? [{ field: "airport", before: yesNo(place.airport), after: yesNo(airport) }] : [])],
  });
  refreshPlaces();
  return { id, touched };
}

/** Removes a location. Refused while a fare, package or page has it. */
export async function removePlace(user: SessionUser, id: string): Promise<void> {
  allow(user, "edit");
  const place = await findPlace(id);
  const using = usersOf(await placesInUse(), [place.name]);
  if (using.length) throw ApiError.conflict(`${place.name} is still used by: ${someOf(using)}. Change or remove those first.`);
  await getDb().cabPlace.delete({ where: { id } });
  await recordAudit(user, { action: "cab_fare.delete", target: placeTarget(place.cityId, place.name, place.city.name), changes: [{ field: "name", before: place.name, after: null }] });
  refreshPlaces();
}
