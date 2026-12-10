/**
 * Experience URLs. Free of server-only imports so `src/proxy.ts` and client
 * components can share it. Which experiences exist now comes from the database
 * (`listLiveExperienceSlugs` in features/experiences/server/experiences.service.ts).
 */
/**
 * Experiences and tours share one design and one address style (client decision, 10 Dec 2026):
 * both live at /tours/<slug>/. The admin tags each one as a "Tour" or an "Experience".
 */
export const experiencePath = (slug: string) => `/tours/${slug}/`;

/** The old address of an experience: /experiences/<slug>/ now redirects to /tours/<slug>/. */
export const legacyExperiencePath = (slug: string) => `/experiences/${slug}/`;

/** True for any old /experiences/<slug>/ path (it redirects; the old WordPress site never had these). */
export const isExperiencePath = (path: string) => /^\/experiences\/[a-z0-9-]+\/$/.test(path);
