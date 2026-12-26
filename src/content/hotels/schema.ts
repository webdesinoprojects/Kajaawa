/**
 * Hotels (Admin → Hotels, decided 16 Dec 2026): the places tour and experience packages stay
 * at (hotels, resorts, guest houses, homestays, camps). Each is entered once, with its photos,
 * and picked by any number of packages, so a photo added here shows on every tour that stays
 * there. A hotel has no page of its own: tour and experience pages show it in a pop-up.
 *
 * Stored in the `hotels` table (slug as a column, the rest as `content`) and in
 * src/content/hotels/data/<slug>.json. Safe for the browser (the admin form checks with it too).
 */
import { z } from "zod";

const SLUG = /^[a-z0-9-]+$/;
const image = z.object({ src: z.string().trim().min(1, "Choose or upload a photo."), alt: z.string().trim().max(300) });

/** What kind of place it is: a small tag on its card. */
export const HOTEL_TYPES = [
  { id: "hotel", label: "Hotel" },
  { id: "resort", label: "Resort" },
  { id: "guest-house", label: "Guest house" },
  { id: "homestay", label: "Homestay" },
  { id: "camp", label: "Camp" },
] as const;
export type HotelType = (typeof HOTEL_TYPES)[number]["id"];

/** The facilities a hotel can tick (a fixed list; ask to add one). */
export const HOTEL_FACILITIES = [
  { id: "wifi", label: "Wi-Fi" },
  { id: "parking", label: "Parking" },
  { id: "restaurant", label: "Restaurant" },
  { id: "hot-water", label: "Hot water" },
  { id: "room-heater", label: "Room heater" },
  { id: "valley-view", label: "Valley view" },
  { id: "bonfire", label: "Bonfire" },
  { id: "attached-bathroom", label: "Attached bathroom" },
] as const;
export type HotelFacility = (typeof HOTEL_FACILITIES)[number]["id"];

export const hotelSchema = z.object({
  /** What packages store to point at it; made from the name when added, never changed. */
  slug: z.string().regex(SLUG, "Small letters, numbers and dashes only.").max(120),
  name: z.string().trim().min(1, "Give it a name.").max(120),
  /** The town it is in ("Shillong"): shown on its card, and the tour editor offers a stop's own place's hotels first. */
  place: z.string().trim().min(1, "Say where it is.").max(80),
  type: z.enum(HOTEL_TYPES.map((t) => t.id) as [HotelType, ...HotelType[]]).default("hotel"),
  /** 1–5; none for most homestays and camps. */
  stars: z.number().int().min(1).max(5).optional(),
  /** The photo on its card and first in the pop-up's gallery. Without one, tour pages show only its name. */
  image: image.optional(),
  /** More photos for the pop-up's gallery, after the cover. */
  images: z.array(image).max(100, "At most 100 photos.").default([]),
  /** Two or three lines in the pop-up. */
  description: z.string().trim().max(600, "At most 600 characters.").default(""),
  facilities: z.array(z.enum(HOTEL_FACILITIES.map((f) => f.id) as [HotelFacility, ...HotelFacility[]])).default([]),
});
export type Hotel = z.infer<typeof hotelSchema>;

/** A hotel's address made from its name: "Hotel Blue Pine" → "hotel-blue-pine". */
export const hotelSlugFrom = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100) || "hotel";

export const hotelTypeLabel = (type: string) => HOTEL_TYPES.find((t) => t.id === type)?.label ?? "Hotel";
