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
import {
  listLiveAttractionThemePages,
  listLiveDestinations,
  listLiveExperienceThemePages,
  listLiveThemePages,
} from "@/features/destinations/server/destinations.service";
import { listLivePackageSlugs } from "@/features/cab-booking/server/cab-fares.service";
import { listLiveExperienceSlugs } from "@/features/experiences/server/experiences.service";
import {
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
 * The sitemap, served at SITEMAP_PATH (/urlmiftah.xml; next.config.ts rewrites it here). Every
 * page the old site listed, at the same URLs. /sitemap.xml and the old Yoast sitemaps
 * (/sitemap_index.xml, /page-sitemap.xml, …) 301 to SITEMAP_PATH (src/proxy.ts).
 * Tours, cab pages, the old-site pages that moved into the database (the package lists), blog
 * posts, and since 22 Dec 2026 destinations (with their tabs and theme pages), attractions, taxi
 * packages and experiences come from the database: every published one is listed, and an admin
 * save refreshes the list (their lists are cache-tagged).
 *
 * The fixed list (servedPaths) still holds the old sample destinations and taxi packages from
 * JSON, so its entries under those folders are dropped (NOT_INDEXED); the database ones replace them.
 * The cab search is never listed (robots.txt keeps crawlers out of it).
 *
 * Image sitemap: each page lists its own photos (`<image:image>`), so search engines find
 * them even where they load late. List pages (/tours/, /blog/…) list none: their photos
 * belong to the pages they link to.
 */
const NOT_INDEXED = /^\/(destinations|experiences|cab-search|taxi-packages)\//;
const NEVER_LISTED = /^\/cab-search\//;

/** Every published destination's pages, its attractions and theme pages, the taxi packages and experiences. */
async function destinationAndPackagePaths(): Promise<string[]> {
  const [destinations, themes, experienceThemes, attractionThemes, packages, experiences] = await Promise.all([
    listLiveDestinations(),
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
    ...destinations.flatMap((d) => [
      destinationPath(d.slug),
      ...destinationSections.map((section) => destinationSectionPath(d.slug, section)),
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
  // Destinations, attractions, taxi packages and experiences from the database (22 Dec 2026): only
  // what is published, so a section the client hasn't filled in yet simply isn't listed.
  let places: string[] = [];
  try {
    places = await destinationAndPackagePaths();
  } catch (error) {
    console.error("[sitemap] Could not read destinations, attractions or taxi packages:", error);
  }
  const fixed = [...servedPaths].filter((path) => !NOT_INDEXED.test(path));
  const paths = [...new Set([...fixed, ...tours, ...cabs, ...pages, ...posts, ...blogLists, ...places])].filter((path) => !NEVER_LISTED.test(path)).sort();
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
