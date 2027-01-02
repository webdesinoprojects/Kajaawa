/**
 * What the admin sends when it saves a destination. Safe for the browser.
 * The destination itself is checked by `destinationSchema` (src/content/destinations/schema.ts).
 */
import { z } from "zod";
import { destinationSchema, type DestinationData } from "@/content/destinations/schema";
import { checkDraft } from "@/features/admin-shell/draft-check";
import { issueFields } from "@/features/experiences/experiences-admin.schema";

export const DESTINATION_STATUS_LIST = ["published", "draft"] as const;
export type AdminDestinationStatus = (typeof DESTINATION_STATUS_LIST)[number];

export const DESTINATION_STATUS_LABELS: Record<AdminDestinationStatus, string> = { published: "Published", draft: "Draft" };

/** PUT: the whole destination, plus the version the editor started from. */
export const saveDestinationSchema = z.object({
  destination: z.unknown(),
  /** `version` from the last read. A save is refused if someone saved in between. */
  version: z.string().min(1, "Missing version. Reload the page and try again."),
});

/** POST: a new destination (starts as a draft). */
export const createDestinationSchema = z.object({ destination: z.unknown() });

/** PATCH: publish or unpublish. */
export const destinationStatusSchema = z.object({ status: z.enum(DESTINATION_STATUS_LIST) });

/**
 * Checks a destination's own data (shape, cab themes used, unique ids and attraction
 * addresses). Links to other pages are checked separately on the server
 * (destination-references.ts). Field errors are keyed by path, e.g. "attractions.2.slug".
 */
export function checkDestination(raw: unknown): { ok: true; destination: DestinationData } | { ok: false; fields: Record<string, string> } {
  const parsed = destinationSchema.safeParse(raw);
  if (parsed.success) return { ok: true, destination: parsed.data };
  return { ok: false, fields: issueFields(parsed.error) };
}

/** The check for saving a draft: it needs only a name and an address; boxes still empty stay empty. */
export function checkDestinationDraft(raw: unknown): ReturnType<typeof checkDestination> {
  const checked = checkDraft(destinationSchema, raw, {
    always: ["name", "slug"],
    // Fewer than the three big photos it needs so far.
    unfinished: (path, value) => (path === "hero.images" ? [...(value as unknown[]), ...Array.from({ length: 3 }, () => ({ src: "/", alt: "" }))] : undefined),
  });
  return checked.ok ? { ok: true, destination: checked.data } : { ok: false, fields: issueFields(checked.error) };
}

export { issueFields };
