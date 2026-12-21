import "server-only";
import { bookingSettingsSchema, CAB_FARE_SETTING_KEYS } from "@/content/cab-booking/schema";
import type { AuditChange } from "@/features/audit/audit.types";
import { diffFields } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { hasPermission } from "@/server/auth/permissions";
import { isUuid } from "@/server/db/ids";
import { getDb } from "@/server/db/prisma";
import { ApiError } from "@/server/utils/api-error";
import { revalidateTag } from "next/cache";
import { areaOfPlace } from "../rules";
import { CAB_FARES_TAG } from "./cab-fares.service";

/** Helpers the fare and taxi package admin services share. */

export function allow(user: SessionUser, access: "view" | "edit"): void {
  if (!hasPermission(user, `cab_fares:${access}`)) throw ApiError.forbidden();
}

/** After any change: the website's cached fares and packages are dropped at once. */
export function refreshFares(): void {
  revalidateTag(CAB_FARES_TAG, { expire: 0 });
}

export function parseVersion(value: string): Date {
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) throw ApiError.badRequest("Missing version. Reload the page and try again.");
  return at;
}

export const savedByOthers = (what: string) => ApiError.conflict(`Someone else saved this ${what} after you opened it. Reload to get their version, then make your change again.`);

export function requireId(id: string, what: string): string {
  if (!isUuid(id)) throw ApiError.notFound(`No ${what} with this id.`);
  return id;
}

/** Cab types by key and by id (hidden ones too: their fares stay editable). */
export async function cabIds() {
  const cabs = await getDb().cabVehicle.findMany({ select: { id: true, key: true, active: true } });
  return {
    idOf: new Map(cabs.map((c) => [c.key, c.id])),
    keyOf: new Map(cabs.map((c) => [c.id, c.key])),
    active: new Set(cabs.filter((c) => c.active).map((c) => c.key)),
  };
}

/** Throws if a fare names a cab type that doesn't exist. */
export function checkCabs(rows: { vehicle: string }[], idOf: Map<string, string>, field: string): void {
  const fields: Record<string, string> = {};
  rows.forEach((r, i) => {
    if (!idOf.has(r.vehicle)) fields[`${field}.${i}.vehicle`] = `No cab type "${r.vehicle}".`;
  });
  if (Object.keys(fields).length) throw ApiError.validation(fields);
}

/** Every place a cab picks up from must be in a service area, so its stock is limited. */
export async function checkPickups(places: Record<string, string>): Promise<void> {
  const areas = await getDb().cabServiceArea.findMany({ select: { cities: true } });
  const fields: Record<string, string> = {};
  for (const [field, place] of Object.entries(places)) {
    if (!areaOfPlace(areas, place)) fields[field] = `${place} is in no service area. Add it to one first (Cab fares → Service areas).`;
  }
  if (Object.keys(fields).length) throw ApiError.validation(fields);
}

/** Every pickup place in use today, with what uses it. */
export async function pickupsInUse(): Promise<{ place: string; usedBy: string }[]> {
  const db = getDb();
  const [routes, transfers, packages, record] = await Promise.all([
    db.cabRoute.findMany({ select: { fromCity: true, toCity: true } }),
    db.cabTransfer.findMany({ select: { airport: true, area: true } }),
    db.taxiPackage.findMany({ select: { title: true, content: true } }),
    db.contentSetting.findUnique({ where: { key: CAB_FARE_SETTING_KEYS.booking }, select: { content: true } }),
  ]);
  const settings = bookingSettingsSchema.safeParse(record?.content);
  return [
    ...routes.map((r) => ({ place: r.fromCity, usedBy: `route ${r.fromCity} → ${r.toCity}` })),
    ...transfers.flatMap((t) => [t.airport, t.area].map((place) => ({ place, usedBy: `airport transfer ${t.airport} ⇄ ${t.area}` }))),
    ...packages.flatMap((p) => {
      const start = (p.content as { start?: unknown }).start;
      return typeof start === "string" ? [{ place: start, usedBy: `taxi package ${p.title}` }] : [];
    }),
    ...(settings.success ? settings.data.hourlyCities.map((place) => ({ place, usedBy: "hourly rentals" })) : []),
  ];
}

/**
 * An item as flat "field → value" text for the history, so a changed fare reads
 * "sedan one way: 2500 → 2600" and not just "fares: edited".
 */
export function flat(item: object): Record<string, string> {
  const out: Record<string, string> = {};
  const put = (field: string, v: unknown) => {
    if (v === undefined || v === null || v === "") return;
    if (field !== "active" && typeof v === "boolean") out[field] = v ? "yes" : "no";
    else if (typeof v !== "object") out[field] = String(v);
    else if (Array.isArray(v) && v.every((x) => typeof x === "string")) out[field] = v.join(", ");
    else if (Array.isArray(v) && v.every((x) => x && typeof x === "object" && "vehicle" in x)) {
      for (const { vehicle, ...values } of v as ({ vehicle: string } & Record<string, unknown>)[]) {
        for (const [name, value] of Object.entries(values)) put(`${vehicle} ${words(name)}`, value);
      }
    } else if (Array.isArray(v) && v.every((x) => x && typeof x === "object" && "places" in x)) {
      // A state's stock cities: "city Guwahati: Guwahati, Guwahati Airport".
      for (const { name, places } of v as { name: string; places: string[] }[]) out[`city ${name}`] = places.join(", ") || "(no pickup points)";
    } else out[field] = JSON.stringify(v);
  };
  for (const [field, v] of Object.entries(item)) put(field, v);
  return out;
}
const words = (name: string) => name.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`);

export function itemChanges(before: object | null, after: object | null): AuditChange[] {
  const b = before ? flat(before) : {};
  const a = after ? flat(after) : {};
  return diffFields(b, a, [...new Set([...Object.keys(b), ...Object.keys(a)])]);
}

/** A short fixed name from words, unique among `taken`: "Dzire / Similar" → "dzire-similar". */
export function newKey(from: string, taken: Set<string>): string {
  const base = from.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "item";
  let key = base;
  for (let n = 2; taken.has(key); n++) key = `${base}-${n}`;
  return key;
}
