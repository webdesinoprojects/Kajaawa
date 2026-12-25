/**
 * A published hotel as tour and experience pages show it (16 Dec 2026). Safe for the browser.
 * `photos`: the cover first, then the others; none = the page shows the hotel as its name only.
 */
import type { Hotel, HotelFacility, HotelType } from "@/content/hotels/schema";

export type PublicHotel = {
  slug: string;
  name: string;
  place: string;
  type: HotelType;
  stars?: number;
  photos: { src: string; alt: string }[];
  description: string;
  facilities: HotelFacility[];
};

/** A hotel as its card and pop-up read it. */
export const publicHotel = ({ slug, name, place, type, stars, image, images, description, facilities }: Hotel): PublicHotel => ({
  slug,
  name,
  place,
  type,
  ...(stars ? { stars } : {}),
  photos: [...(image ? [image] : []), ...images],
  description,
  facilities,
});
