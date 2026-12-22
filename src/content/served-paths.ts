/**
 * Which original URLs this app serves (everything else still lives on the
 * WordPress site). Kept free of server-only imports so both the route resolver
 * and `src/proxy.ts` can use it. Add a path group here when its pages are rebuilt.
 */
import { isBlogListPath, isBlogPostPath } from "./blog/slugs";
import cabBooking from "./cab-booking/data.json";
import tourArchive from "./tour-archive.json";
import { isCabPath } from "./cabs/slugs";
import { isDestinationPath } from "./destinations/slugs";
import { isExperiencePath } from "./experiences/slugs";
import { movedLegacyPaths } from "./pages/categories";
import pageIndex from "./pages/index.json";
import { isTourPath } from "./tours/slugs";

const archivePages = Array.from({ length: Math.max(0, tourArchive.lastPagedUrl - 1) }, (_, i) => `/tours/page/${i + 2}/`);

export const servedPaths: ReadonlySet<string> = new Set<string>([
  "/",
  "/tours/",
  ...archivePages,
  "/cars/",
  "/cab-search/",
  "/taxi-packages/",
  // Every published destination as a card (app/destinations/page.tsx).
  "/destinations/",
  // Every published blog post as a card (app/blog/page.tsx).
  "/blog/",
  // Typed here: the file may list none (22 Dec 2026), and an empty list reads as "never".
  ...(cabBooking.packages as { slug: string }[]).map((p) => `/taxi-packages/${p.slug}/`),
  // Every remaining page of the old site still read from JSON (/places/). Pages of a moved
  // category and the blog are in the database.
  ...pageIndex.pages.filter((p) => !movedLegacyPaths.has(p.url) && !p.url.startsWith("/blog/")).map((p) => p.url),
]);

/**
 * The customer's own pages (CUSTOMER_ACCOUNTS.md). Served by this app but kept apart from
 * `servedPaths`, which feeds the sitemap: these are never listed or indexed.
 */
export const accountPaths: ReadonlySet<string> = new Set<string>(["/account/", "/account/login/", "/account/details/"]);

/**
 * Tours, experiences, destinations and cab pages come from the database and can be added
 * at any time, so every /tours/<slug>/, /experiences/<slug>/, destination page and
 * /cars/<slug>/ path counts as served (the proxy 404s the ones that aren't published).
 * So do the old-site pages that moved into the database (the proxy asks which are
 * published). The sitemap lists the published tours, cab pages and moved pages itself and
 * leaves experiences and destinations out for now (sample content).
 */
export const isServedPath = (path: string) =>
  servedPaths.has(path) ||
  accountPaths.has(path) ||
  movedLegacyPaths.has(path) ||
  isBlogPostPath(path) ||
  isBlogListPath(path) ||
  isTourPath(path) ||
  isExperiencePath(path) ||
  isDestinationPath(path) ||
  isCabPath(path);
