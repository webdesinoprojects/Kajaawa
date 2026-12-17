/**
 * Which parts of the cab price list a destination's Cabs page shows (client decisions, 17 Dec
 * 2026): the routes, airport transfers and sightseeing packages that tick the destination, and
 * the hourly-rental cities ticked for it (`hourlyDestinations`, by city name). Before, the
 * destination's "places" picked whatever started or ended there. Names match without regard to
 * case or spaces around them.
 */
import type { CabCatalog } from "@/content/cab-booking/schema";

const key = (name: string) => name.trim().toLowerCase();

/** The parts of the price list that tick `destination` (its address). */
export function cabsForDestination<C extends Pick<CabCatalog, "routes" | "transfers" | "packages" | "settings">>(catalog: C, destination: string) {
  const ticks = new Map(Object.entries(catalog.settings.hourlyDestinations).map(([city, slugs]) => [key(city), slugs]));
  return {
    routes: catalog.routes.filter((r) => r.destinations.includes(destination)),
    transfers: catalog.transfers.filter((t) => t.destinations.includes(destination)),
    packages: catalog.packages.filter((p) => p.destinations.includes(destination)),
    hourlyCities: catalog.settings.hourlyCities.filter((city) => ticks.get(key(city))?.includes(destination)),
  };
}
