/**
 * What the admin sends when it adds or changes a redirect. Safe for the browser.
 * The redirect itself is checked by `redirectSchema` (src/content/redirects/schema.ts).
 */
import { z } from "zod";

/** List tabs: 301 (moved for good) and 302 (for now). */
export const REDIRECT_KIND_LIST = ["301", "302"] as const;
export type RedirectKind = (typeof REDIRECT_KIND_LIST)[number];

export const REDIRECT_KIND_LABELS: Record<RedirectKind, string> = { "301": "Moved for good (301)", "302": "For now (302)" };

/** POST: a new redirect. */
export const createRedirectSchema = z.object({ redirect: z.unknown() });

/** PUT: the whole redirect plus the version the editor started from. */
export const saveRedirectSchema = z.object({
  redirect: z.unknown(),
  /** `version` from the last read. A save is refused if someone saved in between. */
  version: z.string().min(1, "Missing version. Reload the page and try again."),
});
