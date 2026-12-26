/**
 * A cab page's trip types also decide how its Cabs search form opens (client request, 26 Dec 2026;
 * before, "Cabs search form opens on" was its own setting): the first type ticked picks the tab.
 * Shared cabs, Group travel and types added in Admin → Themes have no tab, so they open on
 * Outstation. A page linked to a route always opens on the route. Safe for the browser.
 */
export type TripTab = "outstation" | "sightseeing" | "airport" | "hourly";
export const TAB_NAMES: Record<TripTab, string> = { outstation: "Outstation", sightseeing: "Sightseeing", airport: "Airport", hourly: "Hourly" };

/** The starting trip types' ids are the tabs' own; a renamed type keeps its id. */
export const hasOwnTab = (type: string | undefined): type is TripTab => type !== undefined && Object.hasOwn(TAB_NAMES, type);
export const tabOfTypes = (types: readonly string[]): TripTab => (hasOwnTab(types[0]) ? types[0] : "outstation");

/** How the form opens before any place is picked. An airport page whose address goes "to-…-airport" is a drop. */
export function boxOfTypes(types: readonly string[], slug = ""): { tab: TripTab; dir?: "from" | "to" } {
  const tab = tabOfTypes(types);
  return tab === "airport" ? { tab, dir: /(^|-)to-([a-z0-9]+-)*airport(-|$)/.test(slug) ? "to" : "from" } : { tab };
}

/** The same from a stored page's content, which may be anything. */
export const boxOfContent = (content: unknown, slug: string) => {
  const types = (content as { cabTypes?: unknown } | null)?.cabTypes;
  return boxOfTypes(Array.isArray(types) ? types.filter((t) => typeof t === "string") : [], slug);
};
