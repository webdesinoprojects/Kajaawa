import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { servedPaths } from "@/content/served-paths";
import { listLiveTourSlugs } from "@/features/tours/server/tours.service";
import { listLiveCabSlugs } from "@/features/cabs/server/cab-pages.service";
import { listLivePagePaths } from "@/features/pages/server/pages.service";
import { cabPath } from "@/content/cabs/slugs";
import { tourPath } from "@/content/tours/slugs";
import { blogPath } from "@/content/blog/slugs";
import { listLiveBlogSlugs } from "@/features/blog/server/blog.service";

/**
 * /sitemap.xml: every page the old site listed, at the same URLs. The old Yoast
 * sitemaps (/sitemap_index.xml, /page-sitemap.xml, …) 301 here (src/proxy.ts).
 * Sample pages that are not indexed yet (destinations, experiences, the cab
 * search and taxi packages) are left out. Tours, cab pages and the old-site pages
 * that moved into the database (the package lists) come from the database: every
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
  let cabs: string[] = [];
  try {
    cabs = (await listLiveCabSlugs()).map(cabPath);
  } catch (error) {
    console.error("[sitemap] Could not read cab pages:", error);
  }
  let pages: string[] = [];
  try {
    pages = await listLivePagePaths();
  } catch (error) {
    console.error("[sitemap] Could not read pages:", error);
  }
  let posts: string[] = [];
  try {
    posts = (await listLiveBlogSlugs()).map(blogPath);
  } catch (error) {
    console.error("[sitemap] Could not read blog posts:", error);
  }
  return [...servedPaths, ...tours, ...cabs, ...pages, ...posts]
    .filter((path) => !NOT_INDEXED.test(path))
    .sort()
    .map((path) => ({ url: `${siteConfig.url}${path}` }));
}
