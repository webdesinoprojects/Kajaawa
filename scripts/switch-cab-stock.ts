/**
 * Deploy-day switch to Cab inventory (client decisions, 20 Dec 2026): stock per trip instead of
 * per area. Run it right after the new code is deployed, never before: until then the live site
 * books with the old area stock, and bookings made in between would be missed by step 2.
 *
 * 1. Starting numbers: every trip gets, for each cab it has a price for, the count its pickup's
 *    area had (decision 2: copy the area numbers). Routes one way and round trip (round only
 *    where the cab has a round-trip price); airport transfers from the airport (pickup at the
 *    airport) and to it (pickup in town); taxi packages (their start); hourly cities (every cab
 *    with an hourly fare). A cab the area has none of gets no row (sold out, as before).
 * 2. Existing bookings: each held day without a trip gets the trip its booking sold, so cabs
 *    already booked stay counted. Bookings whose route or transfer no longer exists are listed.
 * 3. Staff: whoever has "Cab fares & packages" gets "Cab inventory" at the same level
 *    (decision 7), so nobody loses access.
 *
 * Only adds: counts already set, holds already linked and permissions already ticked are left as
 * they are, so running it again changes nothing.
 *
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-cab-stock.ts --dry-run
 *   npx tsx --conditions=react-server --tsconfig tsconfig.json scripts/switch-cab-stock.ts
 */
import { existsSync } from "node:fs";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const { getDb } = await import("@/server/db/prisma");
  const { areaOfPlace } = await import("@/features/cab-booking/rules");
  const { poolKey, poolOfBooking } = await import("@/features/cab-booking/stock-pools");
  const db = getDb();

  try {
    const [areas, routes, transfers, packages, hourlyFares, settings, existing] = await Promise.all([
      db.cabServiceArea.findMany({ select: { name: true, cities: true, stock: { select: { vehicleId: true, count: true } } } }),
      db.cabRoute.findMany({ select: { key: true, fromCity: true, toCity: true, fares: { select: { vehicleId: true, round: true } } } }),
      db.cabTransfer.findMany({ select: { key: true, airport: true, area: true, fares: { select: { vehicleId: true, pickup: true, drop: true } } } }),
      db.taxiPackage.findMany({ select: { slug: true, content: true, prices: { select: { vehicleId: true } } } }),
      db.cabHourlyFare.findMany({ select: { vehicleId: true }, distinct: ["vehicleId"] }),
      db.contentSetting.findUnique({ where: { key: "cabs.booking-settings" }, select: { content: true } }),
      db.cabStock.findMany({ select: { pool: true, vehicleId: true } }),
    ]);

    /* ------------------------------------------------------- 1. Starting numbers */
    const have = new Set(existing.map((s) => `${s.pool}|${s.vehicleId}`));
    const rows: { pool: string; vehicleId: string; count: number }[] = [];
    const noArea: string[] = [];
    const add = (pool: string, pickup: string, vehicleIds: readonly string[]) => {
      const area = areaOfPlace(areas, pickup);
      if (!area) {
        noArea.push(`${pool} (pickup ${pickup})`);
        return;
      }
      for (const vehicleId of vehicleIds) {
        const count = area.stock.find((s) => s.vehicleId === vehicleId)?.count ?? 0;
        if (count > 0 && !have.has(`${pool}|${vehicleId}`)) rows.push({ pool, vehicleId, count });
      }
    };
    for (const r of routes) {
      add(poolKey({ kind: "route", key: r.key, trip: "oneway" }), r.fromCity, r.fares.map((f) => f.vehicleId));
      add(poolKey({ kind: "route", key: r.key, trip: "round" }), r.fromCity, r.fares.filter((f) => f.round).map((f) => f.vehicleId));
    }
    for (const t of transfers) {
      add(poolKey({ kind: "transfer", key: t.key, dir: "from" }), t.airport, t.fares.filter((f) => f.pickup).map((f) => f.vehicleId));
      add(poolKey({ kind: "transfer", key: t.key, dir: "to" }), t.area, t.fares.filter((f) => f.drop).map((f) => f.vehicleId));
    }
    for (const p of packages) {
      const start = (p.content as { start?: unknown }).start;
      if (typeof start === "string" && start) add(poolKey({ kind: "package", slug: p.slug }), start, p.prices.map((x) => x.vehicleId));
      else noArea.push(`package:${p.slug} (no start place)`);
    }
    const cities = (settings?.content as { hourlyCities?: unknown } | undefined)?.hourlyCities;
    for (const city of Array.isArray(cities) ? cities.filter((c): c is string => typeof c === "string") : []) {
      add(poolKey({ kind: "hourly", city }), city, hourlyFares.map((f) => f.vehicleId));
    }

    /* ---------------------------------------------------- 2. Existing bookings */
    const catalog = {
      routes: routes.map((r) => ({ id: r.key, from: r.fromCity, to: r.toCity })),
      transfers: transfers.map((t) => ({ id: t.key, airport: t.airport, area: t.area })),
    };
    const holds = await db.cabHold.findMany({
      where: { pool: null },
      select: { id: true, booking: { select: { ref: true, status: true, kind: true, details: true } } },
    });
    const links = new Map<string, string[]>(); // pool → hold ids
    const unmatched = new Map<string, string>(); // ref → why
    for (const h of holds) {
      const d = h.booking.details as { service?: string; from?: string; to?: string; return?: unknown; package?: { slug: string } | null } | null;
      const pool = d ? poolOfBooking({ service: d.service ?? "", from: d.from ?? "", to: d.to ?? "", return: d.return, package: d.package }, catalog) : null;
      if (!pool) {
        unmatched.set(h.booking.ref, `${h.booking.status}, ${d?.service ?? h.booking.kind}: ${d?.from ?? "?"} → ${d?.to ?? "?"}`);
        continue;
      }
      const key = poolKey(pool);
      links.set(key, [...(links.get(key) ?? []), h.id]);
    }

    /* ------------------------------------------------------------ 3. Staff */
    const staff = await db.adminUser.findMany({ where: { role: "staff" }, select: { id: true, email: true, permissions: true } });
    const grants = staff.flatMap((u) => {
      const level = u.permissions.includes("cab_fares:edit") ? "edit" : u.permissions.includes("cab_fares:view") ? "view" : null;
      if (!level) return [];
      const wanted = level === "edit" ? ["cab_inventory:view", "cab_inventory:edit"] : ["cab_inventory:view"];
      const missing = wanted.filter((p) => !u.permissions.includes(p));
      return missing.length ? [{ id: u.id, email: u.email, level, permissions: [...u.permissions, ...missing] }] : [];
    });

    /* ------------------------------------------------------------- Report */
    const note = dryRun ? " (dry run: nothing saved)" : "";
    console.log(`\n1. Starting numbers${note}: ${rows.length} counts to add (${have.size} already set).`);
    const byPool = new Map<string, string[]>();
    const vehicleKeys = new Map((await db.cabVehicle.findMany({ select: { id: true, key: true } })).map((v) => [v.id, v.key]));
    for (const r of rows) byPool.set(r.pool, [...(byPool.get(r.pool) ?? []), `${vehicleKeys.get(r.vehicleId)} ${r.count}`]);
    for (const [pool, list] of byPool) console.log(`   ${pool}: ${list.join(", ")}`);
    if (noArea.length) console.log(`   Left empty, pickup in no service area: ${noArea.join("; ")}`);

    const linked = [...links.values()].reduce((n, l) => n + l.length, 0);
    console.log(`\n2. Existing bookings${note}: ${linked} held days to link, ${unmatched.size} bookings not matched.`);
    for (const [pool, ids] of links) console.log(`   ${pool}: ${ids.length} day${ids.length > 1 ? "s" : ""}`);
    for (const [ref, why] of unmatched) console.log(`   Not matched: ${ref} (${why})`);

    console.log(`\n3. Staff${note}: ${grants.length} to get Cab inventory.`);
    for (const g of grants) console.log(`   ${g.email}: ${g.level}`);

    if (dryRun) return;
    await db.$transaction([
      db.cabStock.createMany({ data: rows.map((r) => ({ ...r, updatedByName: "Cab inventory switch" })), skipDuplicates: true }),
      ...[...links].map(([pool, ids]) => db.cabHold.updateMany({ where: { id: { in: ids }, pool: null }, data: { pool } })),
      ...grants.map((g) => db.adminUser.update({ where: { id: g.id }, data: { permissions: g.permissions } })),
    ]);
    console.log("\nSaved.");
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
