import "server-only";
import { packagePath } from "@/features/cab-booking/search";
import { cacheLife } from "next/cache";
import { getCabFares } from "@/features/cab-booking/server/cab-fares.service";
import { blogPath } from "@/content/blog/slugs";
import { listBlogCards } from "@/features/blog/server/blog.service";
import { cabPath } from "@/content/cabs/slugs";
import { getCabIndexPage, getCabPage, listLiveCabSlugs } from "@/features/cabs/server/cab-pages.service";
import { getDestination, listLiveDestinationSlugs } from "@/features/destinations/server/destinations.service";
import { THINGS_PATH, ATTRACTIONS_PATH, placePath, destinationPath } from "@/content/destinations/slugs";
import { experiencePath } from "@/content/experiences/slugs";
import { getLegacyPage, legacyPageUrls } from "@/content/pages";
import { getExperience, listLiveExperienceSlugs } from "@/features/experiences/server/experiences.service";
import { getPage, listLivePagePaths } from "@/features/pages/server/pages.service";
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
  /** What the site search calls it, when not `k`: a tour package list (found under Tours), or About, Contact and the legal pages. */
  l?: "Tour packages" | "Page";
};

export type SearchKind = "Destination" | "Tour" | "Experience" | "Attraction" | "Cab" | "Taxi package" | "Place" | "Guide" | "Blog";

const dropBrand = (title: string) => title.replace(/\s*[-|–]\s*Kajaawa\s*$/i, "").trim();
const slugWords = (url: string) => url.replace(/[/-]+/g, " ").trim();

/**
 * Reading every page title costs a database round trip each, so the finished list is
 * cached ("use cache") and rebuilt in the background about once an hour. Visitors
 * never wait for the build, except the very first one after a restart.
 */
export async function getSearchIndex(): Promise<SearchEntry[]> {
  "use cache";
  cacheLife("hours");
  return buildSearchIndex();
}

async function buildSearchIndex(): Promise<SearchEntry[]> {
  const entries: SearchEntry[] = [];

  // Destinations first: typing a region or one of its places should offer its page.
  // They live in the database: if it can't be read, search still works without them.
  try {
    const found = new Map<string, { x: string }>();
    let things = false;
    for (const slug of await listLiveDestinationSlugs()) {
      const d = await getDestination(slug);
      if (!d) continue;
      if (d.outings.length) things = true;
      const places = [...new Set(d.attractions.map((a) => a.place.replace(/^Near\s+/i, "")))];
      entries.push({ t: d.name, u: destinationPath(slug), k: "Destination", x: [`${d.name} tourism`, ...places].join(" ") });
      for (const a of d.attractions) {
        // One in several destinations is found once, under any of their names.
        const u = placePath(slug, a);
        const same = found.get(u);
        if (same) same.x += ` ${d.name}`;
        else {
          const entry = { t: a.name, u, k: "Attraction" as const, x: `${a.place} ${d.name}` };
          found.set(u, entry);
          entries.push(entry);
        }
      }
    }
    if (found.size) entries.push({ t: "All attractions", u: ATTRACTIONS_PATH, k: "Attraction", x: "places to visit" });
    if (things) entries.push({ t: "All things to do", u: THINGS_PATH, k: "Experience", x: "experiences activities" });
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

  // Cab pages live in the database: if it can't be read, search still works without them.
  try {
    const index = await getCabIndexPage();
    if (index) entries.push({ t: dropBrand(index.seo.title), u: "/cars/", k: "Cab", x: "cabs taxi car hire" });
    for (const slug of await listLiveCabSlugs()) {
      const c = await getCabPage(slug);
      if (c) entries.push({ t: c.title, u: cabPath(slug), k: "Cab", x: `${slugWords(slug)} taxi` });
    }
  } catch (error) {
    console.error("[search] Could not read cab pages for the search index:", error);
  }

  // Taxi packages live in the database too.
  try {
    for (const p of (await getCabFares()).catalog.packages) {
      entries.push({ t: p.title, u: packagePath(p.slug), k: "Taxi package", x: `${slugWords(p.slug)} taxi cab` });
    }
  } catch (error) {
    console.error("[search] Could not read taxi packages for the search index:", error);
  }

  // Old-site pages that moved into the database (the package lists): if it can't be read,
  // search still works without them.
  try {
    for (const path of await listLivePagePaths()) {
      const page = await getPage(path);
      if (!page || page.seo.robots?.includes("noindex")) continue;
      // Every old page can be found (client request, 29 Dec 2026): the taxi pages (/shillong-taxi/…)
      // under Cabs, the package and camping lists under Tours, the guides under Destinations.
      const taxi = page.layout === "taxi";
      entries.push({ t: page.title, u: path, k: taxi ? "Cab" : path.startsWith("/places/") ? "Place" : "Guide", x: taxi ? `${slugWords(path)} taxi` : slugWords(path), ...(page.category === "package_list" ? { l: "Tour packages" } : page.category === "company" || page.category === "legal" ? { l: "Page" } : {}) });
    }
  } catch (error) {
    console.error("[search] Could not read pages for the search index:", error);
  }

  // Blog posts: if the database can't be read, search still works without them.
  try {
    for (const post of await listBlogCards()) {
      entries.push({ t: post.title, u: blogPath(post.slug), k: "Blog", x: slugWords(post.slug) });
    }
  } catch (error) {
    console.error("[search] Could not read blog posts for the search index:", error);
  }
  entries.push({ t: "Blog", u: "/blog/", k: "Blog", x: "travel guides articles" });

  // The old-site pages still in JSON.
  for (const url of legacyPageUrls()) {
    const page = await getLegacyPage(url);
    if (!page || page.seo.robots?.includes("noindex")) continue;
    const h1 = page.blocks.find((b) => b.type === "heading" && b.level === 1);
    const title = h1 && "text" in h1 ? h1.text : dropBrand(page.seo.title);
    const kind: SearchKind = url.startsWith("/places/") ? "Place" : "Guide";
    entries.push({ t: title, u: url, k: kind, x: slugWords(url) });
  }

  // One entry per link (the first, most specific kind wins).
  const seen = new Set<string>();
  return entries.filter((e) => (seen.has(e.u) ? false : (seen.add(e.u), true)));
}
