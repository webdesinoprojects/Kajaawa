import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { servedPaths } from "@/content/served-paths";
import { listLiveTourSlugs } from "@/features/tours/server/tours.service";
import { tourPath } from "@/content/tours/slugs";

/**
 * /sitemap.xml: every page the old site listed, at the same URLs. The old Yoast
 * sitemaps (/sitemap_index.xml, /page-sitemap.xml, …) 301 here (src/proxy.ts).
 * Sample pages that are not indexed yet (destinations, experiences, the cab
 * search and taxi packages) are left out. Tours come from the database: every
 * published one is listed.
 */
const NOT_INDEXED = /^\/(destinations|experiences|cab-search|taxi-packages)\//;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let tours: string[] = [];
  try {
    tours = (await listLiveTourSlugs()).map(tourPath);
  } catch (error) {
    // Better a sitemap without tours than no sitemap.
    console.error("[sitemap] Could not read tours:", error);
  }
  return [...servedPaths, ...tours]
    .filter((path) => !NOT_INDEXED.test(path))
    .sort()
    .map((path) => ({ url: `${siteConfig.url}${path}` }));
}
