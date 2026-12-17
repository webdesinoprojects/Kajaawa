/**
 * One-off pre-tick of "Where this shows" for cabs (client decisions, 17 Dec 2026). Since then every
 * cab page, outstation route, airport transfer, taxi package and hourly-rental city ticks the
 * destinations it shows on, and a cab page ticks its trip types; before, a destination's `places`
 * picked them by where their trip starts or ends. To keep the websites as they were, this ticks
 * what the old matching gave, once:
 * - a destination is ticked on a cab page when the page's trip (its route's pickup and drop, or its
 *   airport / city setting) touches one of the destination's places; on a route when its pickup or
 *   drop does; on an airport transfer when its airport or area does; on a package when one of its
 *   locations does; on an hourly city when the city itself is one of the places;
 * - a cab page gets one trip type, the one it had: its own `cabType`, else worked out from Cab fares
 *   (a route is outstation, an airport or hourly page is airport or hourly) when that is in the
 *   Trip types list.
 * Names match without regard to case. Ticks already there stay; only missing ones are added, and a
 * cab page that already has trip types keeps them, so running it again changes nothing.
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-cab-destinations.ts --dry-run
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-cab-destinations.ts
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-cab-destinations.ts --files
 *
 * Without `--files` it changes this database (drafts too), keeping each record's "last saved";
 * then restart `npm run dev`. With `--files` it changes the repo's files instead (the cab pages in
 * src/content/cabs, src/content/cab-booking/data.json), which a fresh database is filled from; the
 * places come from src/content/destinations/data. It prints every record it ticked and every cab
 * page or price row that got nothing.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

type Json = Record<string, unknown>;
type Prefill = { tab?: string; from?: string; to?: string; city?: string } | null | undefined;

type Source = {
  destinations: { slug: string; places: string[] }[];
  /** Cab pages: their content (raw), booking prefill, and how to save them. */
  pages: { slug: string; content: Json; prefill: Prefill }[];
  routes: { id: string; from: string; to: string; page: string | null; destinations: string[] }[];
  transfers: { id: string; airport: string; area: string; destinations: string[] }[];
  packages: { slug: string; locations: string[]; destinations: string[] }[];
  locations: { id: string; name: string }[];
  hourlyCities: string[];
  hourlyDestinations: Record<string, string[]>;
  tripTypes: string[];
};

type Change = { kind: "page" | "route" | "transfer" | "package" | "hourly"; id: string; trip: string; added: string[]; type?: string; typeAdded?: string };

const key = (s: string) => s.trim().toLowerCase();
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** The ticks a record gets: those it has, then the destinations whose places match, once each. */
function withMatches(has: string[], places: readonly string[], dests: Source["destinations"]): { list: string[]; added: string[] } {
  const wanted = (d: Source["destinations"][number]) => d.places.some((p) => places.some((q) => key(p) === key(q)));
  const added = dests.filter((d) => wanted(d) && !has.includes(d.slug)).map((d) => d.slug);
  return { list: [...has, ...added], added };
}

/** Works out every change from the old matching. The source's records are updated in place. */
function plan(src: Source): { changes: Change[]; nothing: { kind: string; id: string; trip: string }[] } {
  const changes: Change[] = [];
  const nothing: { kind: string; id: string; trip: string }[] = [];
  const places = (list: readonly string[]) => list.filter(Boolean);
  const note = (kind: Change["kind"], id: string, trip: string, list: string[], added: string[], extra: Partial<Change> = {}) => {
    if (!list.length) nothing.push({ kind, id, trip });
    if (added.length || extra.typeAdded) changes.push({ kind, id, trip, added, ...extra });
    return list;
  };

  const routeOf = (slug: string) => src.routes.find((r) => r.page === slug);
  for (const p of src.pages) {
    const route = routeOf(p.slug);
    const trip = route ? [route.from, route.to] : places([p.prefill?.from ?? "", p.prefill?.to ?? "", p.prefill?.city ?? ""]);
    const has = strings(p.content.destinations);
    const { list, added } = withMatches(has, trip, src.destinations);
    // The type it had: its own, else from Cab fares.
    const own = typeof p.content.cabType === "string" ? p.content.cabType : null;
    const auto = route ? "outstation" : p.prefill?.tab === "airport" || p.prefill?.tab === "hourly" || p.prefill?.tab === "outstation" ? p.prefill.tab : null;
    const type = own ?? auto;
    const types = strings(p.content.cabTypes);
    const typeAdded = !types.length && type && src.tripTypes.includes(type) ? type : undefined;
    p.content.destinations = list;
    p.content.cabTypes = typeAdded ? [typeAdded] : types;
    note("page", p.slug, trip.join(" → "), list, added, { type: type ?? undefined, typeAdded });
  }
  for (const r of src.routes) {
    const { list, added } = withMatches(r.destinations, [r.from, r.to], src.destinations);
    r.destinations = note("route", r.id, `${r.from} → ${r.to}`, list, added);
  }
  for (const t of src.transfers) {
    const { list, added } = withMatches(t.destinations, [t.airport, t.area], src.destinations);
    t.destinations = note("transfer", t.id, `${t.airport} ⇄ ${t.area}`, list, added);
  }
  const locationName = new Map(src.locations.map((l) => [l.id, l.name]));
  for (const p of src.packages) {
    const names = p.locations.map((id) => locationName.get(id) ?? id);
    const { list, added } = withMatches(p.destinations, names, src.destinations);
    p.destinations = note("package", p.slug, names.join(", "), list, added);
  }
  const byCity = new Map(Object.entries(src.hourlyDestinations).map(([city, slugs]) => [key(city), slugs]));
  for (const city of src.hourlyCities) {
    const has = byCity.get(key(city)) ?? [];
    const { list, added } = withMatches(has, [city], src.destinations);
    if (list.length) src.hourlyDestinations[city.trim()] = list;
    note("hourly", city, city, list, added);
  }
  return { changes, nothing };
}

// ─── Files ──────────────────────────────────────────────────────────────────────

const CABS_DIR = path.join("src", "content", "cabs");
const FARES_FILE = path.join("src", "content", "cab-booking", "data.json");
const DESTINATIONS_DIR = path.join("src", "content", "destinations", "data");

/** A JSON file's text and how to write it back: its own line endings and final newline, 2-space indent. */
function jsonFile(file: string) {
  const text = readFileSync(file, "utf8");
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const final = /\r?\n$/.test(text);
  const data = JSON.parse(text) as Json;
  const render = (value: unknown) => JSON.stringify(value, null, 2).replace(/\n/g, eol) + (final ? eol : "");
  // The file must read back exactly as written, or the rewrite would change more than the ticks.
  if (render(data) !== text) throw new Error(`${file} is not in the plain 2-space JSON layout; the script can't keep its layout.`);
  return { data, write: (value: unknown) => writeFileSync(file, render(value)), render, text };
}

async function loadFiles() {
  const { defaultCabTypes } = await import("@/content/themes/schema");
  const fares = jsonFile(FARES_FILE);
  const f = fares.data as Json & {
    routes: { id: string; from: string; to: string; page?: string; destinations?: string[] }[];
    transfers: { id: string; airport: string; area: string; destinations?: string[] }[];
    packages: { slug: string; locations: string[]; destinations?: string[] }[];
    locations: { id: string; name: string }[];
    settings: { hourlyCities: string[]; hourlyDestinations?: Record<string, string[]> };
    pagePrefill: Record<string, Prefill>;
  };
  f.settings.hourlyDestinations ??= {};
  const slugs = (JSON.parse(readFileSync(path.join(CABS_DIR, "index.json"), "utf8")) as { slugs: string[] }).slugs;
  const pageFiles = slugs.map((slug) => ({ slug, file: jsonFile(path.join(CABS_DIR, `${slug}.json`)) }));
  const destFiles = readdirSync(DESTINATIONS_DIR).filter((n) => n.endsWith(".json")).map((n) => jsonFile(path.join(DESTINATIONS_DIR, n)).data as { slug: string; places?: string[] });

  const src: Source = {
    destinations: destFiles.map((d) => ({ slug: d.slug, places: strings(d.places) })),
    pages: pageFiles.map(({ slug, file }) => ({ slug, content: file.data, prefill: f.pagePrefill[slug] })),
    routes: f.routes.map((r) => ({ id: r.id, from: r.from, to: r.to, page: r.page ?? null, destinations: strings(r.destinations) })),
    transfers: f.transfers.map((t) => ({ id: t.id, airport: t.airport, area: t.area, destinations: strings(t.destinations) })),
    packages: f.packages.map((p) => ({ slug: p.slug, locations: p.locations, destinations: strings(p.destinations) })),
    locations: f.locations,
    hourlyCities: f.settings.hourlyCities,
    hourlyDestinations: { ...f.settings.hourlyDestinations },
    tripTypes: defaultCabTypes.map((t) => t.id),
  };
  return {
    src,
    save: () => {
      // Rewrite only what changed, the ticks being the only difference.
      f.routes.forEach((r, i) => void (src.routes[i]!.destinations.length ? (r.destinations = src.routes[i]!.destinations) : delete r.destinations));
      f.transfers.forEach((t, i) => void (src.transfers[i]!.destinations.length ? (t.destinations = src.transfers[i]!.destinations) : delete t.destinations));
      f.packages.forEach((p, i) => void (src.packages[i]!.destinations.length ? (p.destinations = src.packages[i]!.destinations) : delete p.destinations));
      if (Object.keys(src.hourlyDestinations).length) f.settings.hourlyDestinations = src.hourlyDestinations;
      else delete f.settings.hourlyDestinations;
      const next = fares.render(f);
      if (next !== fares.text) writeFileSync(FARES_FILE, next);
      for (const { slug, file } of pageFiles) {
        const page = src.pages.find((p) => p.slug === slug)!;
        const content = { ...file.data };
        if (strings(page.content.destinations).length) content.destinations = page.content.destinations;
        else delete content.destinations;
        if (strings(page.content.cabTypes).length) content.cabTypes = page.content.cabTypes;
        else delete content.cabTypes;
        const text = file.render(content);
        if (text !== file.text) writeFileSync(path.join(CABS_DIR, `${slug}.json`), text);
      }
    },
  };
}

// ─── Database ───────────────────────────────────────────────────────────────────

async function loadDatabase() {
  const { getDb } = await import("@/server/db/prisma");
  const { defaultCabTypes } = await import("@/content/themes/schema");
  const db = getDb();
  const [dests, pages, routes, transfers, packages, booking, lists] = await Promise.all([
    db.destination.findMany({ select: { slug: true, content: true } }),
    db.cabPage.findMany({ select: { id: true, slug: true, content: true, bookingPrefill: true, updatedAt: true }, orderBy: { slug: "asc" } }),
    db.cabRoute.findMany({ select: { id: true, key: true, fromCity: true, toCity: true, pageSlug: true, destinations: true, updatedAt: true }, orderBy: { key: "asc" } }),
    db.cabTransfer.findMany({ select: { id: true, key: true, airport: true, area: true, destinations: true, updatedAt: true }, orderBy: { key: "asc" } }),
    db.taxiPackage.findMany({ select: { id: true, slug: true, content: true, updatedAt: true }, orderBy: { slug: "asc" } }),
    db.contentSetting.findUniqueOrThrow({ where: { key: "cabs.booking-settings" } }),
    db.contentSetting.findUnique({ where: { key: "themes.lists" } }),
  ]);
  const settings = booking.content as { hourlyCities: string[]; hourlyDestinations?: Record<string, string[]>; locations: { id: string; name: string }[] };
  const cabTypes = (lists?.content as { cabs?: { id: string }[] } | undefined)?.cabs ?? defaultCabTypes;
  const src: Source = {
    destinations: dests.map((d) => ({ slug: d.slug, places: strings((d.content as { places?: unknown }).places) })),
    pages: pages.map((p) => ({ slug: p.slug, content: { ...(p.content as Json) }, prefill: p.bookingPrefill as Prefill })),
    routes: routes.map((r) => ({ id: r.key, from: r.fromCity, to: r.toCity, page: r.pageSlug, destinations: [...r.destinations] })),
    transfers: transfers.map((t) => ({ id: t.key, airport: t.airport, area: t.area, destinations: [...t.destinations] })),
    packages: packages.map((p) => ({ slug: p.slug, locations: strings((p.content as { locations?: unknown }).locations), destinations: strings((p.content as { destinations?: unknown }).destinations) })),
    locations: settings.locations,
    hourlyCities: settings.hourlyCities,
    hourlyDestinations: { ...(settings.hourlyDestinations ?? {}) },
    tripTypes: cabTypes.map((t) => t.id),
  };
  return {
    src,
    save: async (changed: Set<string>) => {
      for (const [i, p] of pages.entries()) {
        if (changed.has(`page:${p.slug}`)) await db.cabPage.update({ where: { id: p.id }, data: { content: { ...(p.content as Json), ...{ destinations: src.pages[i]!.content.destinations, cabTypes: src.pages[i]!.content.cabTypes } } as object, updatedAt: p.updatedAt } });
      }
      for (const [i, r] of routes.entries()) {
        if (changed.has(`route:${r.key}`)) await db.cabRoute.update({ where: { id: r.id }, data: { destinations: src.routes[i]!.destinations, updatedAt: r.updatedAt } });
      }
      for (const [i, t] of transfers.entries()) {
        if (changed.has(`transfer:${t.key}`)) await db.cabTransfer.update({ where: { id: t.id }, data: { destinations: src.transfers[i]!.destinations, updatedAt: t.updatedAt } });
      }
      for (const [i, p] of packages.entries()) {
        if (changed.has(`package:${p.slug}`)) await db.taxiPackage.update({ where: { id: p.id }, data: { content: { ...(p.content as Json), destinations: src.packages[i]!.destinations } as object, updatedAt: p.updatedAt } });
      }
      if ([...changed].some((c) => c.startsWith("hourly:"))) {
        await db.contentSetting.update({ where: { id: booking.id }, data: { content: { ...(booking.content as Json), hourlyDestinations: src.hourlyDestinations } as object, updatedAt: booking.updatedAt } });
      }
      await db.$disconnect();
    },
  };
}

// ─── Main ───────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const files = process.argv.includes("--files");
  const note = dryRun ? " (dry run)" : "";
  const target = files ? await loadFiles() : await loadDatabase();
  const { changes, nothing } = plan(target.src);

  const names = new Map(target.src.destinations.map((d) => [d.slug, d.slug]));
  for (const c of changes) {
    const parts = [c.added.length ? `+ ${c.added.map((s) => names.get(s) ?? s).join(", ")}` : "", c.typeAdded ? `type: ${c.typeAdded}` : "", c.kind === "page" && !c.typeAdded && !c.type ? "no type" : ""].filter(Boolean);
    console.log(`  ${c.kind} ${c.id} | ${c.trip} | ${parts.join(" | ")}`);
  }
  for (const n of nothing) console.log(`  NOTHING ${n.kind} ${n.id} | ${n.trip || "no trip"}`);
  console.log(`  ${changes.length} records ticked, ${nothing.length} left with no destination${note}.`);

  if (dryRun) {
    if (!files) await (await import("@/server/db/prisma")).getDb().$disconnect();
    return;
  }
  if (files) (target as Awaited<ReturnType<typeof loadFiles>>).save();
  else await (target as Awaited<ReturnType<typeof loadDatabase>>).save(new Set(changes.map((c) => `${c.kind}:${c.id}`)));
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
