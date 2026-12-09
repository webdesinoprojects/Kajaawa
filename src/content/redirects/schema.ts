/**
 * Redirects: an old address that now sends visitors to another. Stored in the
 * `redirects` table, one row per old address; the proxy will read them (a later step).
 * Safe for the browser (the admin form uses it too).
 *
 * Addresses are site paths with a trailing slash, as the proxy compares them
 * ("/cars/old-name/"). The target may also be a full web address.
 */
import { z } from "zod";

export const REDIRECT_STATUSES = [301, 302] as const;

/**
 * The old addresses the proxy can redirect: it only runs on the URL shapes in its
 * `matcher` (src/proxy.ts), so a redirect from any other shape would never fire.
 * One part ("/old-page/") or a known section plus one part ("/cars/old-name/").
 */
export const REDIRECT_FROM_PATTERN = /^\/(?:(?:cars|tours|places|blog|experiences|destinations|taxi-packages)\/)?[a-z0-9][a-z0-9._~%-]*\/$/i;

const fromPath = z
  .string()
  .trim()
  .min(2)
  .max(500)
  .regex(
    REDIRECT_FROM_PATTERN,
    'Use an old address like "/old-page/" or "/cars/old-name/" (starting and ending with "/"; sections: cars, tours, places, blog, experiences, destinations, taxi-packages).',
  );

const toPath = z
  .string()
  .trim()
  .min(1)
  .max(2000)
  .regex(/^(?:\/[^\s]*|https?:\/\/[^\s]+)$/, 'Start with "/" for a page on this site, or https:// for another site.');

export const redirectSchema = z
  .object({
    from: fromPath,
    to: toPath,
    /** 301 = moved for good (search engines move the page's ranking); 302 = for now. */
    status: z.union(REDIRECT_STATUSES.map((s) => z.literal(s))),
  })
  .refine((r) => r.from !== r.to, { path: ["to"], message: "The new address must differ from the old one." });
export type Redirect = z.infer<typeof redirectSchema>;
