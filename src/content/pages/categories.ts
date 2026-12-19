/**
 * Page layouts and categories, and which old-site pages have moved into the database.
 * Free of server-only imports so `src/proxy.ts`, `served-paths.ts` and the admin can
 * share it.
 *
 * The 79 old-site pages move one category at a time (MOVE_PLAN.md, section 11.0).
 * A page of a moved category is read from the `pages` table; every other one still
 * comes from its JSON file (src/content/pages.ts). A page is never read from both.
 */
import pageIndex from "./index.json";

/** "/meghalaya-tour-packages/", "/places/nongjrong/": lower-case words and dashes, slash at both ends. */
export const PAGE_PATH_PATTERN = /^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)+$/;

/** How a page looks. Matches the `PageLayout` enum in prisma/schema.prisma. */
export const PAGE_LAYOUTS = ["standard", "taxi"] as const;
export type PageLayout = (typeof PAGE_LAYOUTS)[number];

/** What kind of page it is. Matches the `PageCategory` enum in prisma/schema.prisma. */
export const PAGE_CATEGORIES = [
  "package_list",
  "tourism",
  "places_to_visit",
  "things_to_do",
  "route_guide",
  "taxi",
  "places",
  "company",
  "legal",
] as const;
export type PageCategory = (typeof PAGE_CATEGORIES)[number];

/** The guide kinds the home page lists; each needs a hero photo for its card. */
export const GUIDE_CATEGORIES: readonly PageCategory[] = ["tourism", "places_to_visit", "things_to_do"];

/**
 * Categories whose pages now live in the database: the tour package lists (phase 1), the
 * guides with the route guide (phase 2), the company and legal pages (phase 3), and the
 * taxi landing pages (phase 4).
 */
export const MOVED_PAGE_CATEGORIES: readonly PageCategory[] = [
  "package_list",
  "tourism",
  "places_to_visit",
  "things_to_do",
  "route_guide",
  "taxi",
  "company",
  "legal",
];

/**
 * Pages that can't be unpublished or moved (`locked` in the database) besides the company
 * and legal pages: the header and footer link to these 4 taxi pages on every page, and
 * those links are fixed text (MOVE_PLAN.md, decision T2). They stay in the Pages list.
 */
export const LOCKED_TAXI_PATHS: ReadonlySet<string> = new Set([
  "/shillong-taxi/",
  "/shillong-airport-taxi/",
  "/shillong-sightseeing-taxi/",
  // "/guwahati-to-shillong-cabs/" moved to the cab page /cars/guwahati-to-shillong-cabs/ (19 Dec 2026).
]);

/**
 * Company and legal pages are fixed (MOVE_PLAN.md 6.3): the footer links to them, so none
 * can be added, unpublished or moved. Only their content and search text are edited.
 */
export const FIXED_PAGE_CATEGORIES: readonly PageCategory[] = ["company", "legal"];

/**
 * The category of an old-site page, from its template and address; null for the blog
 * (it becomes its own feature, MOVE_PLAN.md 13.2).
 */
export function legacyPageCategory(url: string, template: string): PageCategory | null {
  if (template === "tour-page-template") return "package_list";
  if (template === "cab-template") return "taxi";
  if (template === "places-archive" || template === "place") return "places";
  if (url === "/about-us/" || url === "/contact-us/") return "company";
  if (url === "/privacy-policy/" || url === "/terms-and-conditions/") return "legal";
  if (url === "/guwahati-to-shillong/") return "route_guide";
  if (/^\/places-to-visit-in-[a-z0-9-]+\/$/.test(url)) return "places_to_visit";
  if (/^\/things-to-do-in-[a-z0-9-]+\/$/.test(url)) return "things_to_do";
  if (/^\/[a-z0-9-]+-tourism\/$/.test(url)) return "tourism";
  return null;
}

/** Old-site page addresses whose category has moved into the database. */
export const movedLegacyPaths: ReadonlySet<string> = new Set(
  pageIndex.pages.filter((p) => isMovedCategory(legacyPageCategory(p.url, p.template))).map((p) => p.url),
);

/** True when pages of this category are read from the database. */
/**
 * The order of the moved pages inside each category (their `sortOrder`, set by the import
 * script): Meghalaya pages first, then Shillong, then the rest in the old site's order.
 */
export const pageRank = (url: string) => (url.includes("meghalaya") ? 0 : url.includes("shillong") ? 1 : 2);

/** The old site's pages of one category, in `pageRank` order (as the import script numbers them). */
export function legacyPagesInOrder(category: PageCategory): string[] {
  const entries = (pageIndex as { pages: { url: string; template: string }[] }).pages;
  return entries
    .map((e, i) => ({ url: e.url, i, category: legacyPageCategory(e.url, e.template) }))
    .filter((e) => e.category === category)
    .sort((a, b) => pageRank(a.url) - pageRank(b.url) || a.i - b.i)
    .map((e) => e.url);
}

export function isMovedCategory(category: PageCategory | null): boolean {
  return category !== null && MOVED_PAGE_CATEGORIES.includes(category);
}
