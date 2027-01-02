import "server-only";
import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import oldSitemapPaths from "@/content/old-sitemap-paths.json";
import { servedPaths } from "@/content/served-paths";
import { getTour, listLiveTourSlugs } from "@/features/tours/server/tours.service";
import { getCabIndexPage, getCabPage, listLiveCabSlugs } from "@/features/cabs/server/cab-pages.service";
import { getPage, listLivePagePaths } from "@/features/pages/server/pages.service";
import { cabPath } from "@/content/cabs/slugs";
import { tourPath } from "@/content/tours/slugs";
import { BLOG_ARCHIVE_PATH, BLOG_CATEGORIES_PATH, BLOG_DESTINATIONS_PATH, blogCategoryPath, blogDestinationCategoryPath, blogDestinationPath, blogPath, isBlogListPath } from "@/content/blog/slugs";
import { blogCategoriesWithPosts, blogDestinationsWithPosts } from "@/features/blog/server/blog-lists";
import { getLegacyPage } from "@/content/pages";
import { getBlogPost, listLiveBlogSlugs } from "@/features/blog/server/blog.service";
import { photoUrlsIn } from "@/features/media/server/photo-text";
import { getHomeSettings } from "@/features/settings/server/settings.service";
import {
  listLiveAttractionThemePages,
  listLiveDestinations,
  listLiveExperienceThemePages,
  listLiveThemePages,
  listOpenDestinationSections,
} from "@/features/destinations/server/destinations.service";
import { listLivePackageSlugs } from "@/features/cab-booking/server/cab-fares.service";
import { listLiveExperienceSlugs } from "@/features/experiences/server/experiences.service";
import {
  THINGS_PATH,
  ATTRACTIONS_PATH,
  attractionPath,
  destinationExperienceThemePath,
  destinationPath,
  destinationPlacesThemePath,
  destinationSectionPath,
  destinationSections,
  destinationThemePath,
} from "@/content/destinations/slugs";
import { experiencePath } from "@/content/experiences/slugs";
import { PACKAGES_PATH, packagePath } from "@/features/cab-booking/search";

/**
 * The site's two sitemaps (client's choice, 24 Dec 2026). No page is in both:
 *
 *  - /sitemap.xml (app/sitemap.ts): the OLD pages, i.e. the addresses in
 *    src/content/old-sitemap-paths.json that are still published. That list is fixed: the old
 *    WordPress sitemaps plus what this site listed on 24 Dec 2026. Don't add new pages to it.
 *  - /urlmiftah.xml (app/new-pages/sitemap.ts): the two addresses the old site's /urlmiftah.xml
 *    held (ALWAYS_NEW), plus every published page that is not in the old list. So a page made
 *    in the admin from now on lands here by itself, with or without an address code.
 *
 * Tours, cab pages, the old-site pages in the database (the package lists), blog posts,
 * destinations (with their tabs and theme pages), attractions, taxi packages and experiences come
 * from the database: only published ones are listed, from cache-tagged lists.
 *
 * The fixed list (servedPaths) still holds the old sample destinations and taxi packages from
 * JSON, so its entries under those folders are dropped (NOT_INDEXED); the database ones replace them.
 * The cab search is never listed (robots.txt keeps crawlers out of it).
 *
 * Image sitemap: each page lists its own photos (`<image:image>`), so search engines find
 * them even where they load late. List pages (/tours/, /blog/…) list none: their photos
 * belong to the pages they link to.
 */
const OLD_PATHS: ReadonlySet<string> = new Set(oldSitemapPaths);
/** In /urlmiftah.xml on the old site; the client wants both to stay there. */
const ALWAYS_NEW = ["/blog/shillong-trip-a-complete-guide-before-you-go/", BLOG_ARCHIVE_PATH];

/** /sitemap.xml: the old pages that are still published. */
export async function oldPagesSitemap(): Promise<MetadataRoute.Sitemap> {
  return entries((await livePaths()).filter((path) => OLD_PATHS.has(path)));
}

/** /urlmiftah.xml: the two kept addresses, then every page added since. */
export async function newPagesSitemap(): Promise<MetadataRoute.Sitemap> {
  const added = (await livePaths()).filter((path) => !OLD_PATHS.has(path));
  return entries([...new Set([...ALWAYS_NEW, ...added])]);
}

async function entries(paths: string[]): Promise<MetadataRoute.Sitemap> {
  const images = await Promise.all(paths.map(photosOf));
  return paths.map((path, i) => ({ url: `${siteConfig.url}${path}`, ...(images[i]!.length && { images: images[i] }) }));
}

const NOT_INDEXED = /^\/(destinations|experiences|cab-search|taxi-packages)\//;
const NEVER_LISTED = /^\/cab-search\//;

/** Every published destination's pages, its attractions and theme pages, the taxi packages and experiences. */
async function destinationAndPackagePaths(): Promise<string[]> {
  const [destinations, openSections, themes, experienceThemes, attractionThemes, packages, experiences] = await Promise.all([
    listLiveDestinations(),
    listOpenDestinationSections(),
    listLiveThemePages(),
    listLiveExperienceThemePages(),
    listLiveAttractionThemePages(),
    listLivePackageSlugs(),
    listLiveExperienceSlugs(),
  ]);
  const pair = (value: string) => {
    const cut = value.indexOf("/");
    return [value.slice(0, cut), value.slice(cut + 1)] as const;
  };
  return [
    ...(destinations.length ? ["/destinations/"] : []),
    ...(destinations.some((d) => d.attractions.length) ? [ATTRACTIONS_PATH] : []),
    ...(openSections.some((s) => s.endsWith("/experiences")) ? [THINGS_PATH] : []),
    ...destinations.flatMap((d) => [
      destinationPath(d.slug),
      ...destinationSections.filter((section) => openSections.includes(`${d.slug}/${section}`)).map((section) => destinationSectionPath(d.slug, section)),
      ...d.attractions.map((a) => attractionPath(d.slug, a)),
    ]),
    ...themes.map((t) => destinationThemePath(...pair(t))),
    ...experienceThemes.map((t) => destinationExperienceThemePath(...pair(t))),
    ...attractionThemes.map((t) => destinationPlacesThemePath(...pair(t))),
    ...(packages.length ? [PACKAGES_PATH] : []),
    ...packages.map(packagePath),
    ...experiences.map(experiencePath),
  ];
}

/** Every published page of the site that search engines may list, A–Z. */
async function livePaths(): Promise<string[]> {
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
  // Destinations, attractions, taxi packages and experiences from the database (22 Dec 2026): only
  // what is published, so a section the client hasn't filled in yet simply isn't listed.
  let places: string[] = [];
  try {
    places = await destinationAndPackagePaths();
  } catch (error) {
    console.error("[sitemap] Could not read destinations, attractions or taxi packages:", error);
  }
  const fixed = [...servedPaths].filter((path) => !NOT_INDEXED.test(path));
  return [...new Set([...fixed, ...tours, ...cabs, ...pages, ...posts, ...blogLists, ...places])].filter((path) => !NEVER_LISTED.test(path)).sort();
}

/** Photos listed per page: the main ones, plenty for search engines. */
const MAX_PHOTOS = 20;
const LIST_PAGES = /^\/(tours|blog|attractions|things-to-do)\/$/;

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
  if (LIST_PAGES.test(path) || isBlogListPath(path) || path === BLOG_ARCHIVE_PATH) return null;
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
