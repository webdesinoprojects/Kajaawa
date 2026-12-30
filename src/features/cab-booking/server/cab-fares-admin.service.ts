import { destinationChoices, existingDestinations } from "@/features/destinations/server/where-it-shows";
import "server-only";
import { isDeepStrictEqual } from "node:util";
import { bookingSettingsSchema, CAB_FARE_SETTING_KEYS, cabTermsSchema } from "@/content/cab-booking/schema";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { AuditChange } from "@/features/audit/audit.types";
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
import { TERM_PARTS, type CabTerms } from "../cab-terms";
import { withSameDay } from "../round-days";
import { norm, pairKey } from "../rules";
import { placeOptions } from "./place-names.service";
import { allow, allowChange, cabIds, checkCabs, checkPickups, checkPlaces, itemChanges, newKey, parseVersion, refreshFares, requireId, savedByOthers } from "./cab-fares-admin.shared";

/**
 * Admin changes to cab types, route / airport / hourly fares, the
 * booking settings and the terms. Needs cab_fares:view to read, cab_fares:edit to
 * change (cab_fares:edit_own: add, and change what they added; not the settings or terms). Every change is recorded in the history and shows on the website at once.
 */

type Row = { id: string; key: string; updatedAt: Date; updatedByName: string | null; createdById: string | null };
/** `createdById` only when adding: a save keeps who added it. */
type Stamp = { createdById?: string | null; updatedById: string; updatedByName: string };

/** How one kind is read, checked and written. */
type Kind<K extends FareKind> = {
  /** "route", for messages. */
  noun: string;
  /** `also`: other ids that open the same record. */
  list: () => Promise<{ row: Row; also?: string[]; item: FareItems[K] }[]>;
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
    getDb().cabVehicle.create({ data: { key, ...v, extraKm: 0, extraHour: 0, waiting: 0, perExtraDay: 0, sortOrder: sortOrder ?? nextOrder(await getDb().cabVehicle.findFirst(lastBy)), ...stamp } }),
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
    // Its Cab inventory numbers and charges (and the old counts) mean nothing without fares: they go with it.
    await db.$transaction([db.cabCityStock.deleteMany({ where }), db.cabCityStockChange.deleteMany({ where }), db.cabStock.deleteMany({ where }), db.cabAreaStock.deleteMany({ where }), db.cabVehicle.delete({ where: { id } })]);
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
        roundDays: withSameDay(r.roundDays, []).starts,
        kmPerDay: r.kmPerDay,
        fares: r.fares.map((f) => ({ vehicle: keyOf.get(f.vehicleId)!, oneWay: f.oneWay, round: f.round, perExtraDay: f.perExtraDay, perDay: withSameDay(r.roundDays, f.perDay).perDay })),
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
    await checkPlaces({ from: item.from, to: item.to });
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
    await checkPlaces({ airport: item.airport, area: item.area }, "airport");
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

/**
 * One entry per city holding all its packages (client request, 26 Dec 2026). Each package is still
 * its own `cab_hourly_slabs` row, so nothing changes for the website. The entry's id is its oldest
 * row's, which every save keeps. A package with no city yet is an entry of its own.
 */
async function hourlyEntries() {
  const slabs = await getDb().cabHourlySlab.findMany({ include: faresByCab, orderBy: byOrder });
  const groups = new Map<string, typeof slabs>();
  for (const h of slabs) {
    const group = norm(h.city) || h.id;
    groups.set(group, [...(groups.get(group) ?? []), h]);
  }
  return [...groups.values()].map((all) => ({
    // uuid v7: the smallest id is the oldest row.
    row: all.reduce((a, b) => (b.id < a.id ? b : a)),
    packages: all.toSorted((a, b) => a.hours - b.hours || a.km - b.km),
  }));
}

async function hourlyEntry(id: string) {
  const entry = (await hourlyEntries()).find((e) => e.row.id === id);
  if (!entry) throw ApiError.notFound("No hourly packages with this id.");
  return entry;
}

/** The rows to store for a city's packages, each with its short name: the one it had, or a new one. */
async function hourlyRows({ city, destinations, packages }: FareItems["hourly"], sortOrder: number, stamp: Stamp, own: readonly string[]) {
  const { idOf } = await cabIds();
  const shared = { city, destinations: await existingDestinations(destinations), sortOrder, ...stamp };
  const kept = new Set(packages.flatMap((p) => (p.key && own.includes(p.key) ? [p.key] : [])));
  // A removed package's name is free again, so removing and re-adding one keeps its links working.
  const freed = new Set(own.filter((key) => !kept.has(key)));
  const taken = new Set((await getDb().cabHourlySlab.findMany({ select: { key: true } })).map((h) => h.key).filter((key) => !freed.has(key)));
  return packages.map(({ key: had, hours, km, fares }) => {
    const key = had && kept.delete(had) ? had : newKey(`${city} ${hours}h ${km}km`, taken);
    taken.add(key);
    return { key, ...shared, hours, km, fares: { create: rows(fares, idOf) } };
  });
}

const hourly: Kind<"hourly"> = {
  noun: "city's hourly packages",
  list: async () => {
    const { keyOf } = await cabIds();
    return (await hourlyEntries()).map(({ row, packages }) => ({
      row,
      also: packages.map((h) => h.id),
      item: {
        city: row.city,
        // Packages saved one by one before may have had different ticks: all of them are kept.
        destinations: [...new Set(packages.flatMap((h) => h.destinations))],
        packages: packages.map((h) => ({ key: h.key, hours: h.hours, km: h.km, fares: h.fares.map((f) => ({ vehicle: keyOf.get(f.vehicleId)!, fare: f.fare })) })),
        sortOrder: Math.min(...packages.map((h) => h.sortOrder)),
      },
    }));
  },
  label: (h) => `hourly packages ${h.city || "(no city)"}`,
  check: async (item, id) => {
    if ((await hourlyEntries()).some((e) => e.row.id !== id && norm(e.row.city) === norm(item.city))) {
      throw ApiError.validation({ city: `${item.city} already has hourly packages. Open ${item.city} in the Hourly list and add this package there.` });
    }
    const { idOf } = await cabIds();
    item.packages.forEach((p, i) => checkCabs(p.fares, idOf, `packages.${i}.fares`));
    await checkPickups({ city: item.city });
  },
  keyFrom: (h) => h.city,
  // Each package gets its own short name (hourlyRows), so the one made for the entry isn't used.
  create: async (_key, item, stamp) => {
    const db = getDb();
    const data = await hourlyRows(item, item.sortOrder ?? nextOrder(await db.cabHourlySlab.findFirst(lastBy)), stamp, []);
    const made = await db.$transaction(data.map((d) => db.cabHourlySlab.create({ data: d })));
    return { id: made[0]!.id };
  },
  update: async (id, version, item, stamp) => {
    const { row, packages } = await hourlyEntry(id);
    const [first, ...others] = await hourlyRows(item, item.sortOrder ?? row.sortOrder, stamp, packages.map((h) => h.key));
    const { fares, ...data } = first!;
    const db = getDb();
    // The oldest row always stays (its id is the entry's address) and carries the first package. It is
    // written on every save, so its `updatedAt` is the whole city's version: a stale save undoes all of this.
    await db.$transaction([
      db.cabHourlySlab.deleteMany({ where: { id: { in: packages.map((h) => h.id).filter((other) => other !== id) } } }),
      db.cabHourlySlab.update({ where: { id, updatedAt: version }, data: { ...data, fares: { deleteMany: {}, ...fares } } }),
      ...others.map((d) => db.cabHourlySlab.create({ data: { ...d, createdById: row.createdById } })),
    ]);
  },
  remove: async (id) => {
    const { packages } = await hourlyEntry(id);
    await getDb().cabHourlySlab.deleteMany({ where: { id: { in: packages.map((h) => h.id) } } });
  },
};

const KINDS: { [K in FareKind]: Kind<K> } = { vehicles, routes, transfers, hourly };

// ─── The four kinds ──────────────────────────────────────────────────────────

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
  createdById: row.createdById,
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
  const found = (await list()).find((r) => r.row.id === id || r.also?.includes(id));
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
  allow(user, "edit_own");
  const body = createItemSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const k = handlers(kind);
  const item = parseItem(kind, body.data.item);
  await k.check(item, null);
  const key = newKey(k.keyFrom(item), new Set((await k.list()).map((r) => r.row.key)));

  let created;
  try {
    created = await k.create(key, item, { createdById: user.id, updatedById: user.id, updatedByName: user.name });
  } catch (error) {
    // Someone added the same one a moment ago.
    if (isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) throw ApiError.conflict(`That ${k.noun} already exists.`);
    throw error;
  }
  await recordAudit(user, { action: "cab_fare.create", target: { type: "cab_fare", id: created.id, label: k.label(item) }, changes: itemChanges(null, item) });
  refreshFares();
  return toAdmin(await find(kind, created.id));
}

export async function saveFare(user: SessionUser, kind: FareKind, askedId: string, raw: unknown): Promise<AdminFare<unknown>> {
  allow(user, "edit_own");
  const body = saveItemSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const k = handlers(kind);
  const before = await find(kind, askedId);
  allowChange(user, before.row);
  const id = before.row.id;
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

export async function removeFare(user: SessionUser, kind: FareKind, askedId: string): Promise<void> {
  allow(user, "edit_own");
  const k = handlers(kind);
  const before = await find(kind, askedId);
  allowChange(user, before.row);
  const id = before.row.id;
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

/**
 * The drop address note is edited with the terms (client request, 26 Dec 2026) but stays stored
 * in the booking settings, where the website reads it.
 */
type DropNote = Pick<ReturnType<typeof bookingSettingsSchema.parse>, "dropNote">;
const noteOf = (content: unknown): DropNote => ({ dropNote: ((content ?? {}) as Partial<DropNote>).dropNote ?? "" });

/** The cities the Terms screen offers: Cab inventory's, A–Z. */
export async function termsCities(user: SessionUser): Promise<{ id: string; name: string }[]> {
  allow(user, "view");
  return cityNames();
}
const cityNames = () => getDb().cabStockCity.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } });

/** The cities' own terms without empty ones and those of a removed city. */
function tidyCityTerms(cities: CabTerms["cities"] | undefined, known: readonly { id: string }[]): CabTerms["cities"] {
  return Object.fromEntries(
    Object.entries(cities ?? {}).flatMap(([id, { sections, ...rest }]) => {
      if (!known.some((c) => c.id === id)) return [];
      const own = { ...rest, ...(sections && Object.keys(sections).length ? { sections } : {}) };
      return Object.keys(own).length ? [[id, own]] : [];
    }),
  );
}

/** For the history: one line per part a city got, lost or changed ("Shillong: Notices"). */
function cityTermsChanges(before: CabTerms["cities"], after: CabTerms["cities"], known: readonly { id: string; name: string }[]): AuditChange[] {
  const part = (terms: CabTerms["cities"], id: string, path: readonly string[]) => path.reduce<unknown>((v, k) => (v as Record<string, unknown> | undefined)?.[k], terms[id]);
  return known.flatMap(({ id, name }) =>
    TERM_PARTS.flatMap(({ path, label }): AuditChange[] => {
      const [b, a] = [part(before, id, path), part(after, id, path)];
      if (isDeepStrictEqual(b, a)) return [];
      return [{ field: `${name}: ${label}`, before: b === undefined ? "same as All cities" : null, after: a === undefined ? "same as All cities" : b === undefined ? "own text" : "edited" }];
    }),
  );
}

/** A record as its screen edits it: the terms with the drop address note, the settings without it. */
async function forScreen(name: FareRecord, row: Awaited<ReturnType<typeof findRecord>>): Promise<AdminFareRecord<unknown>> {
  const record = toRecord(row);
  const content = { ...(row.content as Record<string, unknown>) };
  if (name === "terms") {
    const [settings, known] = await Promise.all([findRecord("settings"), cityNames()]);
    return { ...record, content: { ...content, ...noteOf(settings.content), cities: tidyCityTerms(content.cities as CabTerms["cities"] | undefined, known) } };
  }
  delete content.locations; // The old package locations, until the next save drops them.
  delete content.dropNote;
  return { ...record, content };
}

export async function getFareRecord(user: SessionUser, name: FareRecord): Promise<AdminFareRecord<unknown>> {
  allow(user, "view");
  return forScreen(name, await findRecord(name));
}

export async function saveFareRecord(user: SessionUser, name: FareRecord, raw: unknown): Promise<AdminFareRecord<unknown>> {
  allow(user, "edit");
  const body = saveRecordSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const { label, edit, stored } = RECORDS[name];
  const checked = edit.safeParse(body.data.content);
  if (!checked.success) throw ApiError.validation(issueFields(checked.error));
  const [before, settings] = await Promise.all([findRecord(name), findRecord("settings")]);
  const oldNote = noteOf(settings.content);
  const content = stored.parse(name === "settings" ? { ...checked.data, ...oldNote } : checked.data) as Record<string, unknown>;
  const changes: AuditChange[] = [];
  if (name === "terms") {
    const known = await cityNames();
    const was = before.content as Record<string, unknown>;
    content.cities = tidyCityTerms(content.cities as CabTerms["cities"], known);
    changes.push(...cityTermsChanges((was.cities ?? {}) as CabTerms["cities"], content.cities as CabTerms["cities"], known));
  }
  const newNote = name === "terms" ? noteOf(checked.data) : oldNote;
  const noteChanges = contentChanges(oldNote, newNote);

  const db = getDb();
  const by = { updatedById: user.id, updatedByName: user.name };
  let row;
  try {
    [row] = await db.$transaction([
      db.contentSetting.update({ where: { id: before.id, updatedAt: parseVersion(body.data.version) }, data: { content: content as Prisma.InputJsonObject, ...by } }),
      ...(noteChanges.length
        ? [db.contentSetting.update({ where: { id: settings.id, updatedAt: settings.updatedAt }, data: { content: { ...(settings.content as object), ...newNote } as Prisma.InputJsonObject, ...by } })]
        : []),
    ]);
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) throw savedByOthers(label.replace(/^the /, ""));
    throw error;
  }
  changes.unshift(...contentChanges(before.content as Record<string, unknown>, content).filter((c) => c.field !== "cities"), ...noteChanges);
  if (changes.length) await recordAudit(user, { action: "content_setting.update", target: { type: "content_setting", id: row!.id, label }, changes });
  refreshFares();
  return forScreen(name, row!);
}

// ─── What the screens' pickers offer ────────────────────────────────────────

export async function fareFormOptions(user: SessionUser) {
  allow(user, "view");
  const db = getDb();
  const [cabs, pages, places] = await Promise.all([
    db.cabVehicle.findMany({ select: { key: true, name: true, active: true }, orderBy: byOrder }),
    db.cabPage.findMany({ select: { slug: true, title: true, status: true }, orderBy: [{ title: "asc" }, { slug: "asc" }] }),
    placeOptions(),
  ]);
  return {
    cabs,
    cabPages: pages.map((p) => ({ value: p.slug, label: `${p.title || p.slug}${p.status === "draft" ? " (draft)" : ""}` })),
    destinations: await destinationChoices(),
    /** Cab inventory's cities, A–Z. */
    cities: places.cities.map((c) => c.value),
    places: places.places,
    airports: places.airports,
  };
}
