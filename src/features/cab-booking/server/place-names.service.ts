import "server-only";

/**
 * The names of places cabs go to and from (client request, 26 Dec 2026): Cab inventory's cities and
 * the locations under them. Routes, airport transfers, hourly and taxi packages and the pages' Cabs
 * search forms pick from these and store the name; a rename here changes it in all of them at once.
 */
import { taxiPageBox } from "@/content/cab-booking/taxi-pages";
import { CAB_PAGES_TAG } from "@/features/cabs/server/cab-pages.service";
import { PAGES_TAG } from "@/features/pages/server/pages.service";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/server/db/prisma";
import { revalidateTag } from "next/cache";
import type { BoxPlaces, PlaceOptions } from "../cab-inventory.types";
import { norm, pairKey } from "../rules";
import { placeId } from "../search";
import { refreshFares } from "./cab-fares-admin.shared";
import { getFreshCabFares } from "./cab-fares.service";

/** What the pickers offer: every city and location; only the airports; only the cities. A–Z. */
export async function placeOptions(): Promise<PlaceOptions> {
  const rows = await getDb().cabStockCity.findMany({ select: { name: true, locations: { select: { name: true, airport: true }, orderBy: { name: "asc" } } }, orderBy: { name: "asc" } });
  const option = (city: string, name: string) => ({ value: name, label: `${name} · ${city}` });
  return {
    places: rows.flatMap((c) => [{ value: c.name, label: c.name }, ...c.locations.map((l) => option(c.name, l.name))]),
    airports: rows.flatMap((c) => c.locations.filter((l) => l.airport).map((l) => option(c.name, l.name))),
    cities: rows.map((c) => ({ value: c.name, label: c.name })),
  };
}

/** The same for a page's search form, with the trips that have a fare (to warn about one that hasn't). */
export async function boxPlaces(): Promise<BoxPlaces> {
  const [options, { catalog }] = await Promise.all([placeOptions(), getFreshCabFares()]);
  return {
    ...options,
    fares: {
      routes: catalog.routes.map((r) => [r.from, r.to]),
      pickups: catalog.transfers.filter((t) => t.fares.some((f) => f.pickup)).map((t) => [t.airport, t.area]),
      drops: catalog.transfers.filter((t) => t.fares.some((f) => f.drop)).map((t) => [t.area, t.airport]),
      hourly: [...new Set(catalog.hourly.map((h) => h.city))],
    },
  };
}

type Box = { from?: string; to?: string; city?: string; loc?: string } & Record<string, unknown>;
const BOX_FIELDS = ["from", "to", "city"] as const;
const asBox = (v: unknown): Box | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Box) : null);

/** Everything that stores a place's name. */
async function holders() {
  const db = getDb();
  const [routes, transfers, hourly, packages, cabPages, pages] = await Promise.all([
    db.cabRoute.findMany({ select: { id: true, fromCity: true, toCity: true, updatedAt: true } }),
    db.cabTransfer.findMany({ select: { id: true, airport: true, area: true, updatedAt: true } }),
    db.cabHourlySlab.findMany({ select: { id: true, city: true, updatedAt: true } }),
    db.taxiPackage.findMany({ select: { id: true, title: true, content: true, updatedAt: true } }),
    db.cabPage.findMany({ select: { id: true, title: true, bookingPrefill: true, updatedAt: true } }),
    db.page.findMany({ where: { layout: "taxi" }, select: { id: true, path: true, title: true, content: true, updatedAt: true } }),
  ]);
  return {
    routes,
    transfers,
    hourly,
    packages: packages.map((p) => ({ ...p, start: String((p.content as { start?: unknown }).start ?? "") })),
    cabPages: cabPages.map((p) => ({ ...p, box: asBox(p.bookingPrefill) })),
    // A taxi page never saved with a search form of its own opens on the fixed one (taxi-pages.ts).
    pages: pages.map((p) => ({ ...p, box: asBox((p.content as { bookingBox?: unknown }).bookingBox) ?? asBox(taxiPageBox(p.path)) })),
  };
}

export type PlaceUse = { place: string; usedBy: string; asAirport?: boolean };

/** Every place in use, as a pickup or a drop, with what uses it. */
export async function placesInUse(): Promise<PlaceUse[]> {
  const h = await holders();
  const ofBox = (box: Box | null, usedBy: string) => BOX_FIELDS.flatMap((f) => (box?.[f] ? [{ place: box[f], usedBy }] : []));
  return [
    ...h.routes.flatMap((r) => [r.fromCity, r.toCity].map((place) => ({ place, usedBy: `route ${r.fromCity} → ${r.toCity}` }))),
    ...h.transfers.flatMap((t) => [t.airport, t.area].map((place, i) => ({ place, usedBy: `airport transfer ${t.airport} ⇄ ${t.area}`, asAirport: i === 0 }))),
    ...h.hourly.filter((x) => x.city).map((x) => ({ place: x.city, usedBy: `hourly packages of ${x.city}` })),
    ...h.packages.filter((p) => p.start).map((p) => ({ place: p.start, usedBy: `taxi package ${p.title}` })),
    ...h.cabPages.flatMap((p) => ofBox(p.box, `cab page ${p.title}`)),
    ...h.pages.flatMap((p) => ofBox(p.box, `page ${p.title}`)),
  ];
}

const count = (n: number, one: string, many = `${one}s`) => (n ? [`${n} ${n === 1 ? one : many}`] : []);

/**
 * The writes that change a place's name everywhere it is stored, to run in one transaction with the
 * rename itself, and what they touch ("1 route, 1 page"). Each only applies to the version read here,
 * so a save made in between stops the whole rename (P2025) instead of being overwritten. They move
 * each record's version on, so a form left open with the old name can't save it back.
 */
export async function renameWrites(from: string, to: string, stamp: { updatedById: string; updatedByName: string }): Promise<{ writes: Prisma.PrismaPromise<unknown>[]; touched: string }> {
  const db = getDb();
  const h = await holders();
  const old = norm(from);
  const swap = (name: string) => (norm(name) === old ? to : name);
  const hit = (...names: string[]) => names.some((n) => norm(n) === old);
  const boxHit = (box: Box | null): box is Box => Boolean(box) && (BOX_FIELDS.some((f) => box![f] && norm(box![f]) === old) || box!.loc === placeId(from));
  // A sightseeing form opens on a pickup city by its id ("shillong").
  const swapBox = (box: Box): Box => ({ ...box, ...Object.fromEntries(BOX_FIELDS.flatMap((f) => (box[f] ? [[f, swap(box[f])]] : []))), ...(box.loc === placeId(from) ? { loc: placeId(to) } : {}) });
  const at = (r: { id: string; updatedAt: Date }) => ({ id: r.id, updatedAt: r.updatedAt });

  const routes = h.routes.filter((r) => hit(r.fromCity, r.toCity));
  const transfers = h.transfers.filter((t) => hit(t.airport, t.area));
  const hourly = h.hourly.filter((x) => hit(x.city));
  const packages = h.packages.filter((p) => hit(p.start));
  const cabPages = h.cabPages.filter((p) => boxHit(p.box));
  const pages = h.pages.filter((p) => boxHit(p.box));
  return {
    writes: [
      ...routes.map((r) => {
        const [fromCity, toCity] = [swap(r.fromCity), swap(r.toCity)];
        return db.cabRoute.update({ where: at(r), data: { fromCity, toCity, pairKey: pairKey(fromCity, toCity), ...stamp } });
      }),
      ...transfers.map((t) => {
        const [airport, area] = [swap(t.airport), swap(t.area)];
        return db.cabTransfer.update({ where: at(t), data: { airport, area, pairKey: pairKey(airport, area), ...stamp } });
      }),
      ...hourly.map((x) => db.cabHourlySlab.update({ where: at(x), data: { city: to, ...stamp } })),
      ...packages.map((p) => db.taxiPackage.update({ where: at(p), data: { content: { ...(p.content as object), start: to } as Prisma.InputJsonObject, ...stamp } })),
      ...cabPages.map((p) => db.cabPage.update({ where: at(p), data: { bookingPrefill: swapBox(p.box!) as Prisma.InputJsonObject, ...stamp } })),
      ...pages.map((p) => db.page.update({ where: at(p), data: { content: { ...(p.content as object), bookingBox: swapBox(p.box!) } as Prisma.InputJsonObject, ...stamp } })),
    ],
    touched: [
      ...count(routes.length, "route"),
      ...count(transfers.length, "airport fare"),
      ...count(hourly.length, "hourly package"),
      ...count(packages.length, "taxi package"),
      ...count(cabPages.length + pages.length, "page"),
    ].join(", "),
  };
}

/** After a place is added, renamed or removed: the website's saved copies of the fares and pages go. */
export function refreshPlaces(): void {
  refreshFares();
  revalidateTag(CAB_PAGES_TAG, { expire: 0 });
  revalidateTag(PAGES_TAG, { expire: 0 });
}
