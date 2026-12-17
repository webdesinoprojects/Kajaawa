/**
 * What the admin sends when it saves a hotel (Admin → Hotels, 16 Dec 2026). Safe for the
 * browser. The hotel itself is checked by `hotelSchema` (src/content/hotels/schema.ts).
 */
import { z } from "zod";
import { hotelSchema, type Hotel } from "@/content/hotels/schema";
import { issueFields } from "@/features/experiences/experiences-admin.schema";

export const HOTEL_STATUS_LIST = ["published", "draft"] as const;
export type AdminHotelStatus = (typeof HOTEL_STATUS_LIST)[number];

/** PUT: the whole hotel, plus the version the editor started from. */
export const saveHotelSchema = z.object({
  hotel: z.unknown(),
  /** `version` from the last read. A save is refused if someone saved in between. */
  version: z.string().min(1, "Missing version. Reload the page and try again."),
});

/** POST: a new hotel (starts as a draft). */
export const createHotelSchema = z.object({ hotel: z.unknown() });

/** PATCH: publish or unpublish. */
export const hotelStatusSchema = z.object({ status: z.enum(HOTEL_STATUS_LIST) });

/** Checks a hotel. Field errors are keyed by path, e.g. "images.0.src". */
export function checkHotel(raw: unknown): { ok: true; hotel: Hotel } | { ok: false; fields: Record<string, string> } {
  const parsed = hotelSchema.safeParse(raw);
  if (parsed.success) return { ok: true, hotel: parsed.data };
  return { ok: false, fields: issueFields(parsed.error) };
}

export { issueFields };
