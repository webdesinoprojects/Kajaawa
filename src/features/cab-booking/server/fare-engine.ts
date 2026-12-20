/**
 * Cab fare maths over one catalogue: quotes, packages, how the booking box opens.
 * No database here: `getCabFares()` (cab-fares.service.ts) reads the catalogue and
 * hands it to `makeCabFares()`. Every fare is worked out on the server, never taken
 * from the browser.
 */
import { areaOfPlace, norm, partAmount, tripDates, tripDays, type When } from "@/features/cab-booking/rules";
import type { CabCatalog, Route, TaxiPackage, Vehicle } from "@/content/cab-booking/schema";
import { capLeft, freeCabs, poolKey, type LiveStock, type StockPool } from "@/features/cab-booking/stock-pools";
import { airportSearchHref, hourlySearchHref, packagesHref, routeSearchHref } from "@/features/cab-booking/search";

/** How a taxi page's booking box opens (Admin → Pages → Cabs search form), as far as its cab cards need it. */
export type TaxiPageBox = { tab?: "outstation" | "sightseeing" | "airport" | "hourly"; dir?: "from" | "to"; from?: string; to?: string; city?: string; loc?: string };

/** One cab card on a taxi page: the cab, its price, what the price covers, where it opens. */
export type TaxiCabCard = { vehicle: Vehicle; fare: number; note: string; href: string };

/** One priced cab in a results list (and on the review screen). */
export type CabQuote = {
  vehicle: Vehicle;
  fare: number;
  /** Paid now on a part payment. */
  part: number;
  soldOut: boolean;
  /** Cabs of this type still free for the trip's days, capped (capLeft: 4 means "plenty"); null when no date was given. */
  left: number | null;
  /** Km included (0 = not stated). */
  km: number;
  /** Hourly packages: hours included. */
  hours?: number;
  /** "₹4,500 + 2 extra days × ₹2,000". */
  note?: string;
  /** Same-day round-trip fare, shown beside the one-way fare on route pages. */
  alt?: number;
  /** Airport pickups: free waiting after landing, in minutes. */
  wait?: number;
};

export const slabLabel = (h: { hours: number; km: number }) => `${h.hours} Hrs ${h.km} Km`;
export const kmIncluded = (r: Route, trip: "oneway" | "round") => (trip === "round" ? r.distanceKm * 2 : r.distanceKm);
/** The cheapest cab's price; 0 when the package has none ("Price on request"). */
export const packageFrom = (p: TaxiPackage) => (p.prices.length ? Math.min(...p.prices.map((o) => o.price)) : 0);

/**
 * `live`: each trip's cab counts and the bookings on the trip's days (Cab inventory, 20 Dec
 * 2026: stock per route, not per area). Pages that show "Sold out" / "Only N left" for a date
 * pass it (liveStock in cab-stock.service.ts); the rest pass none and never show stock.
 */
export function makeCabFares(catalog: CabCatalog, live?: LiveStock) {
  const vehicleById = new Map(catalog.vehicles.map((v) => [v.id, v]));
  const byOrder = (a: { vehicle: Vehicle }, b: { vehicle: Vehicle }) => a.vehicle.order - b.vehicle.order;

  /* ---------------------------------------------------------------- Stock */

  /** Is this place in a service area, i.e. do we have cabs there? */
  const serves = (place: string) => !!areaOfPlace(catalog.areas, place);

  /**
   * `days`: the days the trip takes the cab; none = no date chosen yet (never sold out).
   * `pool`: the trip's own stock (a route one way or round trip, an airport direction, a city).
   */
  const quote = (vehicleId: string, fare: number, days: string[], pool: StockPool, extra: Partial<CabQuote> = {}): CabQuote | null => {
    const vehicle = vehicleById.get(vehicleId);
    if (!vehicle) return null;
    const left = live && days.length ? capLeft(freeCabs(live, poolKey(pool), vehicleId, days)) : null;
    return { vehicle, fare, part: partAmount(fare, catalog.settings.partPercent), soldOut: left === 0, left, km: 0, ...extra };
  };
  const sorted = (q: (CabQuote | null)[]) => (q.filter(Boolean) as CabQuote[]).sort(byOrder);

  /* ----------------------------------------------------------- Outstation */

  const findRoute = (from: string, to: string) => catalog.routes.find((r) => norm(r.from) === norm(from) && norm(r.to) === norm(to)) ?? null;
  const routeByPage = (page: string) => catalog.routes.find((r) => r.page === page) ?? null;

  function outstationQuotes(r: Route, q: { trip: "oneway" | "round"; pickup: When; ret?: When | null }): CabQuote[] {
    const days = tripDates(q.pickup, q.trip === "round" ? q.ret : null);
    if (q.trip === "round") {
      const dayCount = q.ret ? tripDays(q.pickup, q.ret) : 1;
      return sorted(
        r.fares.map((f) => {
          if (!f.round) return null;
          const v = vehicleById.get(f.vehicle);
          const per = f.perExtraDay ?? v?.perExtraDay ?? 0;
          const extra = Math.max(0, dayCount - 1);
          const fare = f.round + extra * per;
          return quote(f.vehicle, fare, days, { kind: "route", key: r.id, trip: "round" }, {
            km: kmIncluded(r, "round"),
            ...(extra && per ? { note: `₹${f.round.toLocaleString("en-IN")} + ${extra} extra day${extra > 1 ? "s" : ""} × ₹${per.toLocaleString("en-IN")}` } : {}),
          });
        }),
      );
    }
    return sorted(r.fares.map((f) => quote(f.vehicle, f.oneWay, days, { kind: "route", key: r.id, trip: "oneway" }, { km: kmIncluded(r, "oneway") })));
  }

  /** Route pages: one-way fares with the same-day round trip beside them, no date (so no stock). */
  const routeCard = (r: Route): CabQuote[] =>
    sorted(r.fares.map((f) => quote(f.vehicle, f.oneWay, [], { kind: "route", key: r.id, trip: "oneway" }, { km: kmIncluded(r, "oneway"), ...(f.round ? { alt: f.round } : {}) })));

  /* -------------------------------------------------------------- Airport */

  const findTransfer = (airport: string, area: string) =>
    catalog.transfers.find((t) => norm(t.airport) === norm(airport) && norm(t.area) === norm(area)) ?? null;

  function airportQuotes(dir: "from" | "to", from: string, to: string, pickup: When) {
    const airport = dir === "from" ? from : to;
    const area = dir === "from" ? to : from;
    const t = findTransfer(airport, area);
    if (!t) return null;
    const quotes = sorted(
      t.fares.map((f) => {
        const fare = dir === "from" ? f.pickup : f.drop;
        return fare ? quote(f.vehicle, fare, tripDates(pickup), { kind: "transfer", key: t.id, dir }, { km: t.distanceKm, ...(dir === "from" ? { wait: catalog.settings.airportFreeWait } : {}) }) : null;
      }),
    );
    return { transfer: t, quotes };
  }

  /* --------------------------------------------------------------- Hourly */

  /** Null for an unknown package or a city where we have no cabs. */
  function hourlyQuotes(slabId: string, city: string, pickup: When) {
    const slab = catalog.hourly.find((h) => h.id === slabId);
    if (!slab || !serves(city)) return null;
    return { slab, quotes: sorted(slab.fares.map((f) => quote(f.vehicle, f.fare, tripDates(pickup), { kind: "hourly", city }, { km: slab.km, hours: slab.hours }))) };
  }

  /* ------------------------------------------------------------- Packages */

  const packageBySlug = (slug: string) => catalog.packages.find((p) => p.slug === slug) ?? null;
  const locationName = (id: string) => catalog.locations.find((l) => l.id === id)?.name ?? id;

  /** Locations that have at least one package, in catalogue order. */
  const packageLocations = () => catalog.locations.filter((l) => catalog.packages.some((p) => p.locations.includes(l.id)));

  /**
   * Cab options for a package, with the part-payment amount: in the order set in its admin
   * (18 Dec 2026), then any cab not arranged there, cheapest first.
   */
  const packageOptions = (p: TaxiPackage) => {
    const place = new Map(p.cabOrder.map((key, i) => [key, i]));
    const at = (key: string) => place.get(key) ?? Number.POSITIVE_INFINITY;
    return p.prices
      .map((o) => ({ vehicle: vehicleById.get(o.vehicle)!, price: o.price, part: partAmount(o.price, catalog.settings.packagePartPercent) }))
      .filter((o) => o.vehicle)
      .sort((a, b) => at(a.vehicle.id) - at(b.vehicle.id) || a.price - b.price);
  };

  /* ------------------------------------------------------------ Cab pages */

  /** How a /cars/<slug>/ page opens the booking box: its route, or its airport / hourly setting. */
  function cabPageBooking(slug: string) {
    const route = slug ? routeByPage(slug) : null;
    if (route) return { initial: { tab: "outstation" as const, from: route.from, to: route.to }, route };
    const pre = slug ? catalog.pagePrefill[slug] : undefined;
    if (!pre) return { initial: {}, route: null };
    const direct = pre.tab === "outstation" && pre.from && pre.to ? findRoute(pre.from, pre.to) : null;
    return { initial: pre, route: direct };
  }

  /**
   * The starting price a cab page's cards show (destination cab cards), from the price
   * list: a route page's cheapest one-way cab, or an airport page's cheapest transfer in
   * its direction. `what` says where it came from, for the admin. Null when the price
   * list has no price for the page (a shared cab, an hourly page…): the cab page's own
   * "starting price on cards" is used then.
   */
  function cardFare(slug: string): { fare: number; what: string } | null {
    const cheapest = (fares: (number | undefined)[]) => {
      const priced = fares.filter((f): f is number => !!f && f > 0);
      return priced.length ? Math.min(...priced) : null;
    };
    const route = routeByPage(slug);
    if (route) {
      const fare = cheapest(route.fares.map((f) => f.oneWay));
      return fare ? { fare, what: `cheapest cab, one way, ${route.from} → ${route.to}` } : null;
    }
    const pre = catalog.pagePrefill[slug];
    if (pre?.tab !== "airport" || !pre.from || !pre.to) return null;
    const pickup = pre.dir !== "to";
    const [airport, area] = pickup ? [pre.from, pre.to] : [pre.to, pre.from];
    const t = findTransfer(airport, area);
    const fare = t ? cheapest(t.fares.map((f) => (pickup ? f.pickup : f.drop))) : null;
    return fare ? { fare, what: `cheapest cab, airport ${pickup ? "pickup" : "drop"}, ${pre.from} → ${pre.to}` } : null;
  }

  /** The places a cab page's trip touches (its route, or its airport / hourly setting). */
  function pagePlaces(slug: string): string[] {
    const route = routeByPage(slug);
    if (route) return [route.from, route.to];
    const pre = catalog.pagePrefill[slug];
    return pre ? [pre.from, pre.to, pre.city].filter((p): p is string => !!p) : [];
  }

  /* ------------------------------------------------------ The booking box */

  /** Everything the booking box needs in the browser: suggestions, packages, rules. */
  function boxConfig() {
    const s = catalog.settings;
    return {
      settings: s,
      outstation: {
        cities: [...new Set(catalog.routes.flatMap((r) => [r.from, r.to]))],
        pairs: catalog.routes.map((r) => [r.from, r.to] as [string, string]),
      },
      airport: {
        airports: [...new Set(catalog.transfers.map((t) => t.airport))],
        areas: [...new Set(catalog.transfers.map((t) => t.area))],
        pairs: catalog.transfers.map((t) => [t.airport, t.area] as [string, string]),
      },
      hourly: {
        cities: s.hourlyCities,
        slabs: [...catalog.hourly].sort((a, b) => a.hours - b.hours).map((h) => ({ id: h.id, label: slabLabel(h) })),
      },
      sightseeing: {
        locations: packageLocations().map((l) => ({
          id: l.id,
          name: l.name,
          durations: [...new Set(catalog.packages.filter((p) => p.locations.includes(l.id)).map((p) => p.days))].sort((a, b) => a - b),
        })),
        durations: [...new Set(catalog.packages.map((p) => p.days))].sort((a, b) => a - b),
      },
    };
  }

  /* ------------------------------------------------------ Taxi page cards */

  /**
   * The cab cards of an old-site taxi page (client request, 20 Dec 2026), like a cab page's
   * "taxi fare & cab options", from the prices for what its booking box opens on:
   * - hourly: the shortest hourly package (e.g. 2 hrs / 20 km) in its city;
   * - airport: the transfer between its airport and place, in its direction;
   * - sightseeing: each cab's cheapest sightseeing package in its location;
   * - outstation: the route between its two places.
   * Each card opens the matching search. Its automatic title too. Null: no prices for it.
   */
  function taxiPageCards(box: TaxiPageBox): { title: string; cards: TaxiCabCard[] } | null {
    const cardsOf = (list: (TaxiCabCard | null)[]) => (list.filter(Boolean) as TaxiCabCard[]).sort(byOrder);
    const card = (vehicleId: string, fare: number, note: string, href: string): TaxiCabCard | null => {
      const vehicle = vehicleById.get(vehicleId);
      return vehicle && fare > 0 ? { vehicle, fare, note, href } : null;
    };
    let result: { title: string; cards: TaxiCabCard[] } | null = null;
    if (box.tab === "hourly") {
      const city = box.city?.trim() || "Shillong";
      const slab = [...catalog.hourly].sort((a, b) => a.hours - b.hours || a.km - b.km)[0];
      if (slab && serves(city)) {
        const note = `${slab.hours} hrs · ${slab.km} km`;
        result = { title: `${city} taxi fare & cab options`, cards: cardsOf(slab.fares.map((f) => card(f.vehicle, f.fare, note, hourlySearchHref(city, slab.id)))) };
      }
    } else if (box.tab === "airport" && box.from && box.to) {
      const dir = box.dir ?? "from";
      const [airport, area] = dir === "from" ? [box.from, box.to] : [box.to, box.from];
      const t = findTransfer(airport, area);
      if (t) {
        const href = airportSearchHref(dir, box.from, box.to);
        result = { title: `${box.from} to ${box.to} taxi fare & cab options`, cards: cardsOf(t.fares.map((f) => card(f.vehicle, (dir === "from" ? f.pickup : f.drop) ?? 0, "one way", href))) };
      }
    } else if (box.tab === "sightseeing" && box.loc) {
      const loc = box.loc;
      const best = new Map<string, number>();
      for (const p of catalog.packages.filter((p) => p.locations.includes(loc))) {
        for (const o of p.prices) if (o.price > 0 && o.price < (best.get(o.vehicle) ?? Infinity)) best.set(o.vehicle, o.price);
      }
      const href = packagesHref(loc, null);
      result = { title: `${locationName(loc)} sightseeing taxi fare & cab options`, cards: cardsOf([...best].map(([v, fare]) => card(v, fare, "sightseeing, from", href))) };
    } else if (box.tab === "outstation" && box.from && box.to) {
      const r = findRoute(box.from, box.to);
      if (r) result = { title: `${r.from} to ${r.to} taxi fare & cab options`, cards: cardsOf(r.fares.map((f) => card(f.vehicle, f.oneWay, "one way", routeSearchHref(r.from, r.to, f.vehicle)))) };
    }
    return result?.cards.length ? result : null;
  }

  return {
    catalog,
    settings: catalog.settings,
    taxiPageCards,
    serves,
    findRoute,
    outstationQuotes,
    routeCard,
    airportQuotes,
    hourlyQuotes,
    packageBySlug,
    locationName,
    packageLocations,
    packageOptions,
    cabPageBooking,
    cardFare,
    pagePlaces,
    boxConfig,
  };
}

export type CabFares = ReturnType<typeof makeCabFares>;
export type BoxConfig = ReturnType<CabFares["boxConfig"]>;
