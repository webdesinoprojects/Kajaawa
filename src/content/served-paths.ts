/**
 * Which original URLs this app serves (everything else still lives on the
 * WordPress site). Kept free of server-only imports so both the route resolver
 * and `src/proxy.ts` can use it. Add a path group here when its pages are rebuilt.
 */
import cabBooking from "./cab-booking/data.json";
import cabIndex from "./cabs/index.json";
import tourArchive from "./tour-archive.json";
import { isDestinationPath } from "./destinations/slugs";
import { isExperiencePath } from "./experiences/slugs";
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
  ...cabBooking.packages.map((p) => `/taxi-packages/${p.slug}/`),
  ...cabIndex.slugs.map((s) => `/cars/${s}/`),
  // Every remaining page of the old site (guides, package lists, taxi pages, about/contact/legal, /places/).
  ...pageIndex.pages.map((p) => p.url),
]);

/**
 * Tours, experiences and destinations come from the database and can be added at any
 * time, so every /tours/<slug>/, /experiences/<slug>/ and destination page path counts
 * as served (the proxy 404s the ones that aren't published). The sitemap lists the
 * published tours itself and leaves experiences and destinations out for now (sample content).
 */
export const isServedPath = (path: string) => servedPaths.has(path) || isTourPath(path) || isExperiencePath(path) || isDestinationPath(path);
