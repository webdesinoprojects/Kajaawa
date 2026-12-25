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
import { norm, pairKey } from "../rules";
import { allow, cabIds, checkCabs, checkPickups, itemChanges, newKey, parseVersion, refreshFares, requireId, savedByOthers } from "./cab-fares-admin.shared";

/**
 * Admin changes to cab types, route / airport / hourly fares, the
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
        roundDays: r.roundDays,
        fares: r.fares.map((f) => ({ vehicle: keyOf.get(f.vehicleId)!, oneWay: f.oneWay, round: f.round, perExtraDay: f.perExtraDay, perDay: f.perDay })),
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
      item: { city: h.city, destinations: h.destinations, hours: h.hours, km: h.km, fares: h.fares.map((f) => ({ vehicle: keyOf.get(f.vehicleId)!, fare: f.fare })), sortOrder: h.sortOrder },
    }));
  },
  label: (h) => `hourly package ${h.city ? `${h.city} ` : ""}${h.hours} hrs ${h.km} km`,
  check: async (item, id) => {
    // The same hours and km may be in many cities, once in each.
    const alike = await getDb().cabHourlySlab.findMany({ where: { hours: item.hours, km: item.km, ...(id ? { NOT: { id } } : {}) }, select: { city: true } });
    if (alike.some((h) => norm(h.city) === norm(item.city))) throw ApiError.validation({ km: `${item.city} already has a ${item.hours} hrs ${item.km} km package.` });
    checkCabs(item.fares, (await cabIds()).idOf, "fares");
    await checkPickups({ city: item.city });
  },
  keyFrom: (h) => `${h.city} ${h.hours}h ${h.km}km`,
  create: async (key, { fares, sortOrder, ...h }, stamp) => {
    const { idOf } = await cabIds();
    return getDb().cabHourlySlab.create({
      data: { key, ...h, destinations: await existingDestinations(h.destinations), sortOrder: sortOrder ?? nextOrder(await getDb().cabHourlySlab.findFirst(lastBy)), ...stamp, fares: { create: rows(fares, idOf) } },
    });
  },
  update: async (id, version, { fares, sortOrder, ...h }, stamp) => {
    const { idOf } = await cabIds();
    return getDb().cabHourlySlab.update({ where: { id, updatedAt: version }, data: { ...h, destinations: await existingDestinations(h.destinations), sortOrder, ...stamp, fares: { deleteMany: {}, create: rows(fares, idOf) } } });
  },
  remove: async (id) => {
    await getDb().cabHourlySlab.delete({ where: { id } });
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
  const content = stored.parse(checked.data) as Record<string, unknown>;
  if (name === "settings") await checkSettings(bookingSettingsSchema.parse(content));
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

async function checkSettings(settings: ReturnType<typeof bookingSettingsSchema.parse>): Promise<void> {
  // A location that packages are filed under can't be removed.
  const kept = new Set(settings.locations.map((l) => l.id));
  const packages = await getDb().taxiPackage.findMany({ select: { title: true, content: true } });
  const orphaned = packages.flatMap((p) => ((p.content as { locations?: string[] }).locations ?? []).filter((l) => !kept.has(l)).map((l) => `${l} (${p.title})`));
  if (orphaned.length) throw ApiError.validation({ locations: `Still used by packages: ${orphaned.slice(0, 6).join(", ")}.` });
}

// ─── What the screens' pickers offer ────────────────────────────────────────

export async function fareFormOptions(user: SessionUser) {
  allow(user, "view");
  const db = getDb();
  const [cabs, pages, record, cities] = await Promise.all([
    db.cabVehicle.findMany({ select: { key: true, name: true, active: true }, orderBy: byOrder }),
    db.cabPage.findMany({ select: { slug: true, title: true, status: true }, orderBy: [{ title: "asc" }, { slug: "asc" }] }),
    db.contentSetting.findUnique({ where: { key: CAB_FARE_SETTING_KEYS.booking }, select: { content: true } }),
    db.cabStockCity.findMany({ select: { name: true }, orderBy: { name: "asc" } }),
  ]);
  const settings = bookingSettingsSchema.safeParse(record?.content);
  return {
    cabs,
    cabPages: pages.map((p) => ({ value: p.slug, label: `${p.title || p.slug}${p.status === "draft" ? " (draft)" : ""}` })),
    locations: settings.success ? settings.data.locations.map((l) => ({ value: l.id, label: l.name })) : [],
    destinations: await destinationChoices(),
    /** Cab inventory's cities, A–Z. */
    cities: cities.map((c) => c.name),
  };
}
