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
 * The sitemap's public address (client's choice, 22 Dec 2026). next.config.ts serves the
 * sitemap here (a rewrite to app/sitemap.ts, which Next.js only builds at /sitemap.xml);
 * /sitemap.xml and the old Yoast sitemaps 301 here (src/proxy.ts). Keep the three in step.
 */
export const SITEMAP_PATH = "/urlmiftah.xml";

/** Absolute URL of an original path on the WordPress site. */
export function legacyUrl(path: string): string {
  return `${siteConfig.legacyOrigin}${path}`;
}
