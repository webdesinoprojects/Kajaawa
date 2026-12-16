import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { servedPaths } from "@/content/served-paths";
import { getTour, listLiveTourSlugs } from "@/features/tours/server/tours.service";
import { getCabIndexPage, getCabPage, listLiveCabSlugs } from "@/features/cabs/server/cab-pages.service";
import { getPage, listLivePagePaths } from "@/features/pages/server/pages.service";
import { cabPath } from "@/content/cabs/slugs";
import { tourPath } from "@/content/tours/slugs";
import { BLOG_CATEGORIES_PATH, BLOG_DESTINATIONS_PATH, blogCategoryPath, blogDestinationCategoryPath, blogDestinationPath, blogPath, isBlogListPath } from "@/content/blog/slugs";
import { blogCategoriesWithPosts, blogDestinationsWithPosts } from "@/features/blog/server/blog-lists";
import { getLegacyPage } from "@/content/pages";
import { getBlogPost, listLiveBlogSlugs } from "@/features/blog/server/blog.service";
import { photoUrlsIn } from "@/features/media/server/photo-text";
import { getHomeSettings } from "@/features/settings/server/settings.service";

/**
 * /sitemap.xml: every page the old site listed, at the same URLs. The old Yoast
 * sitemaps (/sitemap_index.xml, /page-sitemap.xml, …) 301 here (src/proxy.ts).
 * Sample pages that are not indexed yet (destinations, experiences, the cab
 * search and taxi packages) are left out. Tours, cab pages and the old-site pages
 * that moved into the database (the package lists) come from the database: every
 * published one is listed.
 *
 * Image sitemap: each page lists its own photos (`<image:image>`), so search engines find
 * them even where they load late. List pages (/tours/, /blog/…) list none: their photos
 * belong to the pages they link to.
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
  // The blog's category and destination pages that have posts (16 Dec 2026); empty ones are 404s.
  let blogLists: string[] = [];
  try {
    const [categories, destinations] = await Promise.all([blogCategoriesWithPosts(), blogDestinationsWithPosts()]);
    blogLists = [
      ...(categories.length ? [BLOG_CATEGORIES_PATH, ...categories.map((c) => blogCategoryPath(c.category.id))] : []),
      ...(destinations.length ? [BLOG_DESTINATIONS_PATH] : []),
      ...destinations.flatMap(({ destination, posts }) => [
        blogDestinationPath(destination.slug),
        ...[...new Set(posts.flatMap((p) => (p.category && categories.some((c) => c.category.id === p.category) ? [p.category] : [])))].map((c) => blogDestinationCategoryPath(destination.slug, c)),
      ]),
    ];
  } catch (error) {
    console.error("[sitemap] Could not read the blog's category and destination pages:", error);
  }
  const paths = [...new Set([...servedPaths, ...tours, ...cabs, ...pages, ...posts, ...blogLists])].filter((path) => !NOT_INDEXED.test(path)).sort();
  const images = await Promise.all(paths.map(photosOf));
  return paths.map((path, i) => ({ url: `${siteConfig.url}${path}`, ...(images[i]!.length && { images: images[i] }) }));
}

/** Photos listed per page: the main ones, plenty for search engines. */
const MAX_PHOTOS = 20;
const LIST_PAGES = /^\/(tours|blog)\/(page\/\d+\/)?$/;

/** A page's own photos as full addresses; none if it can't be read (the page is still listed). */
async function photosOf(path: string): Promise<string[]> {
  try {
    const content = await contentOf(path);
    return photoUrlsIn(content)
      .slice(0, MAX_PHOTOS)
      .map((src) => new URL(src, siteConfig.url).href);
  } catch (error) {
    console.error(`[sitemap] Could not read the photos of ${path}:`, error);
    return [];
  }
}

/** What a page shows, read the way the page itself reads it. */
async function contentOf(path: string): Promise<unknown> {
  if (path === "/") {
    const home = await getHomeSettings();
    return [home.heroPhotos, home.introPhotos];
  }
  if (LIST_PAGES.test(path) || isBlogListPath(path)) return null;
  if (path === "/cars/") return getCabIndexPage();
  if (tourMatch(path)) return getTour(tourMatch(path)!);
  if (cabMatch(path)) return getCabPage(cabMatch(path)!);
  if (blogMatch(path)) return getBlogPost(blogMatch(path)!);
  // Old-site pages: from their JSON file while their kind hasn't moved, else from the database (as app/[page]).
  return (await getLegacyPage(path)) ?? (await getPage(path));
}

const slugIn = (pattern: RegExp) => (path: string) => pattern.exec(path)?.[1] ?? null;
const tourMatch = slugIn(/^\/tours\/(?!page\/)([^/]+)\/$/);
const cabMatch = slugIn(/^\/cars\/([^/]+)\/$/);
const blogMatch = slugIn(/^\/blog\/([^/]+)\/$/);
