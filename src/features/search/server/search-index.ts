import "server-only";
import cabBooking from "@/content/cab-booking/data.json";
import { cabIndex, getCabPage, listCabSlugs } from "@/content/cabs";
import { getDestination, listLiveDestinationSlugs } from "@/features/destinations/server/destinations.service";
import { attractionPath, destinationPath } from "@/content/destinations/slugs";
import { experiencePath } from "@/content/experiences/slugs";
import { getLegacyPage, legacyPageUrls } from "@/content/pages";
import { getExperience, listLiveExperienceSlugs } from "@/features/experiences/server/experiences.service";
import { listTourCards } from "@/features/tours/server/tours.service";

/**
 * Everything the site search can find, built from our own content when the
 * site builds (no search server yet). Kept small: title, link, what it is,
 * and a few extra words people may type.
 */
export type SearchEntry = {
  /** Title shown in the results. */
  t: string;
  /** Link. */
  u: string;
  /** What it is ("Destination", "Tour", "Cab"…). */
  k: SearchKind;
  /** Extra words that should find it (places, durations, slug words). */
  x?: string;
};

export type SearchKind = "Destination" | "Tour" | "Experience" | "Attraction" | "Cab" | "Taxi package" | "Place" | "Guide" | "Blog";

const dropBrand = (title: string) => title.replace(/\s*[-|–]\s*Kajaawa\s*$/i, "").trim();
const slugWords = (url: string) => url.replace(/[/-]+/g, " ").trim();

export async function buildSearchIndex(): Promise<SearchEntry[]> {
  const entries: SearchEntry[] = [];

  // Destinations first: typing a region or one of its places should offer its page.
  // They live in the database: if it can't be read, search still works without them.
  try {
    for (const slug of await listLiveDestinationSlugs()) {
      const d = await getDestination(slug);
      if (!d) continue;
      const places = [...new Set(d.attractions.map((a) => a.place.replace(/^Near\s+/i, "")))];
      entries.push({ t: d.name, u: destinationPath(slug), k: "Destination", x: [`${d.name} tourism`, ...places].join(" ") });
      for (const a of d.attractions) {
        entries.push({ t: a.name, u: attractionPath(slug, a.slug), k: "Attraction", x: `${a.place} ${d.name}` });
      }
    }
  } catch (error) {
    console.error("[search] Could not read destinations for the search index:", error);
  }

  // Tours live in the database: if it can't be read, search still works without them.
  try {
    for (const t of await listTourCards()) {
      entries.push({ t: t.title, u: t.href, k: "Tour", x: [t.duration, slugWords(t.slug)].filter(Boolean).join(" ") });
    }
  } catch (error) {
    console.error("[search] Could not read tours for the search index:", error);
  }

  // Experiences live in the database: if it can't be read, search still works without them.
  try {
    for (const slug of await listLiveExperienceSlugs()) {
      const e = await getExperience(slug);
      if (e) entries.push({ t: e.title, u: experiencePath(slug), k: "Experience", x: slugWords(slug) });
    }
  } catch (error) {
    console.error("[search] Could not read experiences for the search index:", error);
  }

  entries.push({ t: dropBrand(cabIndex.seo.title), u: "/cars/", k: "Cab", x: "cabs taxi car hire" });
  for (const slug of listCabSlugs()) {
    const c = await getCabPage(slug);
    if (!c) continue;
    const h1 = c.blocks.find((b) => b.type === "heading" && b.level === 1);
    entries.push({ t: h1 && "text" in h1 ? h1.text : dropBrand(c.seo.title), u: c.url, k: "Cab", x: `${slugWords(slug)} taxi` });
  }

  for (const p of cabBooking.packages) {
    entries.push({ t: p.title, u: `/taxi-packages/${p.slug}/`, k: "Taxi package", x: `${slugWords(p.slug)} taxi cab` });
  }

  for (const url of legacyPageUrls()) {
    const page = await getLegacyPage(url);
    if (!page || page.seo.robots?.includes("noindex")) continue;
    const h1 = page.blocks.find((b) => b.type === "heading" && b.level === 1);
    const title = h1 && "text" in h1 ? h1.text : dropBrand(page.seo.title);
    const kind: SearchKind = url.startsWith("/places/") ? "Place" : url.startsWith("/blog/") ? "Blog" : "Guide";
    entries.push({ t: title, u: url, k: kind, x: slugWords(url) });
  }

  // One entry per link (the first, most specific kind wins).
  const seen = new Set<string>();
  return entries.filter((e) => (seen.has(e.u) ? false : (seen.add(e.u), true)));
}
