import "server-only";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { holdingAt } from "@/features/bookings/server/holds";
import { hasPermission } from "@/server/auth/permissions";
import { getDb } from "@/server/db/prisma";
import { businessToday, isRealIsoDate } from "@/ui/business-date";
import { cabsForDestination } from "../cab-places";
import { areaOfPlace, norm } from "../rules";
import { NO_DESTINATION, type AvailabilityGroup, type AvailabilityLine, type LineBooking, type RouteAvailability } from "../route-availability.types";
import { allow } from "./cab-fares-admin.shared";
import { getFreshCabFares } from "./cab-fares.service";

/**
 * Admin → Cab fares → Availability (decided 17 Dec 2026): for one destination and one day, every
 * route, airport transfer, taxi package and hourly city that ticks it, with each cab it offers: in
 * stock, booked and free. Stock is the shared pool of the line's pickup area (Areas and stock), so
 * the numbers are exactly what the website's "sold out" uses (takenCabs in bookings.service.ts): one
 * cab per booking per day, for confirmed bookings and those waiting for payment inside their hold.
 * Read fresh every time.
 *
 * Needs cab_fares:view; customer names and references only with cab_enquiries:view.
 */
export async function getRouteAvailability(user: SessionUser, input: { destination?: string; date?: string } = {}): Promise<RouteAvailability> {
  allow(user, "view");
  const db = getDb();
  const today = businessToday();
  const date = input.date && isRealIsoDate(input.date) ? input.date : today;
  const canSeeBookings = hasPermission(user, "cab_enquiries:view");

  const fares = await getFreshCabFares();
  const catalog = fares.catalog;
  const vehicles = new Map(catalog.vehicles.map((v) => [v.id, v]));

  // Destinations that something ticks, with their names.
  const ticked = new Set<string>([
    ...catalog.routes.flatMap((r) => r.destinations),
    ...catalog.transfers.flatMap((t) => t.destinations),
    ...catalog.packages.flatMap((p) => p.destinations),
    ...Object.values(catalog.settings.hourlyDestinations).flat(),
  ]);
  const rows = ticked.size ? await db.destination.findMany({ where: { slug: { in: [...ticked] } }, select: { slug: true, name: true } }) : [];
  const destinations = rows.map((d) => ({ slug: d.slug, name: d.name || d.slug })).sort((a, b) => a.name.localeCompare(b.name));
  // Lines that tick no destination (decided 17 Dec 2026), so nothing is ever left off this screen.
  const hourlyTicks = (city: string) => Object.entries(catalog.settings.hourlyDestinations).find(([c]) => norm(c) === norm(city))?.[1] ?? [];
  const untickedLines = {
    routes: catalog.routes.filter((r) => !r.destinations.length),
    transfers: catalog.transfers.filter((t) => !t.destinations.length),
    packages: catalog.packages.filter((p) => !p.destinations.length),
    hourlyCities: catalog.settings.hourlyCities.filter((c) => !hourlyTicks(c).length),
  };
  if (Object.values(untickedLines).some((list) => list.length)) destinations.push({ slug: NO_DESTINATION.slug, name: NO_DESTINATION.name });
  const destination = destinations.find((d) => d.slug === input.destination) ?? destinations[0] ?? null;
  if (!destination) return { destinations, destination, date, today, groups: [], canSeeBookings };

  // Every cab held on this day, with its booking (the website's own rule for what counts).
  const holds = await db.cabHold.findMany({
    where: { date, booking: holdingAt(new Date()) },
    select: {
      vehicle: { select: { key: true, name: true } },
      area: { select: { name: true } },
      booking: { select: { ref: true, name: true, status: true, kind: true, pickupTime: true, fromPlace: true, toPlace: true, details: true } },
    },
    orderBy: [{ booking: { pickupTime: "asc" } }, { booking: { ref: "asc" } }],
  });
  const takenInPool = new Map<string, number>();
  for (const h of holds) takenInPool.set(`${h.area.name}|${h.vehicle.key}`, (takenInPool.get(`${h.area.name}|${h.vehicle.key}`) ?? 0) + 1);

  type Held = (typeof holds)[number];
  const detail = (h: Held) => (h.booking.details ?? {}) as { service?: string; from?: string; to?: string; package?: { slug?: string } };
  const same = (a: string | undefined, b: string) => norm(a ?? "") === norm(b);

  /** One line: its pool, its cabs' numbers, and the bookings that are this line's. */
  const line = (id: string, title: string, pickup: string, offered: string[], mine: (h: Held) => boolean): AvailabilityLine => {
    const area = areaOfPlace(catalog.areas, pickup);
    const own = holds.filter((h) => (area ? h.area.name === area.name : true) && mine(h));
    const keys = [...new Set(offered)].filter((k) => vehicles.has(k)).sort((a, b) => vehicles.get(a)!.order - vehicles.get(b)!.order);
    const cabs = keys.map((key) => {
      const total = area ? (area.stock[key] ?? 0) : 0;
      const taken = area ? (takenInPool.get(`${area.name}|${key}`) ?? 0) : 0;
      return { key, name: vehicles.get(key)!.name, total, taken, here: own.filter((h) => h.vehicle.key === key).length, free: total - taken };
    });
    const bookings: LineBooking[] | null = canSeeBookings
      ? own.map((h) => ({ ref: h.booking.ref, name: h.booking.name, cab: h.vehicle.name, pickupTime: h.booking.pickupTime, waiting: h.booking.status === "pending_payment" }))
      : null;
    return {
      id,
      title,
      pickup,
      pool: area ? { name: area.name, cities: area.cities } : null,
      cabs,
      bookedHere: own.length,
      waitingHere: own.filter((h) => h.booking.status === "pending_payment").length,
      bookings,
    };
  };

  const mine = destination.slug === NO_DESTINATION.slug ? untickedLines : cabsForDestination(catalog, destination.slug);
  const isPackage = (h: Held) => h.booking.kind === "taxi_package" || detail(h).service === "package";

  const routes = mine.routes.map((r) =>
    line(`route-${r.id}`, `${r.from} → ${r.to}`, r.from, r.fares.map((f) => f.vehicle), (h) => !isPackage(h) && detail(h).service === "outstation" && same(detail(h).from, r.from) && same(detail(h).to, r.to)),
  );

  // An airport transfer runs both ways, and each way starts somewhere else (so may use another pool).
  const airport = mine.transfers.flatMap((t) => {
    const ways: AvailabilityLine[] = [];
    const pickups = t.fares.filter((f) => f.pickup).map((f) => f.vehicle);
    const drops = t.fares.filter((f) => f.drop).map((f) => f.vehicle);
    const isAirport = (h: Held) => !isPackage(h) && detail(h).service === "airport";
    if (pickups.length) ways.push(line(`airport-${t.id}-from`, `${t.airport} → ${t.area}`, t.airport, pickups, (h) => isAirport(h) && same(detail(h).from, t.airport) && same(detail(h).to, t.area)));
    if (drops.length) ways.push(line(`airport-${t.id}-to`, `${t.area} → ${t.airport}`, t.area, drops, (h) => isAirport(h) && same(detail(h).from, t.area) && same(detail(h).to, t.airport)));
    return ways;
  });

  const packages = mine.packages.map((p) =>
    line(`package-${p.slug}`, p.title, p.start, p.prices.map((o) => o.vehicle), (h) => isPackage(h) && detail(h).package?.slug === p.slug),
  );

  const hourlyCabs = catalog.hourly.flatMap((s) => s.fares.map((f) => f.vehicle));
  const hourly = mine.hourlyCities.map((city) =>
    line(`hourly-${norm(city)}`, `Hourly rental · ${city}`, city, hourlyCabs, (h) => !isPackage(h) && detail(h).service === "hourly" && same(detail(h).from, city)),
  );

  const groups: AvailabilityGroup[] = [
    { id: "routes" as const, title: "Outstation routes", lines: routes },
    { id: "airport" as const, title: "Airport transfers", lines: airport },
    { id: "packages" as const, title: "Taxi packages", lines: packages },
    { id: "hourly" as const, title: "Hourly rentals", lines: hourly },
  ].filter((g) => g.lines.length);

  return { destinations, destination, date, today, groups, canSeeBookings };
}
