/**
 * Which parts of the cab price list a destination's Cabs page shows (client decisions, 17 Dec
 * 2026): the routes, airport transfers, sightseeing packages and hourly packages (25 Dec 2026)
 * that tick the destination. Before, the destination's "places" picked whatever started or ended there.
 */
import type { CabCatalog } from "@/content/cab-booking/schema";

/** The parts of the price list that tick `destination` (its address). */
export function cabsForDestination<C extends Pick<CabCatalog, "routes" | "transfers" | "packages" | "hourly">>(catalog: C, destination: string) {
  return {
    routes: catalog.routes.filter((r) => r.destinations.includes(destination)),
    transfers: catalog.transfers.filter((t) => t.destinations.includes(destination)),
    packages: catalog.packages.filter((p) => p.destinations.includes(destination)),
    hourly: catalog.hourly.filter((h) => h.destinations.includes(destination)),
  };
}
