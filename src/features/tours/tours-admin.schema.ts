/**
 * What the admin sends when it saves a tour. Safe for the browser.
 * The tour itself is checked by `unifiedTourSchema` (src/content/tours/unified-schema.ts): one
 * shape for tours and experiences since 18 Dec 2026.
 */
import { z } from "zod";
import { pagesForType, TOUR_TYPES, unifiedTourSchema, type TourType, type UnifiedTour } from "@/content/tours/unified-schema";
import { checkDraft } from "@/features/admin-shell/draft-check";
import { issueFields } from "@/features/experiences/experiences-admin.schema";

export const TOUR_STATUS_LIST = ["published", "draft"] as const;
export type AdminTourStatus = (typeof TOUR_STATUS_LIST)[number];

export const TOUR_STATUS_LABELS: Record<AdminTourStatus, string> = { published: "Published", draft: "Draft" };

/** What the admin calls it (client decision, 18 Dec 2026): the list's filter and a new item's starting settings. */
export const TOUR_TYPE_LABELS: Record<TourType, string> = { tour: "Tour", experience: "Experience" };
export const TOUR_TYPE_PLURALS: Record<TourType, string> = { tour: "Tours", experience: "Experiences" };
export { TOUR_TYPES };
export const isTourType = (value: unknown): value is TourType => (TOUR_TYPES as readonly unknown[]).includes(value);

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
 * on the server. Field errors are keyed by path, e.g. "packages.0.priceOptions.1.price".
 */
export function checkTour(raw: unknown): { ok: true; tour: UnifiedTour } | { ok: false; fields: Record<string, string> } {
  const parsed = unifiedTourSchema.safeParse(raw);
  return parsed.success ? { ok: true, tour: withPages(parsed.data) } : { ok: false, fields: issueFields(parsed.error) };
}

/**
 * The check for saving a draft (client request, 31 Dec 2026): it needs only a title and an address.
 * Boxes still empty stay empty; what is filled in is checked as always.
 */
export function checkTourDraft(raw: unknown): { ok: true; tour: UnifiedTour } | { ok: false; fields: Record<string, string> } {
  const checked = checkDraft(unifiedTourSchema, raw, {
    always: ["title", "slug"],
    // Price rows not finished yet cover the same people; publishing asks to sort them out.
    unfinished: (path, value) => {
      if (/^packages\.\d+\.priceOptions$/.test(path)) return [(value as unknown[])[0]];
      if (/^packages\.\d+\.priceOptions\.\d+\.guests$/.test(path)) return { min: 1, max: 1 };
      return undefined;
    },
  });
  return checked.ok ? { ok: true, tour: withPages(checked.data) } : { ok: false, fields: issueFields(checked.error) };
}

/** Type decides where it is listed (21 Dec 2026): the pages always follow it. */
function withPages(tour: UnifiedTour): UnifiedTour {
  const pages = pagesForType(tour);
  return { ...tour, pages, showOn: pages.length === 2 ? "both" : pages[0]! };
}

export { issueFields };
