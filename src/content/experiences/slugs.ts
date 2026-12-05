/**
 * Experience URLs. Free of server-only imports so `src/proxy.ts` and client
 * components can share it. Which experiences exist now comes from the database
 * (`listLiveExperienceSlugs` in features/experiences/server/experiences.service.ts).
 */
export const experiencePath = (slug: string) => `/experiences/${slug}/`;

/** True for any /experiences/<slug>/ path (the old WordPress site never had these). */
export const isExperiencePath = (path: string) => /^\/experiences\/[a-z0-9-]+\/$/.test(path);
