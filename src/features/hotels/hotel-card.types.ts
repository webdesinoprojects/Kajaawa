/**
 * A published hotel as tour and experience pages show it (16 Dec 2026). Safe for the browser.
 * `photos`: the cover first, then the others; none = the page shows the hotel as its name only.
 */
import type { HotelFacility, HotelType } from "@/content/hotels/schema";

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
