import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import {
  bookingSettingsSchema,
  CAB_FARE_SETTING_KEYS,
  cabTermsSchema,
  catalogSchema,
  pagePrefillSchema,
  taxiPackageContentSchema,
  type CabCatalog,
} from "@/content/cab-booking/schema";
import { getContact } from "@/features/settings/server/settings.service";
import { previewOverrides } from "@/features/live-preview/server/preview-override";
import { getDb } from "@/server/db/prisma";
import { norm } from "../rules";
import { boxOfContent } from "../trip-type-box";
import type { LiveStock } from "../stock-pools";
import { makeCabFares, type CabFares } from "./fare-engine";

/**
 * Cab fares, taxi packages and cab stock: what the website reads. Stored in PostgreSQL
 * (the `cab_*` and `taxi_package*` tables, each cab page's `booking_prefill`, and the
 * booking settings and terms in `content_settings`).
 *
 * The read is cached ("use cache", tag `cab-fares`) and refreshes itself every hour,
 * which picks up changes made outside the admin (the import script). Left out of it:
 * hidden cab types, draft packages, and a route, transfer, slab or package with no fare left.
 */

/** Cache tag on every website read of cab fares and taxi packages. */
export const CAB_FARES_TAG = "cab-fares";

/**
 * The catalogue with its maths. The phone and WhatsApp numbers are the site settings'.
 * `live`: each trip's stock and its bookings (read fresh, never cached: liveStock in
 * cab-stock.service.ts), for pages that show "Sold out" / "Only N left" on a date.
 */
export async function getCabFares(live?: LiveStock): Promise<CabFares> {
  const [saved, { booking }] = await Promise.all([readCatalog(), getContact()]);
  const catalog = withPreview(saved);
  return makeCabFares({ ...catalog, settings: { ...catalog.settings, ...booking } }, live);
}

/** Inside the admin's live preview: the unsaved taxi package or cab page search form. Unchanged anywhere else. */
function withPreview(catalog: StoredCatalog): StoredCatalog {
  const { taxiPackage, cabBox } = previewOverrides();
  if (!taxiPackage && !cabBox) return catalog;
  const next = { ...catalog, pagePrefill: { ...catalog.pagePrefill } };
  if (taxiPackage) next.packages = [...catalog.packages.filter((p) => p.slug !== taxiPackage.slug), taxiPackage];
  if (cabBox) {
    delete next.pagePrefill[cabBox.slug];
    const box = pagePrefillSchema.safeParse(cabBox.box);
    if (box.success) next.pagePrefill[cabBox.slug] = box.data;
  }
  return next;
}

/** Slugs of every package the website shows. */
export async function listLivePackageSlugs(): Promise<string[]> {
  return (await readCatalog()).packages.map((p) => p.slug);
}

type StoredCatalog = Omit<CabCatalog, "settings"> & { settings: Omit<CabCatalog["settings"], "phone" | "whatsapp"> };

async function readCatalog(): Promise<StoredCatalog> {
  "use cache";
  cacheLife("hours");
  cacheTag(CAB_FARES_TAG);
  return loadCatalog();
}

/**
 * The catalogue straight from the database, for the booking API: a booking always
 * uses the fares, cabs and stock saved right now, never a cached copy.
 */
export async function getFreshCabFares(): Promise<CabFares> {
  const [catalog, { booking }] = await Promise.all([loadCatalog(), getContact()]);
  return makeCabFares({ ...catalog, settings: { ...catalog.settings, ...booking } });
}

/** The cab type's own (older) charge columns are not read: charges are per city. */
const NO_CHARGES = { extraKm: 0, extraHour: 0, waiting: 0, perExtraDay: 0 };

async function loadCatalog(): Promise<StoredCatalog> {
  const db = getDb();
  const ordered: { sortOrder?: "asc"; key?: "asc" }[] = [{ sortOrder: "asc" }, { key: "asc" }];
  const cab = { select: { key: true } };
  const byCab = { vehicle: { sortOrder: "asc" } } as const;
  // A hidden cab type's fares and prices are left out with it.
  const fares = { where: { vehicle: { active: true } }, include: { vehicle: cab }, orderBy: byCab };

  const [vehicles, routes, transfers, hourly, packages, records, cabPages, cities] = await Promise.all([
    db.cabVehicle.findMany({ where: { active: true }, orderBy: ordered }),
    db.cabRoute.findMany({ include: { fares }, orderBy: ordered }),
    db.cabTransfer.findMany({ include: { fares }, orderBy: ordered }),
    db.cabHourlySlab.findMany({ include: { fares }, orderBy: ordered }),
    db.taxiPackage.findMany({ where: { status: "published" }, include: { prices: fares }, orderBy: [{ sortOrder: "asc" }, { slug: "asc" }] }),
    db.contentSetting.findMany({ where: { key: { in: Object.values(CAB_FARE_SETTING_KEYS) } } }),
    db.cabPage.findMany({ select: { slug: true, bookingPrefill: true, content: true } }),
    db.cabStockCity.findMany({ select: { id: true, name: true, locations: { select: { name: true } }, charges: { select: { extraKm: true, extraHour: true, waiting: true, vehicle: cab } } }, orderBy: { name: "asc" } }),
  ]);

  const record = (key: string) => {
    const row = records.find((r) => r.key === key);
    if (!row) throw new Error(`"${key}" is not in the database. Run npm run content:import.`);
    return row.content;
  };
  const settings = bookingSettingsSchema.parse(record(CAB_FARE_SETTING_KEYS.booking));

  return {
    settings,
    terms: cabTermsSchema.parse(record(CAB_FARE_SETTING_KEYS.terms)),
    vehicles: vehicles.flatMap((v) => {
      const { key: id, sortOrder: order, image, ...rest } = v; // zod drops the other columns
      const parsed = catalogSchema.shape.vehicles.element.safeParse({ ...rest, ...NO_CHARGES, id, order, ...(image ? { image } : {}) });
      if (parsed.success) return [parsed.data];
      console.error(`[cab-fares] Cab type "${id}" fails the check and is hidden.`);
      return [];
    }),
    routes: routes
      .filter((r) => r.fares.length)
      .map((r) => ({
        id: r.key,
        from: r.fromCity,
        to: r.toCity,
        distanceKm: r.distanceKm,
        duration: r.duration,
        destinations: r.destinations,
        roundDays: r.roundDays,
        ...(r.kmPerDay ? { kmPerDay: r.kmPerDay } : {}),
        ...(r.pageSlug ? { page: r.pageSlug } : {}),
        fares: r.fares.map((f) => ({ vehicle: f.vehicle.key, oneWay: f.oneWay, ...(f.round ? { round: f.round } : {}), ...(f.perExtraDay !== null ? { perExtraDay: f.perExtraDay } : {}), ...(r.roundDays.length && f.perDay.length === r.roundDays.length ? { perDay: f.perDay } : {}) })),
      })),
    transfers: transfers
      .map((t) => ({
        id: t.key,
        airport: t.airport,
        area: t.area,
        distanceKm: t.distanceKm,
        duration: t.duration,
        destinations: t.destinations,
        fares: t.fares.filter((f) => f.pickup || f.drop).map((f) => ({ vehicle: f.vehicle.key, ...(f.pickup ? { pickup: f.pickup } : {}), ...(f.drop ? { drop: f.drop } : {}) })),
      }))
      .filter((t) => t.fares.length),
    // A package with no city yet (made before 25 Dec 2026) is left out until one is picked.
    // Destination ticks are the city's, shared by all its packages (26 Dec 2026), as in the admin.
    hourly: hourly.filter((h) => h.fares.length && h.city.trim()).map((h) => ({ id: h.key, city: h.city, destinations: [...new Set(hourly.filter((o) => norm(o.city) === norm(h.city)).flatMap((o) => o.destinations))], hours: h.hours, km: h.km, fares: h.fares.map((f) => ({ vehicle: f.vehicle.key, fare: f.fare })) })),
    packages: packages.flatMap((p) => {
      const parsed = taxiPackageContentSchema.safeParse(p.content);
      if (parsed.success) return [{ slug: p.slug, ...parsed.data, prices: p.prices.map((x) => ({ vehicle: x.vehicle.key, price: x.price })) }];
      console.error(`[cab-fares] Taxi package "${p.slug}" fails the check and is hidden.`);
      return [];
    }),
    cityCharges: cities.map((c) => ({ id: c.id, name: c.name, locations: c.locations, charges: Object.fromEntries(c.charges.map(({ vehicle, ...charges }) => [vehicle.key, charges])) })),
    pagePrefill: Object.fromEntries(
      cabPages.flatMap((p) => {
        const parsed = pagePrefillSchema.safeParse(p.bookingPrefill);
        // None saved: its trip types decide the tab (26 Dec 2026).
        return [[p.slug, parsed.success ? parsed.data : boxOfContent(p.content, p.slug)] as const];
      }),
    ),
  };
}
