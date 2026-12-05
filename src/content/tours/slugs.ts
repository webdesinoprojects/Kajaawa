/**
 * Tour URLs. Free of imports so `src/proxy.ts`, `served-paths.ts` and client
 * components can share it. Which tours exist comes from the database
 * (`listLiveTourSlugs` in features/tours/server/tours.service.ts).
 */

/** The page address of a tour. */
export const tourPath = (slug: string) => `/tours/${slug}/`;

/** True for any /tours/<slug>/ path (not the /tours/page/<n>/ list pages). */
export const isTourPath = (path: string) => /^\/tours\/(?!page\/)[a-z0-9-]+\/$/.test(path);

/** The tour slug a link points to ("/tours/x/" or "https://www.kajaawa.com/tours/x/"), or null. */
export function tourSlugFromHref(href: string | null): string | null {
  const m = href ? /^(?:https?:\/\/(?:www\.)?kajaawa\.com)?\/tours\/([a-z0-9-]+)\/?$/i.exec(href) : null;
  return m && m[1] !== "page" ? m[1]!.toLowerCase() : null;
}

/** "10 Days / 9 Nights" → "10D/9N", for small cards. Anything else stays as it is. */
export function shortDuration(value: string): string {
  const m = /^\s*(\d+)\s*Days?\s*\/\s*(\d+)\s*Nights?\s*$/i.exec(value);
  return m ? `${m[1]}D/${m[2]}N` : value;
}
