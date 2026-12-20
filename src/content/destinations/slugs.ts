/**
 * Destination URLs. Free of server-only imports so `src/proxy.ts`, `served-paths.ts`
 * and client components can share it. Which destinations exist comes from the database
 * (`listLiveDestinations` in features/destinations/server/destinations.service.ts).
 */

export const destinationPath = (slug: string) => `/destinations/${slug}/`;
/** The destination's full tour list (child of the destination page). */
export const destinationToursPath = (slug: string) => `/destinations/${slug}/tours/`;
/** The destination's own pages under its overview. */
export const destinationSections = ["tours", "experiences", "attractions", "cabs"] as const;
export type DestinationSection = (typeof destinationSections)[number];
/**
 * Section pages that are open to visitors. Experiences and attractions get their
 * own detailed pages later; until then their tabs show but do not link, and their
 * URLs return 404.
 */
export const liveDestinationSections: readonly DestinationSection[] = ["tours", "experiences", "attractions", "cabs"];
/** One attraction's own page. */
export const attractionPath = (slug: string, attraction: string) => `/destinations/${slug}/attractions/${attraction}/`;

export const destinationSectionPath = (slug: string, section: DestinationSection) => `/destinations/${slug}/${section}/`;
/**
 * One theme's tours in a destination ("/destinations/meghalaya/tours/family/"): every tour
 * on its Tours page that has that theme. One exists for each theme its tours use (15 Dec 2026).
 */
export const destinationThemePath = (slug: string, theme: string) => `/destinations/${slug}/tours/${theme}/`;
/**
 * One experience theme's things to do in a destination ("/destinations/meghalaya/experiences/adventure/"):
 * every thing to do on its Things to do page with that theme. One exists for each theme they use (19 Dec 2026).
 */
export const destinationExperienceThemePath = (slug: string, theme: string) => `/destinations/${slug}/experiences/${theme}/`;

/** True for any destination page path (the old WordPress site never had these). */
export const isDestinationPath = (path: string) =>
  /^\/destinations\/[a-z0-9-]+\/(?:cabs\/|(?:tours|experiences|attractions)\/(?:[a-z0-9-]+\/)?)?$/.test(path);

/** The hub for a region name ("Meghalaya" → "/destinations/meghalaya/"), or null if it isn't in `liveSlugs`. */
export function destinationPathForRegion(region: string, liveSlugs: readonly string[]): string | null {
  const slug = region.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return liveSlugs.includes(slug) ? destinationPath(slug) : null;
}
