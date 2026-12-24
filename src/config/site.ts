/**
 * Public site configuration. The only module that reads public env vars.
 *
 * Pages not rebuilt yet still live on the WordPress site. Their links keep the
 * exact original paths and point at `legacyOrigin`; see `src/content/routes.ts`
 * for which paths are served by this app.
 */
const DEFAULT_LEGACY_ORIGIN = "https://www.kajaawa.com";

const legacyOrigin = (process.env.NEXT_PUBLIC_LEGACY_SITE_ORIGIN ?? DEFAULT_LEGACY_ORIGIN).replace(/\/$/, "");

export const siteConfig = {
  name: "Kajaawa",
  url: "https://www.kajaawa.com",
  legacyOrigin,
} as const;

/**
 * The site's two sitemaps (client's choice, 24 Dec 2026; see server/content/sitemap-pages.ts):
 * the old pages, and the new ones. The old Yoast sitemaps 301 to the first (src/proxy.ts);
 * next.config.ts serves the second at its address.
 */
export const SITEMAP_PATH = "/sitemap.xml";
export const NEW_PAGES_SITEMAP_PATH = "/urlmiftah.xml";

/** Absolute URL of an original path on the WordPress site. */
export function legacyUrl(path: string): string {
  return `${siteConfig.legacyOrigin}${path}`;
}
