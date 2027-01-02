import "server-only";
import { hasAttractionThemePage, hasExperienceThemePage, hasThemePage } from "@/content/destinations/schema";
import { cacheLife, cacheTag } from "next/cache";
import { THINGS_PATH, ATTRACTIONS_PATH, destinationExperienceThemePath, destinationPlacesThemePath, destinationSectionPath, destinationThemePath } from "@/content/destinations/slugs";
import { ATTRACTIONS_TAG } from "@/features/attractions/server/attractions.read";
import { BLOG_TAG } from "@/features/blog/server/blog.service";
import { CAB_FARES_TAG } from "@/features/cab-booking/server/cab-fares.service";
import { CAB_PAGES_TAG } from "@/features/cabs/server/cab-pages.service";
import { DESTINATIONS_TAG, getDestination, listLiveDestinations, listOpenDestinationSections } from "@/features/destinations/server/destinations.service";
import { EXPERIENCES_TAG } from "@/features/experiences/server/experiences.service";
import { PAGES_TAG } from "@/features/pages/server/pages.service";
import { getSearchIndex } from "@/features/search/server/search-index";
import { THEMES_TAG } from "@/features/settings/server/settings.service";
import { TOURS_TAG } from "@/features/tours/server/tours.service";
import type { LinkablePage } from "../link-page.types";

/**
 * Every page a link can point to (client decisions, 17 Dec 2026): what the admin's page search
 * offers, and what decides whether a saved link is still live (a link to anything else is hidden
 * on the website).
 *
 * It is the site search's list (every live tour, experience, destination, attraction, cab and
 * taxi package, old-site guide, place page and blog post) plus the list pages:
 * - the main lists: all tours, destinations, attractions, things to do, cabs, taxi packages and blog posts;
 * - each published destination's own pages that aren't empty: Tours, Things to do, Places to visit and Cabs, and
 *   a page for each tour theme its Tours page uses ("Meghalaya → Tours → Family").
 *
 * Cached ("use cache") and tagged like what it reads, so saving, publishing or unpublishing any
 * of them changes it. Company & legal pages are not in it (user's decision, 17 Dec 2026).
 */

/** The main list pages; they replace the same address in the site search's list. */
const MAIN_LISTS: readonly { title: string; href: string; words: string }[] = [
  { title: "All tours", href: "/tours/", words: "tour packages list" },
  { title: "All destinations", href: "/destinations/", words: "destinations list regions" },
  { title: "All cabs", href: "/cars/", words: "cabs taxi car hire list" },
  { title: "All taxi packages", href: "/taxi-packages/", words: "taxi packages list" },
  { title: "All blog posts", href: "/blog/", words: "blog articles travel guides list" },
];

export async function linkablePages(): Promise<LinkablePage[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(DESTINATIONS_TAG, ATTRACTIONS_TAG, TOURS_TAG, EXPERIENCES_TAG, CAB_PAGES_TAG, CAB_FARES_TAG, PAGES_TAG, BLOG_TAG, THEMES_TAG);

  const lists: LinkablePage[] = MAIN_LISTS.map((l) => ({ ...l, type: "List" }));
  try {
    const destinations = await listLiveDestinations();
    // Not found while nothing is published for them (1 Jan 2027).
    if (destinations.some((d) => d.attractions.length)) lists.push({ title: "All attractions", href: ATTRACTIONS_PATH, words: "attractions places to visit list", type: "List" });
    if ((await listOpenDestinationSections()).some((s) => s.endsWith("/experiences"))) lists.push({ title: "All things to do", href: THINGS_PATH, words: "things to do experiences activities list", type: "List" });
    for (const live of destinations) {
      const d = await getDestination(live.slug);
      if (!d) continue;
      const own = (title: string, text: string, href: string, words: string): LinkablePage => ({ title: `${d.name} → ${title}`, text, href, type: "List", words: `${d.name} ${words}` });
      lists.push(
        ...(d.openSections.includes("tours") ? [own("Tours", `${d.name} tours`, destinationSectionPath(d.slug, "tours"), "tour packages")] : []),
        ...(d.openSections.includes("experiences") ? [own("Things to do", `Things to do in ${d.name}`, destinationSectionPath(d.slug, "experiences"), "experiences things to do")] : []),
        ...(d.openSections.includes("attractions") ? [own("Places to visit", `Places to visit in ${d.name}`, destinationSectionPath(d.slug, "attractions"), "attractions places to visit")] : []),
        ...(d.openSections.includes("cabs") ? [own("Cabs", `${d.name} cabs`, destinationSectionPath(d.slug, "cabs"), "cabs taxi")] : []),
        // Theme pages switched on in Theme pages only (21 Dec 2026).
        ...d.categories.filter((c) => hasThemePage(d, c.id)).map((c) => own(`Tours → ${c.label}`, `${c.label} tours in ${d.name}`, destinationThemePath(d.slug, c.id), `tour packages ${c.label}`)),
        ...d.experienceThemes.filter((t) => hasExperienceThemePage(d, t.id)).map((t) => own(`Things to do → ${t.label}`, `${t.label} experiences in ${d.name}`, destinationExperienceThemePath(d.slug, t.id), `experiences things to do ${t.label}`)),
        ...d.attractionThemes
          .filter((t) => hasAttractionThemePage(d, t.id) && d.attractions.some((a) => a.themes.includes(t.id)))
          .map((t) => own(`Places to visit → ${t.label}`, `${t.label} in ${d.name}`, destinationPlacesThemePath(d.slug, t.id), `attractions places to visit ${t.label}`)),
      );
    }
  } catch (error) {
    // Search still works without them if the database can't be read.
    console.error("[links] Could not read destinations for the linkable pages:", error);
  }

  const pages: LinkablePage[] = [...lists];
  const seen = new Set(pages.map((p) => p.href));
  for (const e of await getSearchIndex()) {
    if (seen.has(e.u)) continue;
    seen.add(e.u);
    pages.push({ title: e.t, href: e.u, type: e.k, words: e.x ?? "" });
  }
  return pages;
}

/** The addresses of every live page (see `linkablePages`): for hiding links that lead nowhere. */
export async function liveAddresses(): Promise<Set<string>> {
  return new Set((await liveTitles()).keys());
}

/**
 * Every live page's address with the words a link to it shows on the website: the page's
 * current title (client decision, 18 Dec 2026), so a renamed page renames its links too.
 */
export async function liveTitles(): Promise<Map<string, string>> {
  return new Map((await linkablePages()).map((p) => [p.href, p.text ?? p.title]));
}
