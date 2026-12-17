/**
 * Hotels as the admin screens see them. Safe for the browser.
 */
import type { Hotel, HotelType } from "@/content/hotels/schema";
import type { AdminHotelStatus } from "./hotels-admin.schema";

/** One row of the admin list. */
export type AdminHotelRow = {
  id: string;
  slug: string;
  name: string;
  place: string;
  type: HotelType;
  stars?: number;
  /** How many photos it has (cover included): 0 = shown on tours as its name only. */
  photos: number;
  status: AdminHotelStatus;
  /** The cover photo's address, for the thumbnail ("" = none). */
  image: string;
  updatedAt: string;
  updatedBy: string | null;
};

/** One hotel, for the edit screen. */
export type AdminHotel = {
  id: string;
  slug: string;
  status: AdminHotelStatus;
  hotel: Hotel;
  /** Send back on save; a save is refused if the record changed since. */
  version: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string | null;
};
