/**
 * Place names in the cab price list, and matching them against a destination's own
 * places, so a destination's Cabs page shows only the cabs that start or end there.
 * The price list has no states or regions: only names like "Shillong" or "Guwahati
 * Airport", typed in routes, airport transfers, package locations and hourly cities.
 * Names match without regard to case or spaces around them.
 */
import type { CabCatalog } from "@/content/cab-booking/schema";

const key = (name: string) => name.trim().toLowerCase();

/** Every place the price list names, A–Z: what a destination can pick as its places. */
export function cabPlaceNames(catalog: Pick<CabCatalog, "routes" | "transfers" | "locations" | "settings">): string[] {
  const names = new Map<string, string>();
  const add = (name: string) => {
    const k = key(name);
    if (k && !names.has(k)) names.set(k, name.trim());
  };
  for (const r of catalog.routes) {
    add(r.from);
    add(r.to);
  }
  for (const t of catalog.transfers) {
    add(t.airport);
    add(t.area);
  }
  for (const l of catalog.locations) add(l.name);
  for (const c of catalog.settings.hourlyCities) add(c);
  return [...names.values()].sort((a, b) => a.localeCompare(b));
}

/** The parts of the price list that touch one of `places`. */
export function cabsForPlaces<C extends Pick<CabCatalog, "routes" | "transfers" | "packages" | "locations" | "settings">>(catalog: C, places: readonly string[]) {
  const wanted = new Set(places.map(key));
  const here = (name: string) => wanted.has(key(name));
  const locationName = new Map(catalog.locations.map((l) => [l.id, l.name]));
  return {
    routes: catalog.routes.filter((r) => here(r.from) || here(r.to)),
    transfers: catalog.transfers.filter((t) => here(t.airport) || here(t.area)),
    packages: catalog.packages.filter((p) => p.locations.some((id) => here(locationName.get(id) ?? id))),
    hourlyCities: catalog.settings.hourlyCities.filter(here),
  };
}

/** Does a cab page's trip (its places) start or end at one of a destination's places? No places on either side: no. */
export function cabPageTouches(tripPlaces: readonly string[], places: readonly string[]): boolean {
  const wanted = new Set(places.map(key));
  return tripPlaces.some((p) => wanted.has(key(p)));
}
