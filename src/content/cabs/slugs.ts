/**
 * Cab page URLs. Free of imports so `src/proxy.ts`, `served-paths.ts` and client
 * components can share it. Which cab pages exist comes from the database
 * (`listLiveCabSlugs` in features/cabs/server/cab-pages.service.ts).
 */

export const CAB_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The page address of a cab page. */
export const cabPath = (slug: string) => `/cars/${slug}/`;

/** True for any /cars/<slug>/ path (not /cars/ itself or the old /cars/page/<n>/ list pages). */
export const isCabPath = (path: string) => /^\/cars\/(?!page\/)[a-z0-9-]+\/$/.test(path);
