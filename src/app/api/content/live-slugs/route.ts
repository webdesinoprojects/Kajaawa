import { connection } from "next/server";
import { listLiveBlogSlugs } from "@/features/blog/server/blog.service";
import { listLivePackageSlugs } from "@/features/cab-booking/server/cab-fares.service";
import { listLiveCabSlugs } from "@/features/cabs/server/cab-pages.service";
import { listLiveAttractionThemePages, listLiveDestinations, listLiveExperienceThemePages, listLiveThemePages, listOpenDestinationSections } from "@/features/destinations/server/destinations.service";
import { listLiveExperienceSlugs } from "@/features/experiences/server/experiences.service";
import { listLivePagePaths } from "@/features/pages/server/pages.service";
import { ATTRACTIONS_PATH, THINGS_PATH } from "@/content/destinations/slugs";
import { listRedirects } from "@/features/redirects/server/redirects.service";
import { listLiveTourSlugs } from "@/features/tours/server/tours.service";

/**
 * GET /api/content/live-slugs/: which content pages exist right now (slugs of
 * published records; full addresses for the old-site pages in the database), and the redirects. Read only by src/proxy.ts (via server/content/live-slugs.ts),
 * which can't use the database itself, to answer unknown URLs with a real 404.
 * Public on purpose: it lists pages and redirects that are public anyway.
 *
 * The lists are cached ("use cache", tagged), and admin saves expire them, so
 * this is cheap and always current.
 */
export async function GET(): Promise<Response> {
  // Always answer at request time; never frozen into the build.
  await connection();
  const [tours, experiences, live, cabs, pages, redirects, blog, packages, themes, experienceThemes, attractionThemes, sections] = await Promise.all([
    listLiveTourSlugs(),
    listLiveExperienceSlugs(),
    listLiveDestinations(),
    listLiveCabSlugs(),
    listLivePagePaths(),
    listRedirects(),
    listLiveBlogSlugs(),
    listLivePackageSlugs(),
    // Theme pages as "<destination>/<theme>" (/destinations/<destination>/<theme>-tours/).
    listLiveThemePages(),
    // Experience theme pages the same way (/destinations/<destination>/<theme>-things-to-do/).
    listLiveExperienceThemePages(),
    // Attraction theme pages as "<destination>/<address part>" (/destinations/<destination>/waterfalls-places/, 21 Dec 2026).
    listLiveAttractionThemePages(),
    // Destination pages with something in them, as "<destination>/<section>" (26 Dec 2026).
    listOpenDestinationSections(),
  ]);
  const destinations = live.map((d) => d.slug);
  // Attractions as "<destination>/<attraction>", the way their URLs pair them.
  // Their addresses are unique across every destination, so each is listed bare too, for
  // /attractions/<attraction>/ (new attractions, 21 Dec 2026).
  const attractions = live.flatMap((d) => d.attractions.flatMap((a) => [`${d.slug}/${a}`, a]));
  // The lists of every attraction and every thing to do, while there is one (1 Jan 2027).
  const listPages = [...(attractions.length ? [ATTRACTIONS_PATH] : []), ...(sections.some((s) => s.endsWith("/experiences")) ? [THINGS_PATH] : [])];
  return Response.json({ tours, experiences, destinations, attractions, themes, experienceThemes, attractionThemes, sections, cabs, pages: [...pages, ...listPages], blog, packages, redirects }, { headers: { "Cache-Control": "no-store" } });
}
