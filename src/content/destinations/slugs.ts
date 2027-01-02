/**
 * Destination URLs. Free of server-only imports so `src/proxy.ts`, `served-paths.ts`
 * and client components can share it. Which destinations exist comes from the database
 * (`listLiveDestinations` in features/destinations/server/destinations.service.ts).
 */
import { hasAddressCode } from "@/content/address-codes";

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
/** Every attraction, by destination (client request, 31 Dec 2026). Not found while none is published. */
export const ATTRACTIONS_PATH = "/attractions/";
/** Every thing to do, the same way. Not found while no published destination has one. */
export const THINGS_PATH = "/things-to-do/";
/**
 * One attraction's own page. A new one (address with its code, "red-fort-a101", 21 Dec 2026)
 * lives at /attractions/red-fort-a101/; the earlier ones stay under their destination.
 */
export const attractionPath = (slug: string, attraction: string) =>
  hasAddressCode(attraction, "attraction") ? `/attractions/${attraction}/` : `/destinations/${slug}/attractions/${attraction}/`;

/** The same, from a page of any destination that lists it: its page is at its own (main) destination's. */
export const placePath = (listedIn: string, place: { slug: string; home?: string }) => attractionPath(place.home ?? listedIn, place.slug);

/**
 * A section's folder in a NEW destination's address (one with its code, "delhi-d101", in the
 * client's address style, 21 Dec 2026). The earlier destinations keep the section's own name.
 * Cabs is "cabs" everywhere since 25 Dec 2026 (client); it was "taxi-packages" for new ones.
 */
const NEW_SECTION_FOLDERS: Record<DestinationSection, string> = {
  tours: "tours",
  experiences: "things-to-do",
  attractions: "places-to-visit",
  cabs: "cabs",
};

/** True for a destination made in the client's address style ("delhi-d101"). */
export const isCodedDestination = (slug: string) => hasAddressCode(slug, "destination");

/** The folder of `section` in this destination's address: "experiences", or "things-to-do" for a new destination. */
export const sectionFolder = (slug: string, section: DestinationSection) => (isCodedDestination(slug) ? NEW_SECTION_FOLDERS[section] : section);

export const destinationSectionPath = (slug: string, section: DestinationSection) => `/destinations/${slug}/${sectionFolder(slug, section)}/`;

/** The section at this folder of this destination ("delhi-d101" + "things-to-do" → experiences), or null. */
export function sectionAt(slug: string, folder: string): DestinationSection | null {
  return liveDestinationSections.find((s) => sectionFolder(slug, s) === folder) ?? null;
}

/**
 * Where an address under /destinations/ in the wrong style goes (21 Dec 2026), else null:
 *  - a new destination's section under its earlier name: /destinations/delhi-d101/experiences/ → …/things-to-do/;
 *  - a destination's cabs under the name used until 25 Dec 2026: /destinations/delhi-d101/taxi-packages/ → …/cabs/;
 *  - a new attraction under its destination: /destinations/delhi-d101/attractions/red-fort-a101/ → /attractions/red-fort-a101/.
 */
export function oldSectionTarget(pathname: string): string | null {
  const place = pathname.match(/^\/destinations\/([a-z0-9-]+)\/attractions\/([a-z0-9-]+)\/?$/);
  if (place && hasAddressCode(place[2]!, "attraction")) return attractionPath(place[1]!, place[2]!);
  const cabs = pathname.match(/^\/destinations\/([a-z0-9-]+)\/taxi-packages\/?$/);
  if (cabs) return destinationSectionPath(cabs[1]!, "cabs");
  const section = pathname.match(/^\/destinations\/([a-z0-9-]+)\/(experiences|attractions)\/?$/);
  if (section && isCodedDestination(section[1]!)) return destinationSectionPath(section[1]!, section[2] as DestinationSection);
  return null;
}
/**
 * Theme pages sit right under their destination in the client's address style (21 Dec 2026):
 * "/destinations/meghalaya/honeymoon-tours/" and "/destinations/meghalaya/adventure-things-to-do/".
 * Their earlier addresses (/destinations/<slug>/tours/<theme>/, …/experiences/<theme>/) 301 here
 * (src/proxy.ts, oldThemePageTarget).
 */
export const TOUR_THEME_SUFFIX = "-tours";
export const THINGS_THEME_SUFFIX = "-things-to-do";
/**
 * One theme's tours in a destination ("/destinations/meghalaya/honeymoon-tours/"): every tour
 * on its Tours page that has that theme, while its "own page" switch is on (15 Dec 2026).
 */
export const destinationThemePath = (slug: string, theme: string) => `/destinations/${slug}/${theme}${TOUR_THEME_SUFFIX}/`;
/**
 * One experience theme's things to do in a destination ("/destinations/meghalaya/adventure-things-to-do/"):
 * every thing to do on its Things to do page with that theme (19 Dec 2026).
 */
export const destinationExperienceThemePath = (slug: string, theme: string) => `/destinations/${slug}/${theme}${THINGS_THEME_SUFFIX}/`;

/**
 * One attraction theme's places in a destination (client's address style, 21 Dec 2026):
 * "/destinations/meghalaya/waterfalls-places/". A theme whose id already ends in "places" adds
 * nothing: "Historical places" → "/destinations/delhi-d101/historical-places/" (decided 21 Dec 2026).
 */
export const PLACES_THEME_SUFFIX = "-places";
export const placesThemeSegment = (theme: string) => (/-places$/.test(theme) ? theme : `${theme}${PLACES_THEME_SUFFIX}`);
export const destinationPlacesThemePath = (slug: string, theme: string) => `/destinations/${slug}/${placesThemeSegment(theme)}/`;

/**
 * "honeymoon-tours" → a tour theme, "adventure-things-to-do" → a things-to-do theme,
 * "waterfalls-places" → a places theme; else null. For a places theme `theme` is the address
 * part itself ("waterfalls-places"), matched against the theme list with placesThemeSegment,
 * since "historical-places" can be the theme "historical-places" or "historical".
 */
export function parseThemePageSegment(segment: string): { kind: "tours" | "things" | "places"; theme: string } | null {
  for (const [kind, suffix] of [["things", THINGS_THEME_SUFFIX], ["tours", TOUR_THEME_SUFFIX]] as const) {
    if (segment.endsWith(suffix) && segment.length > suffix.length) return { kind, theme: segment.slice(0, -suffix.length) };
  }
  if (segment.endsWith(PLACES_THEME_SUFFIX) && segment.length > PLACES_THEME_SUFFIX.length) return { kind: "places", theme: segment };
  return null;
}

/** An earlier theme page address → its new one ("/destinations/x/tours/family/" → "/destinations/x/family-tours/"), else null. */
export function oldThemePageTarget(pathname: string): string | null {
  const m = pathname.match(/^\/destinations\/([a-z0-9-]+)\/(tours|experiences)\/([a-z0-9-]+)\/?$/);
  if (!m) return null;
  return m[2] === "tours" ? destinationThemePath(m[1]!, m[3]!) : destinationExperienceThemePath(m[1]!, m[3]!);
}

/** True for any destination page path (the old WordPress site never had these). */
export const isDestinationPath = (path: string) =>
  /^\/destinations\/[a-z0-9-]+\/(?:cabs\/|tours\/|experiences\/|attractions\/(?:[a-z0-9-]+\/)?|things-to-do\/|places-to-visit\/|taxi-packages\/|[a-z0-9-]+-(?:tours|things-to-do|places)\/)?$/.test(path) ||
  /^\/attractions\/[a-z0-9-]+-a\d+\/$/.test(path);

/** The hub for a region name ("Meghalaya" → "/destinations/meghalaya/"), or null if it isn't in `liveSlugs`. */
export function destinationPathForRegion(region: string, liveSlugs: readonly string[]): string | null {
  const slug = region.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return liveSlugs.includes(slug) ? destinationPath(slug) : null;
}
