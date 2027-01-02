/**
 * What the admin sends when it saves an attraction (Admin → Attractions, 16 Dec 2026).
 * Safe for the browser. The attraction itself is checked by `attractionSchema`
 * (src/content/attractions/schema.ts).
 */
import { z } from "zod";
import { attractionSchema, type Attraction } from "@/content/attractions/schema";
import { checkDraft } from "@/features/admin-shell/draft-check";
import { issueFields } from "@/features/experiences/experiences-admin.schema";

export const ATTRACTION_STATUS_LIST = ["published", "draft"] as const;
export type AdminAttractionStatus = (typeof ATTRACTION_STATUS_LIST)[number];

/** PUT: the whole attraction, plus the version the editor started from. */
export const saveAttractionSchema = z.object({
  attraction: z.unknown(),
  /** `version` from the last read. A save is refused if someone saved in between. */
  version: z.string().min(1, "Missing version. Reload the page and try again."),
});

/** POST: a new attraction (starts as a draft). */
export const createAttractionSchema = z.object({ attraction: z.unknown() });

/** PATCH: publish or unpublish. */
export const attractionStatusSchema = z.object({ status: z.enum(ATTRACTION_STATUS_LIST) });

/** Checks an attraction. Field errors are keyed by path, e.g. "details.about.0". */
export function checkAttraction(raw: unknown): { ok: true; attraction: Attraction } | { ok: false; fields: Record<string, string> } {
  const parsed = attractionSchema.safeParse(raw);
  const ticked = (raw as { destinations?: unknown } | null)?.destinations;
  const fields = { ...(parsed.success ? {} : issueFields(parsed.error)), ...(Array.isArray(ticked) && ticked.length ? {} : { destinations: "Tick at least one destination." }) };
  return parsed.success && !Object.keys(fields).length ? { ok: true, attraction: parsed.data } : { ok: false, fields };
}

/** The check for saving a draft: it needs only a name and an address; boxes still empty stay empty. */
export function checkAttractionDraft(raw: unknown): ReturnType<typeof checkAttraction> {
  const checked = checkDraft(attractionSchema, raw, { always: ["name", "slug"] });
  return checked.ok ? { ok: true, attraction: checked.data } : { ok: false, fields: issueFields(checked.error) };
}

export { issueFields };
