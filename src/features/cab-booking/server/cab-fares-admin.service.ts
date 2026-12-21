import { destinationChoices, existingDestinations } from "@/features/destinations/server/where-it-shows";
import "server-only";
import { bookingSettingsSchema, CAB_FARE_SETTING_KEYS, cabTermsSchema } from "@/content/cab-booking/schema";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import type { Prisma } from "@/generated/prisma/client";
import { contentChanges } from "@/server/content/content-changes";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { ApiError } from "@/server/utils/api-error";
import {
  bookingSettingsEditSchema,
  createItemSchema,
  FARE_KINDS,
  FARE_SCHEMAS,
  issueFields,
  saveItemSchema,
  saveRecordSchema,
  termsEditSchema,
  type FareItems,
  type FareKind,
} from "../cab-fares-admin.schema";
import type { AdminFare, AdminFareRecord } from "../cab-fares-admin.types";
import { areaOfPlace, norm, pairKey } from "../rules";
import { allow, cabIds, checkCabs, checkPickups, itemChanges, newKey, parseVersion, pickupsInUse, refreshFares, requireId, savedByOthers } from "./cab-fares-admin.shared";

/**
 * Admin changes to cab types, route / airport / hourly fares, service areas, the
 * booking settings and the terms. Needs cab_fares:view to read, cab_fares:edit to
 * change. Every change is recorded in the history and shows on the website at once.
 */

type Row = { id: string; key: string; updatedAt: Date; updatedByName: string | null };
type Stamp = { updatedById: string; updatedByName: string };

/** How one kind is read, checked and written. */
type Kind<K extends FareKind> = {
  /** "route", for messages. */
  noun: string;
  list: () => Promise<{ row: Row; item: FareItems[K] }[]>;
  /** The name in the history, e.g. "route Guwahati → Shillong". */
  label: (item: FareItems[K]) => string;
  /** Checks that need the database. Throws 422. `id` is the record being changed. */
  check: (item: FareItems[K], id: string | null) => Promise<void>;
  keyFrom: (item: FareItems[K]) => string;
  create: (key: string, item: FareItems[K], stamp: Stamp) => Promise<{ id: string }>;
  /** Saves only if nobody saved since `version` (Prisma P2025 otherwise). */
  update: (id: string, version: Date, item: FareItems[K], stamp: Stamp) => Promise<unknown>;
  /** Checks the record may go, then removes it. */
  remove: (id: string, item: FareItems[K]) => Promise<void>;
};

const byOrder: { sortOrder?: "asc"; createdAt?: "asc" }[] = [{ sortOrder: "asc" }, { createdAt: "asc" }];
const faresByCab = { fares: { orderBy: { vehicle: { sortOrder: "asc" } } } } as const;

/** New records go last unless a position is given. */
const nextOrder = (last: { sortOrder: number } | null) => (last ? last.sortOrder + 1 : 0);
const lastBy = { orderBy: { sortOrder: "desc" }, select: { sortOrder: true } } as const;

/** Fare rows as they are stored: the cab's id instead of its key. */
const rows = <T extends { vehicle: string }>(list: T[], idOf: Map<string, string>) => list.map(({ vehicle, ...rest }) => ({ ...rest, vehicleId: idOf.get(vehicle)! }));

// ─── Cab types ───────────────────────────────────────────────────────────────

const vehicles: Kind<"vehicles"> = {
  noun: "cab type",
  list: async () =>
    (await getDb().cabVehicle.findMany({ orderBy: byOrder })).map((v) => ({
      row: v,
      item: {
        name: v.name,
        category: v.category,
        seats: v.seats,
        ac: v.ac,
        extraKm: v.extraKm,
        extraHour: v.extraHour,
        waiting: v.waiting,
        perExtraDay: v.perExtraDay,
        shape: v.shape as FareItems["vehicles"]["shape"],
        image: v.image,
        active: v.active,
        sortOrder: v.sortOrder,
      },
    })),
  label: (v) => `cab type ${v.name}`,
  check: async (item, id) => {
    const same = (await getDb().cabVehicle.findMany({ select: { id: true, name: true } })).find((v) => v.id !== id && norm(v.name) === norm(item.name));
    if (same) throw ApiError.validation({ name: "A cab type with this name already exists." });
  },
  keyFrom: (v) => v.name,
  create: async (key, { sortOrder, ...v }, stamp) =>
    getDb().cabVehicle.create({ data: { key, ...v, sortOrder: sortOrder ?? nextOrder(await getDb().cabVehicle.findFirst(lastBy)), ...stamp } }),
  update: (id, version, item, stamp) => getDb().cabVehicle.update({ where: { id, updatedAt: version }, data: { ...item, ...stamp } }),
  remove: async (id, item) => {
    const db = getDb();
    const where = { vehicleId: id };
    const counts = await Promise.all([
      db.cabRouteFare.count({ where }),
      db.cabTransferFare.count({ where }),
      db.cabHourlyFare.count({ where }),
      db.taxiPackagePrice.count({ where }),
      db.cabHold.count({ where }),
    ]);
    const names = ["route fares", "airport fares", "hourly fares", "taxi package prices", "bookings"];
    const used = counts.flatMap((n, i) => (n ? [`${n} ${names[i]}`] : []));
    if (used.length) throw ApiError.conflict(`${item.name} is still used by ${used.join(", ")}. Hide it instead (set it to not active), or remove those first.`);
    // Its Cab inventory counts (and the old area counts) mean nothing without fares: they go with it.
    await db.$transaction([db.cabStock.deleteMany({ where }), db.cabAreaStock.deleteMany({ where }), db.cabVehicle.delete({ where: { id } })]);
  },
};

// ─── Outstation routes ───────────────────────────────────────────────────────

const routes: Kind<"routes"> = {
  noun: "route",
  list: async () => {
    const { keyOf } = await cabIds();
    return (await getDb().cabRoute.findMany({ include: faresByCab, orderBy: byOrder })).map((r) => ({
      row: r,
      item: {
        from: r.fromCity,
        to: r.toCity,
        distanceKm: r.distanceKm,
        duration: r.duration,
        page: r.pageSlug,
        destinations: r.destinations,
        fares: r.fares.map((f) => ({ vehicle: keyOf.get(f.vehicleId)!, oneWay: f.oneWay, round: f.round, perExtraDay: f.perExtraDay })),
        sortOrder: r.sortOrder,
      },
    }));
  },
  label: (r) => `route ${r.from} → ${r.to}`,
  check: async (item, id) => {
    const db = getDb();
    if (norm(item.from) === norm(item.to)) throw ApiError.validation({ to: "The drop must be different from the pickup." });
    const same = await db.cabRoute.findUnique({ where: { pairKey: pairKey(item.from, item.to) }, select: { id: true } });
    if (same && same.id !== id) throw ApiError.validation({ to: `A route from ${item.from} to ${item.to} already exists.` });
    checkCabs(item.fares, (await cabIds()).idOf, "fares");
    await checkPickups({ from: item.from });
    if (item.page) {
      if (!(await db.cabPage.findUnique({ where: { slug: item.page }, select: { id: true } }))) throw ApiError.validation({ page: `No cab page with the address "${item.page}".` });
      const other = await db.cabRoute.findFirst({ where: { pageSlug: item.page, ...(id ? { NOT: { id } } : {}) }, select: { fromCity: true, toCity: true } });
      if (other) throw ApiError.validation({ page: `That page already belongs to the route ${other.fromCity} → ${other.toCity}.` });
    }
  },
  keyFrom: (r) => `${r.from} to ${r.to}`,
  create: async (key, { from, to, page, fares, sortOrder, ...r }, stamp) => {
    const { idOf } = await cabIds();
    return getDb().cabRoute.create({
      data: {
        key,
        ...r,
        // A destination that no longer exists is dropped quietly (17 Dec 2026).
        destinations: await existingDestinations(r.destinations),
        fromCity: from,
        toCity: to,
        pairKey: pairKey(from, to),
        pageSlug: page ?? null,
        sortOrder: sortOrder ?? nextOrder(await getDb().cabRoute.findFirst(lastBy)),
        ...stamp,
        fares: { create: rows(fares, idOf) },
      },
    });
  },
  update: async (id, version, { from, to, page, fares, sortOrder, ...r }, stamp) => {
    const { idOf } = await cabIds();
    return getDb().cabRoute.update({
      where: { id, updatedAt: version },
      data: { ...r, destinations: await existingDestinations(r.destinations), fromCity: from, toCity: to, pairKey: pairKey(from, to), pageSlug: page ?? null, sortOrder, ...stamp, fares: { deleteMany: {}, create: rows(fares, idOf) } },
    });
  },
  remove: async (id) => {
    // Its Cab inventory numbers (one way and round trip) go with it.
    const db = getDb();
    const route = await db.cabRoute.findUnique({ where: { id }, select: { key: true } });
    await db.$transaction([
      ...(route ? [db.cabStock.deleteMany({ where: { pool: { in: ["oneway", "round"].map((trip) => `route:${route.key}:${trip}`) } } })] : []),
      db.cabRoute.delete({ where: { id } }),
    ]);
  },
};

// ─── Airport transfers ───────────────────────────────────────────────────────

const transfers: Kind<"transfers"> = {
  noun: "airport transfer",
  list: async () => {
    const { keyOf } = await cabIds();
    return (await getDb().cabTransfer.findMany({ include: faresByCab, orderBy: byOrder })).map((t) => ({
      row: t,
      item: {
        airport: t.airport,
        area: t.area,
        distanceKm: t.distanceKm,
        duration: t.duration,
        destinations: t.destinations,
        fares: t.fares.map((f) => ({ vehicle: keyOf.get(f.vehicleId)!, pickup: f.pickup, drop: f.drop })),
        sortOrder: t.sortOrder,
      },
    }));
  },
  label: (t) => `airport transfer ${t.airport} ⇄ ${t.area}`,
  check: async (item, id) => {
    const same = await getDb().cabTransfer.findUnique({ where: { pairKey: pairKey(item.airport, item.area) }, select: { id: true } });
    if (same && same.id !== id) throw ApiError.validation({ area: `A transfer between ${item.airport} and ${item.area} already exists.` });
    checkCabs(item.fares, (await cabIds()).idOf, "fares");
    await checkPickups({ airport: item.airport, area: item.area });
  },
  keyFrom: (t) => `${t.airport} ${t.area}`,
  create: async (key, { fares, sortOrder, ...t }, stamp) => {
    const { idOf } = await cabIds();
    return getDb().cabTransfer.create({
      data: { key, ...t, destinations: await existingDestinations(t.destinations), pairKey: pairKey(t.airport, t.area), sortOrder: sortOrder ?? nextOrder(await getDb().cabTransfer.findFirst(lastBy)), ...stamp, fares: { create: rows(fares, idOf) } },
    });
  },
  update: async (id, version, { fares, sortOrder, ...t }, stamp) => {
    const { idOf } = await cabIds();
    return getDb().cabTransfer.update({
      where: { id, updatedAt: version },
      data: { ...t, destinations: await existingDestinations(t.destinations), pairKey: pairKey(t.airport, t.area), sortOrder, ...stamp, fares: { deleteMany: {}, create: rows(fares, idOf) } },
    });
  },
  remove: async (id) => {
    // Its Cab inventory numbers (both directions) go with it.
    const db = getDb();
    const transfer = await db.cabTransfer.findUnique({ where: { id }, select: { key: true } });
    await db.$transaction([
      ...(transfer ? [db.cabStock.deleteMany({ where: { pool: { in: ["from", "to"].map((dir) => `transfer:${transfer.key}:${dir}`) } } })] : []),
      db.cabTransfer.delete({ where: { id } }),
    ]);
  },
};

// ─── Hourly packages ─────────────────────────────────────────────────────────

const hourly: Kind<"hourly"> = {
  noun: "hourly package",
  list: async () => {
    const { keyOf } = await cabIds();
    return (await getDb().cabHourlySlab.findMany({ include: faresByCab, orderBy: byOrder })).map((h) => ({
      row: h,
      item: { hours: h.hours, km: h.km, fares: h.fares.map((f) => ({ vehicle: keyOf.get(f.vehicleId)!, fare: f.fare })), sortOrder: h.sortOrder },
    }));
  },
  label: (h) => `hourly package ${h.hours} hrs ${h.km} km`,
  check: async (item, id) => {
    const same = await getDb().cabHourlySlab.findFirst({ where: { hours: item.hours, km: item.km, ...(id ? { NOT: { id } } : {}) }, select: { id: true } });
    if (same) throw ApiError.validation({ km: `A ${item.hours} hrs ${item.km} km package already exists.` });
    checkCabs(item.fares, (await cabIds()).idOf, "fares");
  },
  keyFrom: (h) => `${h.hours}h ${h.km}km`,
  create: async (key, { fares, sortOrder, ...h }, stamp) => {
    const { idOf } = await cabIds();
    return getDb().cabHourlySlab.create({
      data: { key, ...h, sortOrder: sortOrder ?? nextOrder(await getDb().cabHourlySlab.findFirst(lastBy)), ...stamp, fares: { create: rows(fares, idOf) } },
    });
  },
  update: async (id, version, { fares, sortOrder, ...h }, stamp) => {
    const { idOf } = await cabIds();
    return getDb().cabHourlySlab.update({ where: { id, updatedAt: version }, data: { ...h, sortOrder, ...stamp, fares: { deleteMany: {}, create: rows(fares, idOf) } } });
  },
  remove: async (id) => {
    await getDb().cabHourlySlab.delete({ where: { id } });
  },
};

// ─── Service areas ───────────────────────────────────────────────────────────
// Town lists only since Cab inventory (20 Dec 2026): they say where we have cabs (a pickup must be
// in one). Their old cab counts stay in the database, untouched by saves, until the deploy-day
// switch has copied them into every trip (scripts/switch-cab-stock.ts); the live site's older code
// still books from them until then.

/** With these areas, would any pickup place in use be left outside every area? */
async function checkStillCovered(next: { cities: string[] }[], what: string): Promise<void> {
  const lost = (await pickupsInUse()).filter((p) => !areaOfPlace(next, p.place));
  if (!lost.length) return;
  const list = [...new Set(lost.map((p) => `${p.place} (${p.usedBy})`))].slice(0, 6).join(", ");
  throw ApiError.validation({ cities: `Still used for pickups: ${list}.` }, `${what} would leave pickup places with no service area.`);
}

type StockCityItem = FareItems["areas"]["stockCities"][number];

/**
 * Checks a state's stock cities against every other state's: a city name and a pickup place
 * are used once in all; a city may only be removed while no booking uses it.
 */
async function checkStockCities(cities: StockCityItem[], areaId: string | null): Promise<void> {
  const db = getDb();
  const all = await db.cabStockCity.findMany({ select: { id: true, name: true, areaId: true, places: true, area: { select: { name: true } } } });
  const elsewhere = all.filter((c) => c.areaId !== areaId);
  const mine = all.filter((c) => c.areaId === areaId);
  const fields: Record<string, string> = {};
  const placeOwner = new Map<string, string>();
  cities.forEach((city, i) => {
    if (city.id && !mine.some((c) => c.id === city.id)) fields[`stockCities.${i}.name`] = "This city belongs to another state. Reload the page.";
    const other = elsewhere.find((c) => norm(c.name) === norm(city.name));
    if (other) fields[`stockCities.${i}.name`] = `${other.name} is already a city in ${other.area.name}.`;
    city.places.forEach((place, j) => {
      const taken = elsewhere.find((c) => c.places.some((x) => norm(x) === norm(place)));
      const here = placeOwner.get(norm(place));
      if (taken) fields[`stockCities.${i}.places.${j}`] = `${place} is already in ${taken.name} (${taken.area.name}).`;
      else if (here) fields[`stockCities.${i}.places`] = `${place} is also ticked in ${here}. A pickup point can be in one city only.`;
      placeOwner.set(norm(place), city.name);
    });
  });
  if (Object.keys(fields).length) throw ApiError.validation(fields);
  const kept = new Set(cities.map((c) => c.id).filter(Boolean));
  const removed = mine.filter((c) => !kept.has(c.id));
  if (removed.length) {
    const booked = await db.cabHold.groupBy({ by: ["cityId"], where: { cityId: { in: removed.map((c) => c.id) } } });
    if (booked.length) {
      const names = removed.filter((c) => booked.some((b) => b.cityId === c.id)).map((c) => c.name);
      throw ApiError.conflict(`${names.join(", ")} ${names.length > 1 ? "have" : "has"} bookings, so ${names.length > 1 ? "they" : "it"} can't be removed. Change ${names.length > 1 ? "their" : "its"} pickup points instead.`);
    }
  }
}

/** Saves a state's stock cities as listed: changes the kept ones, adds new ones, removes the rest. */
async function saveStockCities(tx: Prisma.TransactionClient, areaId: string, cities: StockCityItem[], stamp: Stamp): Promise<void> {
  const kept = cities.map((c) => c.id).filter((id): id is string => !!id);
  await tx.cabStockCity.deleteMany({ where: { areaId, id: { notIn: kept } } });
  for (const [sortOrder, { id, name, places }] of cities.entries()) {
    if (id) await tx.cabStockCity.update({ where: { id }, data: { name, places, sortOrder, ...stamp } });
    else await tx.cabStockCity.create({ data: { areaId, name, places, sortOrder, ...stamp } });
  }
}

/** Areas have no key of their own: the name stands in. */
const areas: Kind<"areas"> = {
  noun: "service area",
  list: async () =>
    (await getDb().cabServiceArea.findMany({ orderBy: byOrder, include: { stockCities: { orderBy: [{ sortOrder: "asc" }, { name: "asc" }] } } })).map(({ stockCities, ...a }) => ({
      row: { ...a, key: a.name },
      item: { name: a.name, cities: a.cities, stockCities: stockCities.map((c) => ({ id: c.id, name: c.name, places: c.places })), sortOrder: a.sortOrder },
    })),
  label: (a) => `service area ${a.name}`,
  check: async (item, id) => {
    const others = (await getDb().cabServiceArea.findMany({ select: { id: true, name: true, cities: true } })).filter((a) => a.id !== id);
    if (others.some((a) => norm(a.name) === norm(item.name))) throw ApiError.validation({ name: "A service area with this name already exists." });
    const fields: Record<string, string> = {};
    item.cities.forEach((city, i) => {
      const owner = others.find((a) => a.cities.some((c) => norm(c) === norm(city)));
      if (owner) fields[`cities.${i}`] = `${city} is already in ${owner.name}.`;
    });
    if (Object.keys(fields).length) throw ApiError.validation(fields);
    await checkStillCovered([...others, item], "This change");
    // No list sent (an older form or copy of the rules): its cities are left as they are.
    if (Array.isArray(item.stockCities)) await checkStockCities(item.stockCities, id);
  },
  keyFrom: (a) => a.name,
  create: async (_key, { sortOrder, stockCities, ...a }, stamp) => {
    const order = sortOrder ?? nextOrder(await getDb().cabServiceArea.findFirst(lastBy));
    return getDb().$transaction(async (tx) => {
      const area = await tx.cabServiceArea.create({ data: { ...a, sortOrder: order, ...stamp } });
      if (Array.isArray(stockCities)) await saveStockCities(tx, area.id, stockCities, stamp);
      return area;
    });
  },
  // The old cab counts are left as they are (see above).
  update: async (id, version, { sortOrder, stockCities, ...a }, stamp) =>
    getDb().$transaction(async (tx) => {
      const area = await tx.cabServiceArea.update({ where: { id, updatedAt: version }, data: { ...a, sortOrder, ...stamp } });
      if (Array.isArray(stockCities)) await saveStockCities(tx, id, stockCities, stamp);
      return area;
    }),
  remove: async (id) => {
    const booked = await getDb().cabHold.count({ where: { areaId: id } });
    if (booked) throw ApiError.conflict("This area has bookings, so it can't be removed. Change its cities instead.");
    await checkStillCovered(await getDb().cabServiceArea.findMany({ where: { NOT: { id } }, select: { cities: true } }), "Removing this area");
    // Its stock cities (with their cab numbers) go with it.
    await getDb().$transaction([getDb().cabStockCity.deleteMany({ where: { areaId: id } }), getDb().cabServiceArea.delete({ where: { id } })]);
  },
};

const KINDS: { [K in FareKind]: Kind<K> } = { vehicles, routes, transfers, hourly, areas };

// ─── The five kinds ──────────────────────────────────────────────────────────

/** The `[kind]` part of an admin address, or 404. */
export function fareKind(value: string): FareKind {
  if ((FARE_KINDS as readonly string[]).includes(value)) return value as FareKind;
  throw ApiError.notFound("No such fare list.");
}

/** `kind` picks the handlers and the schema together, so the item types always match. */
const handlers = (kind: FareKind) => KINDS[kind] as unknown as Kind<"routes">;

const toAdmin = ({ row, item }: { row: Row; item: unknown }): AdminFare<unknown> => ({
  id: row.id,
  key: row.key,
  item,
  version: row.updatedAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
  updatedBy: row.updatedByName,
});

function parseItem(kind: FareKind, raw: unknown): FareItems["routes"] {
  const parsed = FARE_SCHEMAS[kind].safeParse(raw);
  if (!parsed.success) throw ApiError.validation(issueFields(parsed.error));
  return parsed.data as unknown as FareItems["routes"];
}

async function find(kind: FareKind, id: string) {
  const { noun, list } = handlers(kind);
  requireId(id, noun);
  // These lists are a few dozen rows at most.
  const found = (await list()).find((r) => r.row.id === id);
  if (!found) throw ApiError.notFound(`No ${noun} with this id.`);
  return found;
}

export async function listFares(user: SessionUser, kind: FareKind): Promise<AdminFare<unknown>[]> {
  allow(user, "view");
  return (await handlers(kind).list()).map(toAdmin);
}

export async function getFare(user: SessionUser, kind: FareKind, id: string): Promise<AdminFare<unknown>> {
  allow(user, "view");
  return toAdmin(await find(kind, id));
}

export async function createFare(user: SessionUser, kind: FareKind, raw: unknown): Promise<AdminFare<unknown>> {
  allow(user, "edit");
  const body = createItemSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const k = handlers(kind);
  const item = parseItem(kind, body.data.item);
  await k.check(item, null);
  const key = newKey(k.keyFrom(item), new Set((await k.list()).map((r) => r.row.key)));

  let created;
  try {
    created = await k.create(key, item, { updatedById: user.id, updatedByName: user.name });
  } catch (error) {
    // Someone added the same one a moment ago.
    if (isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) throw ApiError.conflict(`That ${k.noun} already exists.`);
    throw error;
  }
  await recordAudit(user, { action: "cab_fare.create", target: { type: "cab_fare", id: created.id, label: k.label(item) }, changes: itemChanges(null, item) });
  refreshFares();
  return toAdmin(await find(kind, created.id));
}

export async function saveFare(user: SessionUser, kind: FareKind, id: string, raw: unknown): Promise<AdminFare<unknown>> {
  allow(user, "edit");
  const body = saveItemSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const k = handlers(kind);
  const before = await find(kind, id);
  const parsed = parseItem(kind, body.data.item);
  // No position sent = keep the current one.
  const item = { ...parsed, sortOrder: parsed.sortOrder ?? before.item.sortOrder };
  await k.check(item, id);

  try {
    await k.update(id, parseVersion(body.data.version), item, { updatedById: user.id, updatedByName: user.name });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) throw savedByOthers(k.noun);
    if (isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) throw ApiError.conflict(`That ${k.noun} already exists.`);
    throw error;
  }
  const after = await find(kind, id);
  const changes = itemChanges(before.item, after.item);
  if (changes.length) await recordAudit(user, { action: "cab_fare.update", target: { type: "cab_fare", id, label: k.label(after.item) }, changes });
  refreshFares();
  return toAdmin(after);
}

export async function removeFare(user: SessionUser, kind: FareKind, id: string): Promise<void> {
  allow(user, "edit");
  const k = handlers(kind);
  const before = await find(kind, id);
  await k.remove(id, before.item);
  await recordAudit(user, { action: "cab_fare.delete", target: { type: "cab_fare", id, label: k.label(before.item) }, changes: itemChanges(before.item, null) });
  refreshFares();
}

// ─── Booking settings and terms (single records) ────────────────────────────

const RECORDS = {
  settings: { key: CAB_FARE_SETTING_KEYS.booking, label: "the cab booking settings", edit: bookingSettingsEditSchema, stored: bookingSettingsSchema },
  terms: { key: CAB_FARE_SETTING_KEYS.terms, label: "the cab booking terms", edit: termsEditSchema, stored: cabTermsSchema },
} as const;
export type FareRecord = keyof typeof RECORDS;

async function findRecord(name: FareRecord) {
  const row = await getDb().contentSetting.findUnique({ where: { key: RECORDS[name].key } });
  if (!row) throw ApiError.notFound(`"${RECORDS[name].key}" is not in the database yet. Run npm run content:import.`);
  return row;
}

const toRecord = (row: Awaited<ReturnType<typeof findRecord>>): AdminFareRecord<unknown> => ({
  id: row.id,
  key: row.key,
  content: row.content,
  version: row.updatedAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
  updatedBy: row.updatedByName,
});

export async function getFareRecord(user: SessionUser, name: FareRecord): Promise<AdminFareRecord<unknown>> {
  allow(user, "view");
  return toRecord(await findRecord(name));
}

export async function saveFareRecord(user: SessionUser, name: FareRecord, raw: unknown): Promise<AdminFareRecord<unknown>> {
  allow(user, "edit");
  const body = saveRecordSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const { label, edit, stored } = RECORDS[name];
  const checked = edit.safeParse(body.data.content);
  if (!checked.success) throw ApiError.validation(issueFields(checked.error));
  let content = stored.parse(checked.data) as Record<string, unknown>;
  if (name === "settings") {
    await checkSettings(bookingSettingsSchema.parse(content));
    content = await cleanHourlyDestinations(content);
  }
  const before = await findRecord(name);

  let row;
  try {
    row = await getDb().contentSetting.update({
      where: { id: before.id, updatedAt: parseVersion(body.data.version) },
      data: { content: content as Prisma.InputJsonObject, updatedById: user.id, updatedByName: user.name },
    });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) throw savedByOthers(label.replace(/^the /, ""));
    throw error;
  }
  const changes = contentChanges(before.content as Record<string, unknown>, content);
  if (changes.length) await recordAudit(user, { action: "content_setting.update", target: { type: "content_setting", id: row.id, label }, changes });
  refreshFares();
  return toRecord(row);
}

/**
 * Each hourly city's destination ticks (17 Dec 2026), cleaned on every save: only cities still in
 * the list keep theirs (the city's name as listed, matched without regard to case), a destination
 * that no longer exists is dropped, and a city left with none has no entry.
 */
async function cleanHourlyDestinations(content: Record<string, unknown>): Promise<Record<string, unknown>> {
  const settings = bookingSettingsSchema.parse(content);
  const byName = new Map(Object.entries(settings.hourlyDestinations).map(([city, slugs]) => [norm(city), slugs]));
  const cleaned: Record<string, string[]> = {};
  for (const city of settings.hourlyCities) {
    const slugs = await existingDestinations(byName.get(norm(city)) ?? []);
    if (slugs.length) cleaned[city.trim()] = slugs;
  }
  return { ...content, hourlyDestinations: cleaned };
}

async function checkSettings(settings: ReturnType<typeof bookingSettingsSchema.parse>): Promise<void> {
  await checkPickups(Object.fromEntries(settings.hourlyCities.map((city, i) => [`hourlyCities.${i}`, city])));
  // A location that packages are filed under can't be removed.
  const kept = new Set(settings.locations.map((l) => l.id));
  const packages = await getDb().taxiPackage.findMany({ select: { title: true, content: true } });
  const orphaned = packages.flatMap((p) => ((p.content as { locations?: string[] }).locations ?? []).filter((l) => !kept.has(l)).map((l) => `${l} (${p.title})`));
  if (orphaned.length) throw ApiError.validation({ locations: `Still used by packages: ${orphaned.slice(0, 6).join(", ")}.` });
}

// ─── What the screens' pickers offer ────────────────────────────────────────

/** Pickup points in use that no stock city ticks: trips from them show Sold out (warning only). */
export async function pickupsWithoutCity(user: SessionUser): Promise<string[]> {
  allow(user, "view");
  const [pickups, cities] = await Promise.all([pickupsInUse(), getDb().cabStockCity.findMany({ select: { places: true } })]);
  const ticked = new Set(cities.flatMap((c) => c.places.map(norm)));
  const out = new Map<string, string>();
  for (const p of pickups) if (!ticked.has(norm(p.place)) && !out.has(norm(p.place))) out.set(norm(p.place), p.place.trim());
  return [...out.values()].sort((a, b) => a.localeCompare(b));
}

export async function fareFormOptions(user: SessionUser) {
  allow(user, "view");
  const db = getDb();
  const [cabs, pages, record, pickups, stockCities] = await Promise.all([
    db.cabVehicle.findMany({ select: { key: true, name: true, active: true }, orderBy: byOrder }),
    db.cabPage.findMany({ select: { slug: true, title: true, status: true }, orderBy: [{ title: "asc" }, { slug: "asc" }] }),
    db.contentSetting.findUnique({ where: { key: CAB_FARE_SETTING_KEYS.booking }, select: { content: true } }),
    pickupsInUse(),
    db.cabStockCity.findMany({ select: { areaId: true, name: true, places: true, area: { select: { name: true } } }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
  ]);
  const places = new Map<string, string>();
  for (const p of pickups) if (!places.has(norm(p.place))) places.set(norm(p.place), p.place.trim());
  const settings = bookingSettingsSchema.safeParse(record?.content);
  return {
    cabs,
    cabPages: pages.map((p) => ({ value: p.slug, label: `${p.title || p.slug}${p.status === "draft" ? " (draft)" : ""}` })),
    locations: settings.success ? settings.data.locations.map((l) => ({ value: l.id, label: l.name })) : [],
    destinations: await destinationChoices(),
    pickups: [...places.values()].sort((a, b) => a.localeCompare(b)),
    stockCities: stockCities.map((c) => ({ areaId: c.areaId, area: c.area.name, name: c.name, places: c.places })),
  };
}
