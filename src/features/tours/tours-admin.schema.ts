/**
 * What the admin sends when it saves a tour. Safe for the browser.
 * The tour itself is checked by `tourSchema` (src/content/tours/schema.ts).
 */
import { z } from "zod";
import { tourSchema, type Tour } from "@/content/tours/schema";
import { issueFields } from "@/features/experiences/experiences-admin.schema";

export const TOUR_STATUS_LIST = ["published", "draft"] as const;
export type AdminTourStatus = (typeof TOUR_STATUS_LIST)[number];

export const TOUR_STATUS_LABELS: Record<AdminTourStatus, string> = { published: "Published", draft: "Draft" };

/** Place on the /tours/ list: smallest first. */
const sortOrder = z.number({ error: "Enter a number." }).int("Use a whole number.").min(0, "0 or more.").max(1_000_000, "At most 1,000,000.");

/** PUT: the whole tour, its place on /tours/, plus the version the editor started from. */
export const saveTourSchema = z.object({
  tour: z.unknown(),
  sortOrder: sortOrder.optional(),
  /** `version` from the last read. A save is refused if someone saved in between. */
  version: z.string().min(1, "Missing version. Reload the page and try again."),
});

/** POST: a new tour (starts as a draft; at the end of the /tours/ list unless a place is given). */
export const createTourSchema = z.object({ tour: z.unknown(), sortOrder: sortOrder.optional() });

/** PATCH: publish or unpublish. */
export const tourStatusSchema = z.object({ status: z.enum(TOUR_STATUS_LIST) });

/**
 * Checks a tour's own data. Whether its suggested tours exist is checked separately
 * on the server. Field errors are keyed by path, e.g. "price.tiers.0.amount".
 */
export function checkTour(raw: unknown): { ok: true; tour: Tour } | { ok: false; fields: Record<string, string> } {
  const parsed = tourSchema.safeParse(raw);
  if (parsed.success) return { ok: true, tour: parsed.data };
  return { ok: false, fields: issueFields(parsed.error) };
}

export { issueFields };
